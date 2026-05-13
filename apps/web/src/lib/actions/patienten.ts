"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { env } from "@/lib/env";
import { loadKey, encrypt } from "@abp/core";
import { logAudit } from "@/lib/audit";
import { enqueueGeocoding } from "@/lib/queue";
import { geocodeNowOrQueue } from "@/lib/geocoding/sync";

const PatientSchema = z.object({
  vorname: z.string().trim().min(1, "Vorname fehlt"),
  nachname: z.string().trim().min(1, "Nachname fehlt"),
  geburtsdatum: z.string().optional(),
  strasse: z.string().trim().min(1, "Straße fehlt"),
  plz: z.string().trim().regex(/^\d{5}$/, "PLZ ist nicht 5-stellig"),
  ort: z.string().trim().min(1, "Ort fehlt"),
  telefon: z.string().trim().optional(),
  email: z.string().trim().email("E-Mail ungültig").optional().or(z.literal("")),
  kundennummer: z.string().trim().optional(),
  versicherung: z.string().trim().optional(),
  versichertennummer: z.string().trim().optional(),
  pflegegrad: z.coerce.number().int().min(1).max(5).optional(),
  besonderheiten: z.string().trim().optional(),
  notfallkontakt: z.string().trim().optional(),
  qualifikationIds: z.array(z.string()).optional(),
});

type CreateInput = z.infer<typeof PatientSchema>;

function maybeEncrypt(
  value: string | undefined,
  key: Buffer,
): Uint8Array<ArrayBuffer> | null {
  if (!value || !value.trim()) return null;
  // Prisma erwartet Uint8Array<ArrayBuffer> (kein SharedArrayBuffer).
  // encrypt() returnt Buffer (Pool-backed) — wir kopieren in frischen ArrayBuffer.
  const buf = encrypt(value.trim(), key);
  const ab = new ArrayBuffer(buf.length);
  const view = new Uint8Array(ab);
  view.set(buf);
  return view;
}

function emptyToUndef(v: FormDataEntryValue | null): string | undefined {
  if (v == null) return undefined;
  const s = String(v).trim();
  return s.length === 0 ? undefined : s;
}

function parseForm(form: FormData): CreateInput {
  const qualifikationIds = form
    .getAll("qualifikationIds")
    .map((v) => String(v))
    .filter((v) => v.trim().length > 0);
  const data = {
    vorname: emptyToUndef(form.get("vorname")),
    nachname: emptyToUndef(form.get("nachname")),
    geburtsdatum: emptyToUndef(form.get("geburtsdatum")),
    strasse: emptyToUndef(form.get("strasse")),
    plz: emptyToUndef(form.get("plz")),
    ort: emptyToUndef(form.get("ort")),
    telefon: emptyToUndef(form.get("telefon")),
    email: emptyToUndef(form.get("email")),
    kundennummer: emptyToUndef(form.get("kundennummer")),
    versicherung: emptyToUndef(form.get("versicherung")),
    versichertennummer: emptyToUndef(form.get("versichertennummer")),
    pflegegrad: emptyToUndef(form.get("pflegegrad")),
    besonderheiten: emptyToUndef(form.get("besonderheiten")),
    notfallkontakt: emptyToUndef(form.get("notfallkontakt")),
    qualifikationIds,
  };
  return PatientSchema.parse(data);
}

