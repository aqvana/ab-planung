"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { env } from "@/lib/env";
import { loadKey, encrypt } from "@abp/core";
import { logAudit } from "@/lib/audit";
import { enqueueGeocoding } from "@/lib/queue";
import { getRegistryClient } from "@abp/prisma-registry";
import { createSetupInvite } from "@/lib/auth/invite";
import { geocodeNowOrQueue } from "@/lib/geocoding/sync";

const MaSchema = z.object({
  vorname: z.string().trim().min(1, "Vorname fehlt"),
  nachname: z.string().trim().min(1, "Nachname fehlt"),
  personalnummer: z.string().trim().min(1, "Personalnummer fehlt"),
  email: z.string().trim().email("E-Mail ungültig"),
  telefon: z.string().trim().optional(),
  strasse: z.string().trim().min(1, "Straße fehlt"),
  plz: z.string().trim().regex(/^\d{5}$/, "PLZ ist nicht 5-stellig"),
  ort: z.string().trim().min(1, "Ort fehlt"),
  fahrzeug: z.enum(["PKW", "OEPNV"]),
  anstellungsartId: z.string().min(1, "Anstellungsart fehlt"),
  startdatumAZ: z.string().optional(),
  qualifikationIds: z.array(z.string()).optional(),
});

function emptyToUndef(v: FormDataEntryValue | null): string | undefined {
  if (v == null) return undefined;
  const s = String(v).trim();
  return s.length === 0 ? undefined : s;
}

function maybeEncrypt(
  v: string | undefined,
  key: Buffer,
): Uint8Array<ArrayBuffer> | null {
  if (!v || !v.trim()) return null;
  // Prisma erwartet Uint8Array<ArrayBuffer> (kein SharedArrayBuffer).
  const buf = encrypt(v.trim(), key);
  const ab = new ArrayBuffer(buf.length);
  const view = new Uint8Array(ab);
  view.set(buf);
  return view;
}

function parseForm(form: FormData): z.infer<typeof MaSchema> {
  const qualifikationIds = form
    .getAll("qualifikationIds")
    .map((v) => String(v))
    .filter((v) => v.trim().length > 0);
  return MaSchema.parse({
    vorname: emptyToUndef(form.get("vorname")),
    nachname: emptyToUndef(form.get("nachname")),
    personalnummer: emptyToUndef(form.get("personalnummer")),
    email: emptyToUndef(form.get("email")),
    telefon: emptyToUndef(form.get("telefon")),
    strasse: emptyToUndef(form.get("strasse")),
    plz: emptyToUndef(form.get("plz")),
    ort: emptyToUndef(form.get("ort")),
    fahrzeug: emptyToUndef(form.get("fahrzeug")) ?? "PKW",
    anstellungsartId: emptyToUndef(form.get("anstellungsartId")),
    startdatumAZ: emptyToUndef(form.get("startdatumAZ")),
    qualifikationIds,
  });
}

/**
 * Pfleger-Einladung neu anstoßen — schickt (sobald Email-Worker implementiert
 * ist) eine Setup-Mail an die hinterlegte E-Mail. Aktuell Stub: Audit-Eintrag
 * + Erfolgsmeldung. Status bleibt INVITED bis der User selbst Setup
 * abschließt.
 */
