/**
 * Deutsche Feiertage pro Bundesland. Phase 1: hardcoded für 2026/2027.
 * Phase 3 ggf. Nager.Date-API-Integration.
 */

export type Bundesland = "BE" | "SN" | "MV";

type FeiertagDef = { date: string; name: string; länder: Bundesland[] };

const ALL: FeiertagDef[] = [
  // bundesweit
  { date: "2026-01-01", name: "Neujahr", länder: ["BE", "SN", "MV"] },
  { date: "2026-04-03", name: "Karfreitag", länder: ["BE", "SN", "MV"] },
  { date: "2026-04-06", name: "Ostermontag", länder: ["BE", "SN", "MV"] },
  { date: "2026-05-01", name: "Tag der Arbeit", länder: ["BE", "SN", "MV"] },
  { date: "2026-05-14", name: "Christi Himmelfahrt", länder: ["BE", "SN", "MV"] },
  { date: "2026-05-25", name: "Pfingstmontag", länder: ["BE", "SN", "MV"] },
  { date: "2026-10-03", name: "Tag der Deutschen Einheit", länder: ["BE", "SN", "MV"] },
  { date: "2026-12-25", name: "1. Weihnachtstag", länder: ["BE", "SN", "MV"] },
  { date: "2026-12-26", name: "2. Weihnachtstag", länder: ["BE", "SN", "MV"] },
  // Land-spezifisch
  { date: "2026-03-08", name: "Internationaler Frauentag", länder: ["BE"] },
  { date: "2026-10-31", name: "Reformationstag", länder: ["SN", "MV"] },
  { date: "2026-11-18", name: "Buß- und Bettag", länder: ["SN"] },

  // 2027
  { date: "2027-01-01", name: "Neujahr", länder: ["BE", "SN", "MV"] },
  { date: "2027-03-26", name: "Karfreitag", länder: ["BE", "SN", "MV"] },
  { date: "2027-03-29", name: "Ostermontag", länder: ["BE", "SN", "MV"] },
  { date: "2027-05-01", name: "Tag der Arbeit", länder: ["BE", "SN", "MV"] },
  { date: "2027-05-06", name: "Christi Himmelfahrt", länder: ["BE", "SN", "MV"] },
  { date: "2027-05-17", name: "Pfingstmontag", länder: ["BE", "SN", "MV"] },
  { date: "2027-10-03", name: "Tag der Deutschen Einheit", länder: ["BE", "SN", "MV"] },
  { date: "2027-12-25", name: "1. Weihnachtstag", länder: ["BE", "SN", "MV"] },
  { date: "2027-12-26", name: "2. Weihnachtstag", länder: ["BE", "SN", "MV"] },
  { date: "2027-03-08", name: "Internationaler Frauentag", länder: ["BE"] },
  { date: "2027-10-31", name: "Reformationstag", länder: ["SN", "MV"] },
  { date: "2027-11-17", name: "Buß- und Bettag", länder: ["SN"] },
];

export function feiertageFürBundesland(bl: Bundesland): FeiertagDef[] {
  return ALL.filter((f) => f.länder.includes(bl));
}

export function feiertagsSet(bl: Bundesland): Set<string> {
  return new Set(feiertageFürBundesland(bl).map((f) => f.date));
}

/** Standort-Slug → Bundesland */
export function bundeslandForTenant(slug: string): Bundesland {
  switch (slug) {
    case "berlin":
      return "BE";
    case "dresden":
      return "SN";
    case "schwerin":
      return "MV";
    default:
      return "BE";
  }
}