export async function createPatient(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  let parsed: CreateInput;
  try {
    parsed = parseForm(formData);
  } catch (e) {
    const message = e instanceof z.ZodError ? e.issues[0]?.message ?? "Ungültige Eingabe" : "Ungültige Eingabe";
    redirect(`/patienten/neu?msg=${encodeURIComponent(message)}`);
  }

  const db = await getTenantDb(ctx.tenantSlug);
  const key = loadKey(env().ENCRYPTION_KEY);

  // Duplikat-Check Kundennummer
  if (parsed.kundennummer) {
    const dup = await db.patient.findUnique({ where: { kundennummer: parsed.kundennummer } });
    if (dup) {
      redirect(
        `/patienten/neu?msg=${encodeURIComponent("Kundennummer existiert bereits")}`,
      );
    }
  }

  // Sync-Geocoding VOR DB-Insert versuchen. Klappt's: lat/lng/geocodedAddress
  // landen direkt im Create. Klappt's nicht: Patient ohne Geo angelegt, Job
  // in Queue → Worker holt nach.
  // NOTE: enqueueFallback wird hier mit p.id="" gefiltert — wir kennen die
  // ID noch nicht. Stattdessen: wir geocoden FIRST, dann insertieren mit
  // den Werten direkt; Fallback-Queue passiert NACH dem Insert.
  const geo = await geocodeNowOrQueue({
    strasse: parsed.strasse,
    plz: parsed.plz,
    ort: parsed.ort,
    // dummy fallback — wird unten nach DB-Insert ersetzt falls null
    fallback: { tenantSlug: ctx.tenantSlug, entity: "patient", id: "pending" },
  });

  const p = await db.patient.create({
    data: {
      vorname: parsed.vorname,
      nachname: parsed.nachname,
      geburtsdatumEnc: maybeEncrypt(parsed.geburtsdatum, key),
      strasse: parsed.strasse,
      plz: parsed.plz,
      ort: parsed.ort,
      telefonEnc: maybeEncrypt(parsed.telefon, key),
      email: parsed.email && parsed.email.length > 0 ? parsed.email : null,
      kundennummer: parsed.kundennummer ?? null,
      versicherung: parsed.versicherung ?? null,
      versichertennummerEnc: maybeEncrypt(parsed.versichertennummer, key),
      pflegegrad: parsed.pflegegrad ?? null,
      besonderheiten: parsed.besonderheiten ?? null,
      notfallkontakt: parsed.notfallkontakt ?? null,
      status: "AKTIV",
      // Geo-Daten direkt mit-anlegen wenn Sync-Geocoding geklappt hat
      latitude: geo.data?.latitude ?? null,
      longitude: geo.data?.longitude ?? null,
      geocodedAddress: geo.data?.geocodedAddress ?? null,
      // zeitraumBeginn wird vom Schema-Default `@default(now())` gesetzt.
      // zeitraumEnde bleibt null, wird beim Erstellen von Terminen
      // automatisch fortgeschrieben (siehe lib/actions/termine.ts).
      benötigteQualis: parsed.qualifikationIds && parsed.qualifikationIds.length > 0
        ? {
            create: parsed.qualifikationIds.map((qid) => ({ qualifikationId: qid })),
          }
        : undefined,
    },
  });

  // Falls Sync-Geocoding nicht klappte → echten Fallback-Job mit korrekter ID
  if (!geo.data) {
    await enqueueGeocoding({
      tenantSlug: ctx.tenantSlug,
      entity: "patient",
      id: p.id,
    });
  }

  await logAudit({
    action: "PATIENT_CREATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Patient",
    entityId: p.id,
    metadata: { kind: "patient-created", name: `${p.vorname} ${p.nachname}` },
  });

  redirect(`/patienten/${p.id}?msg=angelegt`);
}

export async function updatePatient(id: string, formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const parsed = parseForm(formData);
  const db = await getTenantDb(ctx.tenantSlug);
  const key = loadKey(env().ENCRYPTION_KEY);

  const existing = await db.patient.findUnique({ where: { id } });
  if (!existing) redirect("/patienten?msg=not-found");

  // Adresse hat sich geändert?
  const addressChanged =
    existing.strasse !== parsed.strasse ||
    existing.plz !== parsed.plz ||
    existing.ort !== parsed.ort;

  // Bei Adress-Änderung: synchron neu geocoden (4s Timeout). Wenn das klappt,
  // werden lat/lng/geocodedAddress direkt mit-aktualisiert — User sieht sofort
  // den neuen Pin auf der Karte. Sonst fallback auf Queue (siehe weiter unten).
  let geoUpdate: {
    latitude: number | null;
    longitude: number | null;
    geocodedAddress: string | null;
  } | null = null;
  if (addressChanged) {
    const geo = await geocodeNowOrQueue({
      strasse: parsed.strasse,
      plz: parsed.plz,
      ort: parsed.ort,
      fallback: { tenantSlug: ctx.tenantSlug, entity: "patient", id },
    });
    geoUpdate = {
      latitude: geo.data?.latitude ?? null,
      longitude: geo.data?.longitude ?? null,
      geocodedAddress: geo.data?.geocodedAddress ?? null,
    };
  }

  await db.patient.update({
    where: { id },
    data: {
      vorname: parsed.vorname,
      nachname: parsed.nachname,
      geburtsdatumEnc: maybeEncrypt(parsed.geburtsdatum, key),
      strasse: parsed.strasse,
      plz: parsed.plz,
      ort: parsed.ort,
      telefonEnc: maybeEncrypt(parsed.telefon, key),
      email: parsed.email && parsed.email.length > 0 ? parsed.email : null,
      kundennummer: parsed.kundennummer ?? null,
      versicherung: parsed.versicherung ?? null,
      versichertennummerEnc: maybeEncrypt(parsed.versichertennummer, key),
      pflegegrad: parsed.pflegegrad ?? null,
      besonderheiten: parsed.besonderheiten ?? null,
      notfallkontakt: parsed.notfallkontakt ?? null,
      // Zeitraum wird ausschliesslich aus realen Terminen abgeleitet -
      // siehe lib/actions/termine.ts::createTerminBatch
      ...(geoUpdate ?? {}),
    },
  });

  // Quali-Bedarf neu setzen
  if (parsed.qualifikationIds) {
    await db.qualifikationOnPatient.deleteMany({ where: { patientId: id } });
    if (parsed.qualifikationIds.length > 0) {
      await db.qualifikationOnPatient.createMany({
        data: parsed.qualifikationIds.map((qid) => ({
          patientId: id,
          qualifikationId: qid,
        })),
        skipDuplicates: true,
      });
    }
  }

  // Hinweis: Bei addressChanged wurde oben bereits via geocodeNowOrQueue
  // entweder synchron geocoded (Werte direkt im Update) oder ein Fallback-Job
  // in die Queue gelegt. Hier nichts mehr zu tun.

  await logAudit({
    action: "PATIENT_UPDATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Patient",
    entityId: id,
    metadata: { kind: "patient-updated", addressChanged },
  });

  redirect(`/patienten/${id}?msg=aktualisiert`);
}

