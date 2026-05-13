import { NextResponse, type NextRequest } from "next/server";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { analyseTermin } from "@/lib/scoring/analyse-termin";

export const dynamic = "force-dynamic";

/**
 * Hintergrund-Bewertung — verarbeitet pro Aufruf bis zu BATCH_SIZE Termine,
 * die noch nicht bewertet wurden. Die Client-Komponente BackgroundAnalyser
 * ruft diesen Endpoint regelmäßig auf, solange noch offene Termine da sind.
 *
 * Sicherheits-Regel: nur Owner/Planer (nicht Pfleger) — Bewertung dient der
 * Planungs-Sicht.
 *
 * Reihenfolge: zukünftige Termine ab heute zuerst, sortiert nach Start-Datum
 * (was bald kommt zuerst). Termine die schon vorbei sind brauchen keine
 * Bewertung mehr — die Bewertung dient ja zur Planung.
 */

const BATCH_SIZE = 3;

type AutoAnalyseResponse = {
  /** Wie viele Termine in diesem Aufruf bewertet wurden */
  processed: number;
  /** Wie viele noch offen sind (Soll-Restmenge nach diesem Aufruf) */
  remaining: number;
  /** true = es gibt noch was zu tun, Client soll weiter pollen */
  more: boolean;
};

export async function POST(_req: NextRequest): Promise<NextResponse<AutoAnalyseResponse>> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const db = await getTenantDb(ctx.tenantSlug);

  const heute = new Date();
  heute.setHours(0, 0, 0, 0);

  // Kandidaten: nicht bewertet, nicht archiviert, in der Zukunft,
  // nicht in einem End-Status (STORNIERT / DURCHGEFUEHRT / AUSFALL)
  const candidates = await db.termin.findMany({
    where: {
      ampelStatus: "NICHT_ANALYSIERT",
      archived: false,
      start: { gte: heute },
      status: { notIn: ["STORNIERT", "DURCHGEFUEHRT", "AUSFALL"] },
    },
    select: { id: true },
    orderBy: { start: "asc" },
    take: BATCH_SIZE,
  });

  // Sequenziell verarbeiten — analyseTermin macht selbst viele DB-Calls;
  // parallel würde Connection-Pool sprengen.
  let processed = 0;
  for (const t of candidates) {
    try {
      await analyseTermin(ctx.tenantSlug, t.id);
      processed++;
    } catch (e) {
      // Einzelne Fehler nicht den ganzen Batch killen lassen
      // eslint-disable-next-line no-console
      console.error(`[auto-analyse] Termin ${t.id}:`, e);
    }
  }

  // Restmenge prüfen, damit der Client weiß ob er weiter pollen muss
  const remaining = await db.termin.count({
    where: {
      ampelStatus: "NICHT_ANALYSIERT",
      archived: false,
      start: { gte: heute },
      status: { notIn: ["STORNIERT", "DURCHGEFUEHRT", "AUSFALL"] },
    },
  });

  return NextResponse.json({
    processed,
    remaining,
    more: remaining > 0,
  });
}