export async function pflegerEinladungSenden(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const mitarbeiterId = String(formData.get("mitarbeiterId"));
  const db = await getTenantDb(ctx.tenantSlug);

  const ma = await db.mitarbeiter.findUnique({
    where: { id: mitarbeiterId },
    select: {
      id: true,
      vorname: true,
      nachname: true,
      email: true,
      globalUserId: true,
    },
  });
  if (!ma) {
    redirect(`/mitarbeiter?msg=${encodeURIComponent("Mitarbeiter nicht gefunden")}`);
  }
  if (!ma!.globalUserId) {
    redirect(
      `/mitarbeiter/${mitarbeiterId}?msg=${encodeURIComponent("Pfleger-Anmeldung noch nicht angelegt — bitte Stammdaten neu speichern.")}`,
    );
  }

  // Neuen Setup-Token erzeugen + ggf. Mail verschicken
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({
    where: { id: ctx.tenantId },
    select: { name: true },
  });
  const inviter = await registry.globalUser.findUnique({
    where: { id: ctx.session.globalUserId },
    select: { displayName: true, email: true },
  });
  const result = await createSetupInvite({
    globalUserId: ma!.globalUserId!,
    email: ma!.email,
    displayName: `${ma!.vorname} ${ma!.nachname}`,
    inviterName: inviter?.displayName ?? inviter?.email ?? "Owner",
    tenantName: tenant?.name ?? ctx.tenantSlug,
  });

  await logAudit({
    action: "USER_INVITED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Mitarbeiter",
    entityId: ma!.id,
    metadata: {
      kind: "pfleger-einladung-versendet",
      empfaenger: ma!.email,
      mailSent: result.mailSent,
    },
  });

  if (result.mailSent) {
    redirect(
      `/mitarbeiter/${mitarbeiterId}?msg=${encodeURIComponent(`Einladung an ${ma!.email} versendet.`)}`,
    );
  }
  // Kein Mail-Versand → Setup-Link zum Kopieren an die Page durchreichen.
  // Token landet in URL — bewusst nur als kurze Flash-Anzeige; nicht
  // speichern, nicht teilen. Beim Reload ohne Query-Param ist er weg.
  redirect(
    `/mitarbeiter/${mitarbeiterId}?setup-link=${encodeURIComponent(result.setupUrl)}`,
  );
}

/**
 * Pfleger-Anmeldung wieder deaktivieren — Membership entfernen, Mitarbeiter
 * bleibt erhalten. Falls der MA noch in anderen Tenants Pfleger ist, bleibt
 * das GlobalUser-Konto bestehen.
 */
export async function pflegerAnmeldungDeaktivieren(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const mitarbeiterId = String(formData.get("mitarbeiterId"));
  const db = await getTenantDb(ctx.tenantSlug);

  const ma = await db.mitarbeiter.findUnique({
    where: { id: mitarbeiterId },
    select: { id: true, globalUserId: true, vorname: true, nachname: true },
  });
  if (!ma || !ma.globalUserId) {
    redirect(
      `/mitarbeiter/${mitarbeiterId}?msg=${encodeURIComponent("Keine Anmeldung verknüpft")}`,
    );
  }

  const registry = getRegistryClient();
  // Pfleger-Membership für DIESEN Tenant entfernen
  await registry.membership.deleteMany({
    where: {
      globalUserId: ma!.globalUserId!,
      tenantId: ctx.tenantId,
      role: "PFLEGER",
    },
  });
  // Verknüpfung am Mitarbeiter-Eintrag lösen
  await db.mitarbeiter.update({
    where: { id: mitarbeiterId },
    data: { globalUserId: null },
  });

  await logAudit({
    action: "USER_REMOVED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Mitarbeiter",
    entityId: ma!.id,
    metadata: {
      kind: "pfleger-anmeldung-deaktiviert",
      mitarbeiter: `${ma!.vorname} ${ma!.nachname}`,
    },
  });

  redirect(
    `/mitarbeiter/${mitarbeiterId}?msg=${encodeURIComponent(
      "Pfleger-Anmeldung deaktiviert. Mitarbeiter-Eintrag bleibt erhalten.",
    )}`,
  );
}

