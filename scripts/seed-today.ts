/**
 * Erzeugt für HEUTE eine realistische Termin-Verteilung in einem Tenant.
 * Standard: berlin · 30 Termine · 8:00–18:00 · Status-Mix.
 *
 * Aufruf: pnpm ab-planung seed:today [--tenant=berlin] [--count=30]
 */
import { loadKey, decrypt } from "../packages/core/src/crypto";
import { getRegistryClient } from "../packages/prisma-registry/src/index";
import { getTenantClient } from "../packages/prisma-tenant/src/index";
import { estimateDurationSec, type LatLng } from "../packages/core/src/distance";

export async function seedToday(opts: { slug: string; count: number }) {
  const key = loadKey(process.env.ENCRYPTION_KEY);
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug: opts.slug } });
  if (!tenant) throw new Error(`Tenant ${opts.slug} nicht gefunden`);
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  const db = getTenantClient(opts.slug, dbUrl);

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const todayStart = new Date(now);
  const todayEnd = new Date(now.getTime() + 86400000);

  // Bestehende Termine von HEUTE löschen (samt history)
  const heuteTermine = await db.termin.findMany({
    where: { start: { gte: todayStart, lt: todayEnd } },
    select: { id: true },
  });
  if (heuteTermine.length > 0) {
    const ids = heuteTermine.map((t) => t.id);
    await db.terminHistory.deleteMany({ where: { terminId: { in: ids } } });
    await db.terminMitarbeiter.deleteMany({ where: { terminId: { in: ids } } });
    await db.termin.deleteMany({ where: { id: { in: ids } } });
    console.log(`[${opts.slug}] ${heuteTermine.length} alte Termine von heute gelöscht`);
  }

  // Aktive Patienten + Mitarbeiter mit Geo
  const patienten = await db.patient.findMany({
    where: {
      status: "AKTIV",
      latitude: { not: null },
      longitude: { not: null },
    },
    include: {
      benötigteQualis: { include: { qualifikation: true } },
    },
  });
  const mitarbeiter = await db.mitarbeiter.findMany({
    where: { status: "AKTIV", latitude: { not: null }, longitude: { not: null } },
    include: { qualifikationen: { include: { qualifikation: true } } },
  });

  if (patienten.length === 0 || mitarbeiter.length === 0) {
    throw new Error(
      `Nicht genug Stammdaten in ${opts.slug} — Patienten: ${patienten.length}, MA: ${mitarbeiter.length}`,
    );
  }

  console.log(
    `[${opts.slug}] Quellen: ${patienten.length} aktive Patienten, ${mitarbeiter.length} aktive MA`,
  );

  // Zeitslots (gestaffelt) — alle 15 Min Slots zwischen 7:30 und 18:00
  const slots: Array<{ stunde: number; minute: number }> = [];
  for (let h = 7; h <= 18; h++) {
    for (const m of [0, 15, 30, 45]) {
      if (h === 7 && m < 30) continue;
      if (h === 18 && m > 0) continue;
      slots.push({ stunde: h, minute: m });
    }
  }
  // Shuffle
  shuffle(slots);

  // Wie viele Termine pro MA? Verteile count auf 60% der MA.
  const numActiveMa = Math.max(3, Math.ceil(mitarbeiter.length * 0.75));
  const activeMa = shuffle([...mitarbeiter]).slice(0, numActiveMa);

  // Status-Mix für die Termine
  const statusMix = buildStatusMix(opts.count);
  shuffle(statusMix);

  const dauern = [30, 30, 45, 45, 60, 60, 60, 90];

  // Tracking: welche Slots pro MA schon belegt sind (um Konflikte zu vermeiden)
  const occupiedByMa = new Map<string, Array<{ start: Date; ende: Date }>>();
  for (const ma of activeMa) occupiedByMa.set(ma.id, []);

  const created: Array<{ id: string; status: string; ma: string; zeit: string }> = [];
  let slotIdx = 0;
  let patientCycle = 0;

  for (let i = 0; i < opts.count; i++) {
    // Patient round-robin mit Shuffle
    const patient = patienten[(patientCycle++ * 7) % patienten.length]!;

    // Quali-passenden MA finden
    const benötigteQualiIds = new Set(
      patient.benötigteQualis.map((q) => q.qualifikationId),
    );
    const passendeMa = activeMa.filter((m) => {
      const maQualiIds = new Set(m.qualifikationen.map((q) => q.qualifikationId));
      return [...benötigteQualiIds].every((qid) => maQualiIds.has(qid));
    });
    if (passendeMa.length === 0) continue;

    // Dauer + status auswählen
    const dauer = dauern[i % dauern.length]!;
    const status = statusMix[i] ?? "OFFEN";

    // Slot suchen der bei mindestens einem MA frei ist
    let ma: typeof passendeMa[number] | null = null;
    let slot: { stunde: number; minute: number } | null = null;
    for (let attempt = 0; attempt < slots.length; attempt++) {
      const tryslot = slots[(slotIdx + attempt) % slots.length]!;
      const start = new Date(todayStart);
      start.setHours(tryslot.stunde, tryslot.minute, 0, 0);
      const ende = new Date(start.getTime() + dauer * 60_000);
      if (ende.getTime() > todayEnd.getTime()) continue;

      const candidate = passendeMa.find((m) => {
        const occ = occupiedByMa.get(m.id) ?? [];
        return !occ.some((o) => !(ende <= o.start || start >= o.ende));
      });
      if (candidate) {
        ma = candidate;
        slot = tryslot;
        slotIdx = (slotIdx + attempt + 1) % slots.length;
        break;
      }
    }
    if (!ma || !slot) continue;

    const start = new Date(todayStart);
    start.setHours(slot.stunde, slot.minute, 0, 0);
    const ende = new Date(start.getTime() + dauer * 60_000);

    // Wegzeit-Schätzung
    let wegzeit: number | null = null;
    if (
      ma.latitude != null &&
      ma.longitude != null &&
      patient.latitude != null &&
      patient.longitude != null
    ) {
      const home: LatLng = { lat: ma.latitude, lng: ma.longitude };
      const pat: LatLng = { lat: patient.latitude, lng: patient.longitude };
      const mode = ma.fahrzeug === "PKW" ? "DRIVING" : "TRANSIT";
      wegzeit = Math.round(estimateDurationSec(home, pat, mode) / 60);
    }

    // Mit/ohne MA je nach Status
    const ohneMa = status === "OFFEN" && Math.random() < 0.6;
    const assignedMaId = ohneMa ? null : ma.id;
    const zuweisungsTyp = ohneMa ? null : Math.random() < 0.3 ? "AUTOMATISCH" : "MANUELL";

    // Klärungs-Markierung bei manchen
    let klärungsTyp: "NEU_ANGELEGT_KEIN_MA" | null = null;
    if (ohneMa && Math.random() < 0.4) {
      klärungsTyp = "NEU_ANGELEGT_KEIN_MA";
    }

    const t = await db.termin.create({
      data: {
        patientId: patient.id,
        mitarbeiterId: assignedMaId,
        start,
        ende,
        dauerMinuten: dauer,
        wegzeitStart: assignedMaId ? wegzeit : null,
        status: status,
        ampelStatus: "NICHT_ANALYSIERT",
        zuweisungsTyp: zuweisungsTyp,
        klärungsTyp,
        einmalig: true,
      },
    });

    if (assignedMaId) {
      const arr = occupiedByMa.get(assignedMaId) ?? [];
      arr.push({ start, ende });
      occupiedByMa.set(assignedMaId, arr);
    }

    created.push({
      id: t.id,
      status: status,
      ma: assignedMaId
        ? `${ma.nachname}, ${ma.vorname[0]}.`
        : "—",
      zeit: `${String(slot.stunde).padStart(2, "0")}:${String(slot.minute).padStart(2, "0")}`,
    });
  }

  console.log(`\n[${opts.slug}] ✓ ${created.length} Termine für heute erzeugt:\n`);
  const byStatus = new Map<string, number>();
  for (const c of created) {
    byStatus.set(c.status, (byStatus.get(c.status) ?? 0) + 1);
  }
  for (const [s, n] of [...byStatus.entries()].sort()) {
    console.log(`    ${s.padEnd(28)} ${n}`);
  }
  const ohne = created.filter((c) => c.ma === "—").length;
  console.log(`    ${"  → davon ohne MA".padEnd(28)} ${ohne}`);

  console.log(`\n[${opts.slug}] Sample (erste 10):`);
  for (const c of created.slice(0, 10)) {
    console.log(`    ${c.zeit}   ${c.ma.padEnd(20)}   ${c.status}`);
  }
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

function buildStatusMix(n: number): string[] {
  // Verteilung: 50% OFFEN, 30% MITARBEITER_ZUGEWIESEN, 12% DURCHGEFUEHRT, 4% AUSFALL, 4% WIEDERVORLAGE
  const out: string[] = [];
  const push = (s: string, count: number) => {
    for (let i = 0; i < count; i++) out.push(s);
  };
  push("OFFEN", Math.round(n * 0.4));
  push("MITARBEITER_ZUGEWIESEN", Math.round(n * 0.35));
  push("DURCHGEFUEHRT", Math.round(n * 0.12));
  push("AUSFALL", Math.max(1, Math.round(n * 0.04)));
  push("WIEDERVORLAGE", Math.max(1, Math.round(n * 0.04)));
  push("IN_ARBEIT", Math.max(1, Math.round(n * 0.05)));
  while (out.length < n) out.push("OFFEN");
  return out.slice(0, n);
}
