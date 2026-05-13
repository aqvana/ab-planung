"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { logAudit } from "@/lib/audit";
import { generateTermine } from "@/lib/termine/generate-termine";

const PatternSchema = z.object({
  wochentage: z.array(z.number().int().min(1).max(7)).min(1, "Mindestens ein Wochentag"),
  uhrzeit: z.string().regex(/^\d{1,2}:\d{2}$/, "Uhrzeit ungültig"),
  dauerMinuten: z.number().int().min(5).max(480),
  intervallWochen: z.number().int().refine((v) => [1, 2, 4].includes(v), "Intervall muss 1, 2 oder 4 sein"),
});

const ZuweisungSchema = z.object({
  isoKey: z.string(),
  mitarbeiterId: z.string().nullable(),
});

const BatchSchema = z.object({
  patientId: z.string().min(1),
  pattern: PatternSchema,
  zeitraum: z.object({
    beginn: z.string().min(10),
    ende: z.string().min(10),
  }),
  ausnahmen: z.array(z.string()).default([]), // isoKey YYYY-MM-DD
  feiertageSkippen: z.boolean().default(true),
  /**
   * Optional: pro Termin (isoKey YYYY-MM-DD) eine Mitarbeiter-ID.
   * - mitarbeiterId !== null → direkt zuweisen (mit Server-Re-Validation)
   * - mitarbeiterId === null → Termin bleibt OFFEN (Klärung)
   * - Schlüssel fehlt → Termin bleibt OFFEN (Klärung)
   */
  zuweisungen: z.array(ZuweisungSchema).default([]),
  /** "SMART" / "FIXED_MA" / "OFFEN" — nur für Audit-Metadata */
  zuweisungsModus: z.enum(["SMART", "FIXED_MA", "OFFEN"]).default("OFFEN"),
});

export type CreateBatchInput = z.infer<typeof BatchSchema>;

export type FailedAssignmentReason =
  | "MA_NICHT_AKTIV"
  | "MA_BLOCKIERT"
  | "QUALI_FEHLT"
  | "TERMIN_KONFLIKT"
  | "MA_NICHT_GEFUNDEN";

export type CreateBatchResult = {
  ok: boolean;
  serieId?: string;
  created?: number;
  zugewiesen?: number;
  /** Termine die in Klärung gelandet sind (entweder so gewollt oder durch Re-Validation) */
  klärung?: number;
  /** Pro Termin der nicht zugewiesen werden konnte: warum */
  failedAssignments?: { isoKey: string; reason: FailedAssignmentReason }[];
  skippedHolidays?: number;
  skippedManual?: number;
  conflicts?: number;
  error?: string;
};

/**
 * Erzeugt eine TerminSerie + alle generierten Termine in einer Transaction.
 * Feiertage werden — wenn `feiertageSkippen` aus ist — als Termin mit
 * klärungsTyp=FEIERTAG eingestellt.
 *
 * Wenn `zuweisungen` mitgegeben: jede Zuweisung wird Server-side gegen Hard-Filter
 * geprüft (Quali, Blockung, Termin-Konflikt) — bei Bestätigung wird der Termin
 * mit `mitarbeiterId + status=MITARBEITER_ZUGEWIESEN` angelegt. Bei Bruch: Termin
 * bleibt OFFEN mit `klärungsTyp=NEU_ANGELEGT_KEIN_MA` und landet in `failedAssignments`.
 */