export async function createMitarbeiter(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  let parsed: z.infer<typeof MaSchema>;
  try {
    parsed = parseForm(formData);
  } catch (e) {
    const msg = e instanceof z.ZodError ? e.issues[0]?.message ?? "Ungültige Eingabe" : "Ungültige Eingabe";
    redirect(`/mitarbeiter/neu?msg=${encodeURIComponent(msg)}`);
  }

  // Optional: Verknüpfung mit GlobalUser (kommt aus Team-Flow, falls Owner
  // dort schon eine Einladung angestoßen hat)
  const explicitGlobalUserIdRaw = formData.get("globalUserId");
  const explicitGlobalUserId =
    typeof explicitGlobalUserIdRaw === "string" &&
    explicitGlobalUserIdRaw.trim().length > 0
      ? explicitGlobalUserIdRaw.trim()
      : null;
  const fromTeam = formData.get("from") === "team";

  const db = await getTenantDb(ctx.tenantSlug);
  const key = loadKey(env().ENCRYPTION_KEY);

  // Unique-Check
  const dupPnr = await db.mitarbeiter.findUnique({ where: { personalnummer: parsed.personalnummer } });
  if (dupPnr) redirect(`/mitarbeiter/neu?msg=${encodeURIComponent("Personalnummer existiert bereits")}`);
  const dupEmail = await db.mitarbeiter.findUnique({ where: { email: parsed.email } });
  if (dupEmail) redirect(`/mitarbeiter/neu?msg=${encodeURIComponent("E-Mail existiert bereits")}`);

  // ── Auto-Pfleger-Account ─────────────────────────────────────────────────
  // Bei jeder Mitarbeiter-Anlage wird automatisch ein GlobalUser angelegt
  // (Status INVITED, kein Passwort) plus eine Pfleger-Membership zum aktuellen
  // Tenant. So ist die Mitarbeiter-Anmeldung direkt vorbereitet — der Owner
  // kann später per „Einladen"-Button im MA-Detail die Setup-Mail anstoßen.
  //
  // Wenn der Team-Flow schon einen GlobalUser angelegt hat (explicit), wird
  // dieser wiederverwendet und die Membership nur ggf. ergänzt.
  const registry = getRegistryClient();
  let globalUserId: string;
  if (explicitGlobalUserId) {
    globalUserId = explicitGlobalUserId;
  } else {
    // Vorhandenen User mit gleicher E-Mail wiederverwenden, sonst anlegen
    const email = parsed.email.toLowerCase();
    const displayName = `${parsed.vorname} ${parsed.nachname}`;
    const existing = await registry.globalUser.findUnique({ where: { email } });
    if (existing) {
      globalUserId = existing.id;
      if (!existing.displayName) {
        await registry.globalUser.update({
          where: { id: existing.id },
          data: { displayName },
        });
      }
    } else {
      const created = await registry.globalUser.create({
        data: { email, displayName, status: "INVITED" },
      });
      globalUserId = created.id;
    }
    // Pfleger-Membership für diesen Tenant sicherstellen
    await registry.membership.upsert({
      where: {
        globalUserId_tenantId_role: {
          globalUserId,
          tenantId: ctx.tenantId,
          role: "PFLEGER",
        },
      },
      create: {
        globalUserId,
        tenantId: ctx.tenantId,
        role: "PFLEGER",
      },
      update: {},
    });
  }

  // Sync-Geocoding VOR DB-Insert versuchen (4s Timeout). Klappt's: lat/lng
  // landen direkt im Create. Sonst Fallback-Job (nach Insert mit echter ID).
  const geo = await geocodeNowOrQueue({
    strasse: parsed.strasse,
    plz: parsed.plz,
    ort: parsed.ort,
    fallback: { tenantSlug: ctx.tenantSlug, entity: "mitarbeiter", id: "pending" },
  });

  const m = await db.mitarbeiter.create({
    data: {
      vorname: parsed.vorname,
      nachname: parsed.nachname,
      personalnummer: parsed.personalnummer,
      email: parsed.email,
      telefonEnc: maybeEncrypt(parsed.telefon, key),
      strasse: parsed.strasse,
      plz: parsed.plz,
      ort: parsed.ort,
      latitude: geo.data?.latitude ?? null,
      longitude: geo.data?.longitude ?? null,
      geocodedAddress: geo.data?.geocodedAddress ?? null,
      fahrzeug: parsed.fahrzeug,
      anstellungsartId: parsed.anstellungsartId,
      status: "AKTIV",
      startdatumAZ: parsed.startdatumAZ ? new Date(parsed.startdatumAZ) : null,
      globalUserId,
      qualifikationen:
        parsed.qualifikationIds && parsed.qualifikationIds.length > 0
          ? { create: parsed.qualifikationIds.map((qid) => ({ qualifikationId: qid })) }
          : undefined,
    },
  });

  // Falls Sync-Geocoding nicht klappte → echten Fallback-Job mit der MA-ID
  if (!geo.data) {
    await enqueueGeocoding({
      tenantSlug: ctx.tenantSlug,
      entity: "mitarbeiter",
      id: m.id,
    });
  }

  // Setup-Einladung automatisch erzeugen, wenn der GlobalUser noch INVITED ist
  // (also frisch angelegt oder noch nicht aktiviert). Mail wird verschickt
  // falls RESEND_API_KEY gesetzt; sonst landet der Setup-Link in der UI zum
  // Kopieren (PflegerAccountCard).
  const userForInvite = await registry.globalUser.findUnique({
    where: { id: globalUserId },
    select: { status: true, email: true, displayName: true },
  });
  if (userForInvite && userForInvite.status === "INVITED") {
    const tenant = await registry.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { name: true },
    });
    const inviter = await registry.globalUser.findUnique({
      where: { id: ctx.session.globalUserId },
      select: { displayName: true, email: true },
    });
    await createSetupInvite({
      globalUserId,
      email: userForInvite.email,
      displayName: userForInvite.displayName ?? `${m.vorname} ${m.nachname}`,
      inviterName: inviter?.displayName ?? inviter?.email ?? "Owner",
      tenantName: tenant?.name ?? ctx.tenantSlug,
    });
  }

  await logAudit({
    action: "MITARBEITER_CREATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Mitarbeiter",
    entityId: m.id,
    metadata: {
      kind: "ma-created",
      name: `${m.vorname} ${m.nachname}`,
      pflegerAccountAngelegt: !explicitGlobalUserId,
    },
  });

  // Wenn aus dem Team-Flow → zurück zu /team mit Erfolgsmeldung
  if (fromTeam) {
    redirect(
      `/team?msg=${encodeURIComponent(
        `${parsed.vorname} ${parsed.nachname} angelegt und mit Pfleger-Anmeldung verknüpft.`,
      )}`,
    );
  }

  redirect(`/mitarbeiter/${m.id}?msg=angelegt`);
}

