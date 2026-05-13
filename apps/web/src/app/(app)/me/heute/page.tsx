import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { loadKey, decrypt } from "@abp/core";
import { env } from "@/lib/env";
import {
  PflegerTerminCard,
  type PflegerTermin,
} from "@/components/PflegerTerminCard/PflegerTerminCard";

export const dynamic = "force-dynamic";

const FLASH_MSGS: Record<
  string,
  { tone: "success" | "warn" | "info"; text: string }
> = {
  "ausfall-gemeldet": {
    tone: "warn",
    text: "Ausfall wurde gemeldet — die Planung erhält eine Wiedervorlage.",
  },
  "notiz-gespeichert": { tone: "success", text: "Notiz gespeichert." },
  "schon-ausfall": {
    tone: "info",
    text: "Dieser Termin wurde bereits als Ausfall markiert.",
  },
  "ausfall-nicht-moeglich": {
    tone: "warn",
    text: "Ausfall kann nur für eingeplante oder durchgeführte Termine gemeldet werden.",
  },
  "zu-alt-fuer-korrektur": {
    tone: "info",
    text: "Dieser Termin liegt mehr als 30 Tage zurück — nachträgliche Korrekturen sind nicht mehr möglich.",
  },
  "termin-nicht-gefunden": { tone: "warn", text: "Termin nicht gefunden." },
  "nicht-berechtigt": {
    tone: "warn",
    text: "Du bist für diesen Termin nicht berechtigt.",
  },
};

export default async function MeHeutePage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const ctx = await requireTenantContext();
  const sp = await searchParams;
  const flash = sp.msg ? FLASH_MSGS[sp.msg] : undefined;
  const db = await getTenantDb(ctx.tenantSlug);

  // Pfleger-Profil über GlobalUser-Verknüpfung (oder E-Mail als Fallback)
  const ma =
    (await db.mitarbeiter.findFirst({
      where: { globalUserId: ctx.session.globalUserId },
    })) ??
    (await db.mitarbeiter.findFirst({ where: { email: ctx.session.email } }));

  if (!ma) {
    return (
      <PageScaffold title="Heute" description="Mein Tagesplan">
        <div className="warn-card text-sm">
          Kein Mitarbeiter-Profil in diesem Standort gefunden. Bitte beim Owner
          melden.
        </div>
      </PageScaffold>
    );
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today.getTime() + 86400000);

  const termine = await db.termin.findMany({
    where: {
      OR: [
        { mitarbeiterId: ma.id },
        { coMitarbeiter: { some: { mitarbeiterId: ma.id } } },
      ],
      start: { gte: today, lt: tomorrow },
      status: { in: ["EINGEPLANT", "DURCHGEFUEHRT", "AUSFALL"] },
      archived: false,
    },
    include: {
      patient: {
        include: { benötigteQualis: { include: { qualifikation: true } } },
      },
      coMitarbeiter: {
        include: {
          mitarbeiter: { select: { vorname: true, nachname: true } },
        },
      },
    },
    orderBy: { start: "asc" },
  });

  const key = loadKey(env().ENCRYPTION_KEY);
  const now = new Date();

  // Mapping in das gemeinsame Card-Format + Entschlüsselung Telefon
  const mapped: PflegerTermin[] = termine.map((t) => ({
    id: t.id,
    start: t.start,
    ende: t.ende,
    dauerMinuten: t.dauerMinuten,
    wegzeitStart: t.wegzeitStart,
    status: t.status,
    pflegerNotiz: t.pflegerNotiz,
    ausfallGrund: t.ausfallGrund,
    patient: {
      vorname: t.patient.vorname,
      nachname: t.patient.nachname,
      strasse: t.patient.strasse,
      plz: t.patient.plz,
      ort: t.patient.ort,
      pflegegrad: t.patient.pflegegrad,
      besonderheiten: t.patient.besonderheiten,
      benötigteQualis: t.patient.benötigteQualis,
    },
    telefon: t.patient.telefonEnc
      ? decrypt(Buffer.from(t.patient.telefonEnc), key)
      : null,
    coMitarbeiter: t.coMitarbeiter
      .filter((c) => c.mitarbeiterId !== ma.id)
      .map((c) => c.mitarbeiter),
  }));

  // Aufteilen in „abgeschlossen / vergangen" und „aktuell + zukünftig"
  const vergangen = mapped.filter((t) => t.ende.getTime() < now.getTime());
  const offen = mapped.filter((t) => t.ende.getTime() >= now.getTime());

  const datumLabel = today.toLocaleDateString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });

  return (
    <PageScaffold
      title="Heute"
      description={`${mapped.length} Termin${mapped.length === 1 ? "" : "e"} · ${datumLabel}`}
    >
      {flash && (
        <div
          className={`${
            flash.tone === "success"
              ? "success-card"
              : flash.tone === "warn"
                ? "warn-card"
                : "info-card"
          } mb-4 text-sm`}
        >
          {flash.text}
        </div>
      )}

      {mapped.length === 0 ? (
        <EmptyHeute />
      ) : (
        <>
          {/* Offene / aktuelle / zukünftige Termine */}
          {offen.length > 0 && (
            <div className="space-y-3">
              {offen.map((t) => (
                <PflegerTerminCard key={t.id} termin={t} variant="full" />
              ))}
            </div>
          )}

          {/* Bereits vergangene Termine — schmaler, gedimmt */}
          {vergangen.length > 0 && (
            <div className="mt-6">
              <div
                className="text-[11px] uppercase tracking-wider font-semibold mb-2"
                style={{ color: "var(--fg-subtle)" }}
              >
                Bereits durchgeführt heute
              </div>
              <div className="space-y-2">
                {vergangen.map((t) => (
                  <PflegerTerminCard
                    key={t.id}
                    termin={t}
                    variant="compact"
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </PageScaffold>
  );
}

function EmptyHeute() {
  return (
    <div
      className="card text-center"
      style={{
        padding: "48px 24px",
        background: "var(--surface)",
      }}
    >
      <div
        style={{
          fontSize: 48,
          marginBottom: 12,
          opacity: 0.6,
        }}
      >
        🌤️
      </div>
      <div
        className="font-display"
        style={{
          fontSize: 18,
          fontWeight: 600,
          color: "var(--fg)",
          marginBottom: 4,
        }}
      >
        Heute keine Termine
      </div>
      <div className="text-sm" style={{ color: "var(--fg-muted)" }}>
        Wir wünschen einen entspannten Tag — viel Erfolg bei den nächsten
        Touren.
      </div>
    </div>
  );
}
