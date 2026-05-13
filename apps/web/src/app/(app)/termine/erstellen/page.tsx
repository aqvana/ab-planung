import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { Wizard } from "./Wizard";
import { feiertageFürBundesland, bundeslandForTenant } from "@abp/core/feiertage";

export const dynamic = "force-dynamic";

export default async function TermineErstellenPage({
  searchParams,
}: {
  searchParams: Promise<{ patient?: string; error?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);

  // Patienten-Liste für Schritt 1
  const patienten = await db.patient.findMany({
    where: { status: "AKTIV" },
    select: {
      id: true,
      vorname: true,
      nachname: true,
      ort: true,
      plz: true,
      pflegegrad: true,
      zeitraumBeginn: true,
      zeitraumEnde: true,
      _count: { select: { termine: true } },
      termine: {
        where: { status: { notIn: ["STORNIERT", "AUSFALL"] } },
        select: { start: true },
        orderBy: { start: "desc" },
        take: 1,
      },
    },
    orderBy: [{ nachname: "asc" }, { vorname: "asc" }],
  });

  const patientenList = patienten.map((p) => ({
    id: p.id,
    vorname: p.vorname,
    nachname: p.nachname,
    ort: p.ort,
    plz: p.plz,
    pflegegrad: p.pflegegrad,
    zeitraumBeginn: p.zeitraumBeginn.toISOString(),
    zeitraumEnde: p.zeitraumEnde?.toISOString() ?? null,
    terminCount: p._count.termine,
    letzterTermin: p.termine[0]?.start.toISOString() ?? null,
  }));

  // Falls preselected Patient via Query: dessen Termine + Quali-Bedarf laden
  let preselected: PreselectedPatient | null = null;
  if (sp.patient) {
    preselected = await loadPatientDetail(db, sp.patient);
  }

  const bl = bundeslandForTenant(ctx.tenantSlug);
  const feiertage = feiertageFürBundesland(bl).map((f) => ({ date: f.date, name: f.name }));

  // Aktive Mitarbeiter für Manuell-Modus-Dropdown + Override-Auswahl
  const aktiveMa = await db.mitarbeiter.findMany({
    where: { status: "AKTIV" },
    select: {
      id: true,
      vorname: true,
      nachname: true,
      anstellungsart: { select: { code: true } },
      fahrzeug: true,
    },
    orderBy: [{ nachname: "asc" }, { vorname: "asc" }],
  });
  const maList: MitarbeiterRef[] = aktiveMa.map((m) => ({
    id: m.id,
    name: `${m.vorname} ${m.nachname}`,
    anstellungsCode: m.anstellungsart.code,
    fahrzeug: m.fahrzeug,
  }));

  return (
    <PageScaffold
      title="Termine erstellen"
      description="Wiederkehrendes Muster aus der Termin-Historie erkennen, anpassen und neue Termine anlegen."
    >
      {sp.error && (
        <div className="danger-card mb-4">
          {decodeURIComponent(sp.error)}
        </div>
      )}
      <Wizard
        tenantSlug={ctx.tenantSlug}
        patienten={patientenList}
        preselected={preselected}
        feiertage={feiertage}
        mitarbeiterList={maList}
      />
    </PageScaffold>
  );
}

export type MitarbeiterRef = {
  id: string;
  name: string;
  anstellungsCode: string;
  fahrzeug: string;
};

export type PatientListItem = {
  id: string;
  vorname: string;
  nachname: string;
  ort: string;
  plz: string;
  pflegegrad: number | null;
  zeitraumBeginn: string;
  zeitraumEnde: string | null;
  terminCount: number;
  letzterTermin: string | null;
};

export type PreselectedPatient = {
  id: string;
  vorname: string;
  nachname: string;
  ort: string;
  plz: string;
  pflegegrad: number | null;
  zeitraumBeginn: string;
  zeitraumEnde: string | null;
  qualis: string[];
  vergangeneTermine: { start: string; ende: string; dauerMinuten: number }[];
  bestehendeTermine: { id: string; start: string; ende: string; status: string }[];
};

async function loadPatientDetail(
  db: Awaited<ReturnType<typeof getTenantDb>>,
  patientId: string,
): Promise<PreselectedPatient | null> {
  const p = await db.patient.findUnique({
    where: { id: patientId },
    select: {
      id: true,
      vorname: true,
      nachname: true,
      ort: true,
      plz: true,
      pflegegrad: true,
      zeitraumBeginn: true,
      zeitraumEnde: true,
      benötigteQualis: { include: { qualifikation: { select: { name: true } } } },
    },
  });
  if (!p) return null;

  // Pattern-Detection braucht ≥4 Termine. Wir nehmen primär vergangene (echte
  // Historie). Wenn der Patient frisch ist und kaum vergangene Termine hat,
  // fallen wir auf die nächsten geplanten Termine zurück — das Pattern liegt
  // ja auch dort, nur in der Zukunft.
  const vergangeneRaw = await db.termin.findMany({
    where: {
      patientId: p.id,
      status: { notIn: ["STORNIERT", "AUSFALL"] },
      start: { lt: new Date() },
    },
    select: { start: true, ende: true, dauerMinuten: true },
    orderBy: { start: "desc" },
    take: 12,
  });
  let vergangene = vergangeneRaw;
  if (vergangeneRaw.length < 4) {
    const zukünftigeFürPattern = await db.termin.findMany({
      where: {
        patientId: p.id,
        status: { notIn: ["STORNIERT", "AUSFALL"] },
        start: { gte: new Date() },
      },
      select: { start: true, ende: true, dauerMinuten: true },
      orderBy: { start: "asc" },
      take: 12,
    });
    // Vergangene + frühe zukünftige zusammenführen, damit die Detection
    // genug Datenpunkte hat
    vergangene = [...vergangeneRaw, ...zukünftigeFürPattern];
  }

  // Bestehende zukünftige Termine (für Konflikt-Detection)
  const bestehende = await db.termin.findMany({
    where: {
      patientId: p.id,
      status: { notIn: ["STORNIERT", "AUSFALL"] },
      start: { gte: new Date() },
    },
    select: { id: true, start: true, ende: true, status: true },
    orderBy: { start: "asc" },
  });

  return {
    id: p.id,
    vorname: p.vorname,
    nachname: p.nachname,
    ort: p.ort,
    plz: p.plz,
    pflegegrad: p.pflegegrad,
    zeitraumBeginn: p.zeitraumBeginn.toISOString(),
    zeitraumEnde: p.zeitraumEnde?.toISOString() ?? null,
    qualis: p.benötigteQualis.map((q) => q.qualifikation.name),
    vergangeneTermine: vergangene
      .reverse()
      .map((t) => ({
        start: t.start.toISOString(),
        ende: t.ende.toISOString(),
        dauerMinuten: t.dauerMinuten,
      })),
    bestehendeTermine: bestehende.map((t) => ({
      id: t.id,
      start: t.start.toISOString(),
      ende: t.ende.toISOString(),
      status: t.status,
    })),
  };
}