export async function updateMitarbeiter(
  id: string,
  formData: FormData,
): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = parseForm(formData);
  const db = await getTenantDb(ctx.tenantSlug);
  const key = loadKey(env().ENCRYPTION_KEY);

  const existing = await db.mitarbeiter.findUnique({ where: { id } });
  if (!existing) redirect("/mitarbeiter?msg=not-found");

  const addressChanged =
    existing.strasse !== parsed.strasse ||
    existing.plz !== parsed.plz ||
    existing.ort !== parsed.ort;

  // Eindeutigkeit prüfen wenn pnr/email geändert
  if (existing.personalnummer !== parsed.personalnummer) {
    const dup = await db.mitarbeiter.findUnique({ where: { personalnummer: parsed.personalnummer } });
    if (dup) redirect(`/mitarbeiter/${id}/bearbeiten?msg=${encodeURIComponent("Personalnummer existiert bereits")}`);
  }
  if (existing.email !== parsed.email) {
    const dup = await db.mitarbeiter.findUnique({ where: { email: parsed.email } });
    if (dup) redirect(`/mitarbeiter/${id}/bearbeiten?msg=${encodeURIComponent("E-Mail existiert bereits")}`);
  }

  // Bei Adress-Änderung: synchron geocoden mit 4s Timeout, sonst Fallback-Queue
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
      fallback: { tenantSlug: ctx.tenantSlug, entity: "mitarbeiter", id },
    });
    geoUpdate = {
      latitude: geo.data?.latitude ?? null,
      longitude: geo.data?.longitude ?? null,
      geocodedAddress: geo.data?.geocodedAddress ?? null,
    };
  }

  await db.mitarbeiter.update({
    where: { id },
    data: {
      vorname: parsed.vorname,
      nachname: parsed.nachname,
      personalnummer: parsed.personalnummer,
      email: parsed.email,
      telefonEnc: maybeEncrypt(parsed.telefon, key),
      strasse: parsed.strasse,
      plz: parsed.plz,
      ort: parsed.ort,
      fahrzeug: parsed.fahrzeug,
      anstellungsartId: parsed.anstellungsartId,
      startdatumAZ: parsed.startdatumAZ ? new Date(parsed.startdatumAZ) : null,
      ...(geoUpdate ?? {}),
    },
  });

  if (parsed.qualifikationIds) {
    await db.qualifikationOnMitarbeiter.deleteMany({ where: { mitarbeiterId: id } });
    if (parsed.qualifikationIds.length > 0) {
      await db.qualifikationOnMitarbeiter.createMany({
        data: parsed.qualifikationIds.map((qid) => ({
          mitarbeiterId: id,
          qualifikationId: qid,
        })),
        skipDuplicates: true,
      });
    }
  }

  // Hinweis: Bei addressChanged wurde oben bereits via geocodeNowOrQueue
  // entweder synchron geocoded (Werte direkt im Update) oder Fallback-Job
  // in die Queue gelegt.

  await logAudit({
    action: "MITARBEITER_UPDATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Mitarbeiter",
    entityId: id,
    metadata: { kind: "ma-updated", addressChanged },
  });

  redirect(`/mitarbeiter/${id}?msg=aktualisiert`);
}