const StatusSchema = z.object({
  status: z.enum(["AKTIV", "INAKTIV", "GEKUENDIGT", "GESTORBEN"]),
  confirm: z.string().optional(),
});

export async function changePatientStatus(
  id: string,
  formData: FormData,
): Promise<void> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const parsed = StatusSchema.parse({
    status: formData.get("status"),
    confirm: formData.get("confirm") ?? undefined,
  });

  const db = await getTenantDb(ctx.tenantSlug);
  const p = await db.patient.findUnique({ where: { id } });
  if (!p) redirect("/patienten?msg=not-found");

  const oldStatus = p.status;
  const newStatus = parsed.status;
  if (oldStatus === newStatus) {
    redirect(`/patienten/${id}?msg=unchanged`);
  }

  // Konsequenzen für Termine
  const now = new Date();
  let action = "";

  if (newStatus === "INAKTIV") {
    await db.termin.updateMany({
      where: {
        patientId: id,
        start: { gte: now },
        status: { in: ["OFFEN", "ENTWURF", "EINGEPLANT"] },
      },
      data: { status: "WIEDERVORLAGE", klärungsTyp: "PATIENT_STATUS_CHANGE" },
    });
    action = "wiedervorlage";
  } else if (newStatus === "GEKUENDIGT" || newStatus === "GESTORBEN") {
    await db.termin.updateMany({
      where: {
        patientId: id,
        start: { gte: now },
        status: { notIn: ["DURCHGEFUEHRT", "STORNIERT"] },
      },
      data: { status: "STORNIERT", klärungsTyp: null },
    });
    action = "storniert";
  } else if (newStatus === "AKTIV" && oldStatus === "INAKTIV") {
    await db.termin.updateMany({
      where: { patientId: id, status: "WIEDERVORLAGE", start: { gte: now } },
      data: { status: "OFFEN", klärungsTyp: null },
    });
    action = "reaktiviert";
  }

  await db.patient.update({ where: { id }, data: { status: newStatus } });

  await logAudit({
    action: "PATIENT_STATUS_CHANGED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Patient",
    entityId: id,
    metadata: {
      kind: "patient-status-changed",
      from: oldStatus,
      to: newStatus,
      followup: action,
    },
  });

  redirect(`/patienten/${id}?msg=status-${newStatus.toLowerCase()}`);
}

/** Vorschau für Status-Wechsel: wieviele Termine sind betroffen? */
export async function statusChangePreview(
  patientId: string,
  newStatus: "AKTIV" | "INAKTIV" | "GEKUENDIGT" | "GESTORBEN",
): Promise<{ betroffenAnzahl: number; aktion: string }> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const db = await getTenantDb(ctx.tenantSlug);
  const now = new Date();

  if (newStatus === "INAKTIV") {
    const count = await db.termin.count({
      where: {
        patientId,
        start: { gte: now },
        status: { in: ["OFFEN", "ENTWURF", "EINGEPLANT"] },
      },
    });
    return { betroffenAnzahl: count, aktion: "→ WIEDERVORLAGE" };
  }
  if (newStatus === "GEKUENDIGT" || newStatus === "GESTORBEN") {
    const count = await db.termin.count({
      where: {
        patientId,
        start: { gte: now },
        status: { notIn: ["DURCHGEFUEHRT", "STORNIERT"] },
      },
    });
    return { betroffenAnzahl: count, aktion: "→ STORNIERT" };
  }
  if (newStatus === "AKTIV") {
    const count = await db.termin.count({
      where: { patientId, status: "WIEDERVORLAGE", start: { gte: now } },
    });
    return { betroffenAnzahl: count, aktion: "→ OFFEN (reaktiviert)" };
  }
  return { betroffenAnzahl: 0, aktion: "" };
}