export async function createTerminBatch(
  input: CreateBatchInput,
): Promise<CreateBatchResult> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);

  const parsed = BatchSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Ungültige Eingabe" };
  }
  const data = parsed.data;

  const beginn = new Date(`${data.zeitraum.beginn}T00:00:00`);
  const ende = new Date(`${data.zeitraum.ende}T23:59:59`);
  if (Number.isNaN(beginn.getTime()) || Number.isNaN(ende.getTime())) {
    return { ok: false, error: "Datum ungültig" };
  }
  if (beginn >= ende) {
    return { ok: false, error: "Beginn muss vor Ende liegen" };
  }

  const db = await getTenantDb(ctx.tenantSlug);

  const patient = await db.patient.findUnique({
    where: { id: data.patientId },
    include: {
      benötigteQualis: { select: { qualifikationId: true } },
    },
  });
  if (!patient) return { ok: false, error: "Patient nicht gefunden" };
  if (patient.status !== "AKTIV") return { ok: false, error: "Patient ist nicht aktiv" };

  const benötigteQualiIds = new Set(patient.benötigteQualis.map((q) => q.qualifikationId));

  // Bestehende Termine im Zeitraum (für Konflikt-Detection)
  const bestehende = await db.termin.findMany({
    where: {
      patientId: patient.id,
      start: { gte: beginn, lt: ende },
      status: { notIn: ["STORNIERT", "AUSFALL"] },
    },
    select: { id: true, start: true, ende: true, status: true },
  });

  const result = generateTermine({
    pattern: data.pattern,
    zeitraum: { beginn, ende },
    ausnahmen: new Set(data.ausnahmen),
    feiertageSkippen: data.feiertageSkippen,
    tenantSlug: ctx.tenantSlug,
    bestehendeTermine: bestehende,
  });

  // Nur Termine anlegen die nicht geskipped/konflikt sind. Feiertage:
  // - feiertageSkippen=true → garnicht generiert
  // - feiertageSkippen=false → werden als KLÄRUNG_FEIERTAG angelegt
  const toCreate = result.termine.filter(
    (t) => !t.skipped && !t.conflictsWith,
  );

  if (toCreate.length === 0) {
    return { ok: false, error: "Keine anlegbaren Termine — alles geskippt oder kollidiert" };
  }

  // ── Server-Side Re-Validation der Zuweisungen ──────────────────────────
  // Sammeln aller MA-IDs aus dem Wunschliste
  const zuweisungenByIso = new Map<string, string | null>();
  for (const z of data.zuweisungen) zuweisungenByIso.set(z.isoKey, z.mitarbeiterId);
  const requestedMaIds = new Set(
    [...zuweisungenByIso.values()].filter((id): id is string => !!id),
  );

  const failedAssignments: { isoKey: string; reason: FailedAssignmentReason }[] = [];
  // Pro isoKey: final MA-ID oder null (=Klärung)
  const finalAssignment = new Map<string, string | null>();

  if (requestedMaIds.size > 0) {
    // MA-Daten upfront laden für Re-Validation
    const maList = await db.mitarbeiter.findMany({
      where: { id: { in: [...requestedMaIds] } },
      include: {
        qualifikationen: { select: { qualifikationId: true } },
        blockungen: {
          where: {
            vonDatum: { lte: ende },
            bisDatum: { gte: beginn },
          },
        },
      },
    });
    const maById = new Map(maList.map((m) => [m.id, m]));

    // Existierende Termine aller relevanten MA im Zeitraum für Konflikt-Check
    const maTermine = await db.termin.findMany({
      where: {
        mitarbeiterId: { in: [...requestedMaIds] },
        start: { gte: beginn, lt: ende },
        status: { notIn: ["STORNIERT", "AUSFALL"] },
      },
      select: { mitarbeiterId: true, start: true, ende: true },
    });
    type Span = { start: Date; ende: Date };
    const termineByMa = new Map<string, Span[]>();
    for (const t of maTermine) {
      if (!t.mitarbeiterId) continue;
      const arr = termineByMa.get(t.mitarbeiterId) ?? [];
      arr.push({ start: t.start, ende: t.ende });
      termineByMa.set(t.mitarbeiterId, arr);
    }

    // Pro generiertem Termin: Wunsch-MA prüfen
    for (const tc of toCreate) {
      const wunschMaId = zuweisungenByIso.get(tc.isoKey);
      if (!wunschMaId) {
        finalAssignment.set(tc.isoKey, null);
        continue;
      }
      const ma = maById.get(wunschMaId);
      if (!ma || ma.status !== "AKTIV") {
        failedAssignments.push({ isoKey: tc.isoKey, reason: "MA_NICHT_AKTIV" });
        finalAssignment.set(tc.isoKey, null);
        continue;
      }

      // Quali-Check
      const maQualiIds = new Set(ma.qualifikationen.map((q) => q.qualifikationId));
      const fehlende = [...benötigteQualiIds].filter((qid) => !maQualiIds.has(qid));
      if (fehlende.length > 0) {
        failedAssignments.push({ isoKey: tc.isoKey, reason: "QUALI_FEHLT" });
        finalAssignment.set(tc.isoKey, null);
        continue;
      }

      // Blockung-Check (am Termin-Datum)
      const blockedThisDay = ma.blockungen.some(
        (b) => b.vonDatum <= tc.date && b.bisDatum >= tc.date,
      );
      if (blockedThisDay) {
        failedAssignments.push({ isoKey: tc.isoKey, reason: "MA_BLOCKIERT" });
        finalAssignment.set(tc.isoKey, null);
        continue;
      }

      // Konflikt-Check (gegen DB-Termine + bereits in dieser Batch zugewiesene)
      const existing = termineByMa.get(wunschMaId) ?? [];
      // Bisher in dieser Batch dem MA zugewiesene Termine (chronologische Vorgänger):
      const batchAlreadyAssigned: Span[] = [];
      for (const [iso, maId] of finalAssignment) {
        if (maId !== wunschMaId) continue;
        const prev = toCreate.find((x) => x.isoKey === iso);
        if (!prev) continue;
        batchAlreadyAssigned.push({ start: prev.date, ende: prev.endDate });
      }
      const allSpans = [...existing, ...batchAlreadyAssigned];
      const conflict = allSpans.some(
        (s) => !(tc.endDate <= s.start || tc.date >= s.ende),
      );
      if (conflict) {
        failedAssignments.push({ isoKey: tc.isoKey, reason: "TERMIN_KONFLIKT" });
        finalAssignment.set(tc.isoKey, null);
        continue;
      }

      // ✓ alle Filter passed
      finalAssignment.set(tc.isoKey, wunschMaId);
    }
  }

  // ── Transaction: Serie + Termine ──────────────────────────────────────────
  const serieId = await db.$transaction(async (tx) => {
    const serie = await tx.terminSerie.create({
      data: {
        patientId: patient.id,
        intervallWochen: data.pattern.intervallWochen,
        wochentage: data.pattern.wochentage,
        uhrzeit: data.pattern.uhrzeit,
        dauerMinuten: data.pattern.dauerMinuten,
        beginn,
        ende,
        status: "AKTIV",
      },
    });

    // Termin-Anlage je nach Zuweisung
    await Promise.all(
      toCreate.map((t) => {
        const maId = finalAssignment.get(t.isoKey) ?? null;
        const wasRequested = zuweisungenByIso.get(t.isoKey);
        const couldNotAssign = wasRequested && maId !== wasRequested;
        return tx.termin.create({
          data: {
            patientId: patient.id,
            serieId: serie.id,
            start: t.date,
            ende: t.endDate,
            dauerMinuten: data.pattern.dauerMinuten,
            mitarbeiterId: maId,
            // Mit MA → ENTWURF (Planer prüft + gibt frei). Ohne MA → OFFEN.
            status: maId ? ("ENTWURF" as const) : ("OFFEN" as const),
            zuweisungsTyp: maId
              ? data.zuweisungsModus === "SMART"
                ? ("AUTOMATISCH" as const)
                : ("MANUELL" as const)
              : null,
            ampelStatus: "NICHT_ANALYSIERT" as const,
            klärungsTyp: t.isHoliday
              ? ("FEIERTAG" as const)
              : couldNotAssign
                ? ("NEU_ANGELEGT_KEIN_MA" as const)
                : !maId && data.zuweisungsModus !== "OFFEN"
                  ? ("NEU_ANGELEGT_KEIN_MA" as const)
                  : null,
          },
        });
      }),
    );

    // Patient-Zeitraum immer aus realen Terminen ableiten:
    //  - zeitraumBeginn nach hinten ziehen wenn ein neuer Termin früher liegt
    //  - zeitraumEnde fortschreiben wenn ein neuer Termin später liegt
    if (toCreate.length > 0) {
      const startTimes = toCreate.map((t) => t.date.getTime());
      const first = new Date(Math.min(...startTimes));
      const last = new Date(Math.max(...startTimes));
      const zeitraumUpdate: { zeitraumBeginn?: Date; zeitraumEnde?: Date } = {};
      if (!patient.zeitraumBeginn || first < patient.zeitraumBeginn) {
        zeitraumUpdate.zeitraumBeginn = first;
      }
      if (!patient.zeitraumEnde || last > patient.zeitraumEnde) {
        zeitraumUpdate.zeitraumEnde = last;
      }
      if (Object.keys(zeitraumUpdate).length > 0) {
        await tx.patient.update({
          where: { id: patient.id },
          data: zeitraumUpdate,
        });
      }
    }

    return serie.id;
  });

  const zugewiesen = [...finalAssignment.values()].filter((v) => v !== null).length;
  const klärung = toCreate.length - zugewiesen;

  await logAudit({
    action: "SERIE_CREATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "TerminSerie",
    entityId: serieId,
    metadata: {
      type: "SERIE_CREATED",
      patientId: patient.id,
      pattern: data.pattern,
      zeitraum: data.zeitraum,
      modus: data.zuweisungsModus,
      created: toCreate.length,
      zugewiesen,
      klärung,
      holidays: result.stats.holidays,
      conflicts: result.stats.conflicts,
      skipped: result.stats.skipped,
      failed: failedAssignments.length,
    },
  });

  return {
    ok: true,
    serieId,
    created: toCreate.length,
    zugewiesen,
    klärung,
    failedAssignments: failedAssignments.length > 0 ? failedAssignments : undefined,
    skippedHolidays: data.feiertageSkippen ? result.stats.holidays : 0,
    skippedManual: result.stats.skipped,
    conflicts: result.stats.conflicts,
  };
}

/** Form-Wrapper für klassisches Server-Action-POST aus dem Wizard. */
export async function createTerminBatchForm(formData: FormData): Promise<void> {
  const json = formData.get("payload");
  if (typeof json !== "string") redirect("/termine?msg=batch-bad-payload");

  let input: CreateBatchInput;
  try {
    input = JSON.parse(json as string) as CreateBatchInput;
  } catch {
    redirect("/termine?msg=batch-bad-json");
  }

  const result = await createTerminBatch(input);
  if (!result.ok) {
    redirect(`/termine/erstellen?error=${encodeURIComponent(result.error ?? "unknown")}`);
  }
  redirect(`/termine?msg=batch-ok&n=${result.created}&serie=${result.serieId}`);
}