const StatusSchema = z.object({
  status: z.enum(["AKTIV", "INAKTIV"]),
});

export async function changeMitarbeiterStatus(
  id: string,
  formData: FormData,
): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = StatusSchema.parse({ status: formData.get("status") });
  const db = await getTenantDb(ctx.tenantSlug);
  const m = await db.mitarbeiter.findUnique({ where: { id } });
  if (!m) redirect("/mitarbeiter?msg=not-found");

  await db.mitarbeiter.update({ where: { id }, data: { status: parsed.status } });
  await logAudit({
    action: "MITARBEITER_STATUS_CHANGED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Mitarbeiter",
    entityId: id,
    metadata: { kind: "ma-status-changed", from: m.status, to: parsed.status },
  });

  redirect(`/mitarbeiter/${id}?msg=status-${parsed.status.toLowerCase()}`);
}

const BlockungSchema = z.object({
  vonDatum: z.string().min(10),
  bisDatum: z.string().min(10),
  grund: z.enum(["URLAUB", "KRANKHEIT", "FORTBILDUNG", "ANDERES"]),
  notiz: z.string().trim().optional(),
});

export async function createBlockung(
  mitarbeiterId: string,
  formData: FormData,
): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = BlockungSchema.parse({
    vonDatum: formData.get("vonDatum"),
    bisDatum: formData.get("bisDatum"),
    grund: formData.get("grund"),
    notiz: emptyToUndef(formData.get("notiz")),
  });
  const db = await getTenantDb(ctx.tenantSlug);

  const von = new Date(parsed.vonDatum);
  const bis = new Date(parsed.bisDatum);
  bis.setHours(23, 59, 59, 999);

  if (bis < von) {
    redirect(`/mitarbeiter/${mitarbeiterId}?msg=${encodeURIComponent("Bis-Datum vor Von-Datum")}`);
  }

  await db.mitarbeiterBlockung.create({
    data: {
      mitarbeiterId,
      vonDatum: von,
      bisDatum: bis,
      grund: parsed.grund,
      notiz: parsed.notiz ?? null,
    },
  });

  // Termine im Zeitraum die diesem MA gehören → in Klärungs-Queue
  await db.termin.updateMany({
    where: {
      mitarbeiterId,
      start: { gte: von, lte: bis },
      status: { in: ["OFFEN", "ENTWURF", "EINGEPLANT"] },
    },
    data: { klärungsTyp: "MA_BLOCKIERT" },
  });

  await logAudit({
    action: "MITARBEITER_BLOCKIERT",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Mitarbeiter",
    entityId: mitarbeiterId,
    metadata: { kind: "blockung-created", grund: parsed.grund, von: parsed.vonDatum, bis: parsed.bisDatum },
  });

  redirect(`/mitarbeiter/${mitarbeiterId}?msg=blockung-angelegt`);
}

export async function deleteBlockung(
  mitarbeiterId: string,
  blockungId: string,
): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const db = await getTenantDb(ctx.tenantSlug);

  const b = await db.mitarbeiterBlockung.findUnique({ where: { id: blockungId } });
  if (!b || b.mitarbeiterId !== mitarbeiterId) {
    redirect(`/mitarbeiter/${mitarbeiterId}?msg=not-found`);
  }

  await db.mitarbeiterBlockung.delete({ where: { id: blockungId } });

  // Klärungs-Markierung entfernen für Termine die wieder OK sind
  // (vereinfacht: alle MA_BLOCKIERT-Markierungen dieses MA in dem Zeitraum)
  await db.termin.updateMany({
    where: {
      mitarbeiterId,
      start: { gte: b.vonDatum, lte: b.bisDatum },
      klärungsTyp: "MA_BLOCKIERT",
    },
    data: { klärungsTyp: null },
  });

  await logAudit({
    action: "MITARBEITER_UPDATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Mitarbeiter",
    entityId: mitarbeiterId,
    metadata: { kind: "blockung-deleted", blockungId },
  });

  redirect(`/mitarbeiter/${mitarbeiterId}?msg=blockung-entfernt`);
}
