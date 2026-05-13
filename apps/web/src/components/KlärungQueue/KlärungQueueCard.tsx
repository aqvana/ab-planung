import Link from "next/link";
import type { Suggestion } from "@/lib/scoring/suggest-resolution";

export type KlärungsTyp =
  | "FEIERTAG"
  | "MA_BLOCKIERT"
  | "NEU_ANGELEGT_KEIN_MA"
  | "AUSFALL_NEUPLANUNG"
  | "PATIENT_STATUS_CHANGE"
  | "UEBERLAST";

// Kompatibilität zur alten Stub-Variante
export type KlärungsItem = {
  id: string;
  klärungsTyp: KlärungsTyp;
  start: Date;
  patientName: string;
  patientOrt: string;
  dauerMinuten: number;
};

const TYP_META: Record<
  string,
  { titel: string; icon: string; tone: "warn" | "danger" | "info" }
> = {
  FEIERTAG: { titel: "Feiertage", icon: "🎉", tone: "warn" },
  MA_BLOCKIERT: { titel: "MA blockiert (Urlaub/Krankheit)", icon: "🚫", tone: "danger" },
  NEU_ANGELEGT_KEIN_MA: { titel: "Noch keinen MA", icon: "➕", tone: "info" },
  AUSFALL_NEUPLANUNG: { titel: "Ausfall — neu planen", icon: "⚠️", tone: "danger" },
  PATIENT_STATUS_CHANGE: { titel: "Patient-Status geändert", icon: "🔄", tone: "warn" },
  UEBERLAST: { titel: "MA-Überlast — umverteilen", icon: "📈", tone: "warn" },
};

export function KlärungQueueCard({
  suggestions,
  total,
}: {
  suggestions: Suggestion[];
  total: number;
}) {
  if (suggestions.length === 0) {
    return (
      <div className="card">
        <h2 className="card-header mb-1">Klärungs-Queue</h2>
        <p className="card-sub mb-3">Aktuell keine offenen Klärungen.</p>
        <div className="success-card text-sm">🎯 Alle Termine sind sauber geplant.</div>
      </div>
    );
  }

  const grouped = new Map<string, Suggestion[]>();
  for (const s of suggestions) {
    if (!grouped.has(s.klärungsTyp)) grouped.set(s.klärungsTyp, []);
    grouped.get(s.klärungsTyp)!.push(s);
  }

  return (
    <div className="card">
      <div className="flex items-baseline justify-between mb-3 flex-wrap gap-2">
        <div>
          <h2 className="card-header">Klärungs-Queue</h2>
          <p className="card-sub">
            {total} Termin{total === 1 ? "" : "e"} brauchen eine Entscheidung — Smart-Vorschläge
            inklusive
          </p>
        </div>
      </div>

      <div className="space-y-5">
        {[...grouped.entries()].map(([typ, group]) => {
          const meta = TYP_META[typ] ?? {
            titel: typ,
            icon: "•",
            tone: "info" as const,
          };
          return (
            <div key={typ}>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-base">{meta.icon}</span>
                <h3 className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
                  {meta.titel}
                </h3>
                <span
                  className={`pill ${
                    meta.tone === "danger"
                      ? "pill-danger"
                      : meta.tone === "warn"
                        ? "pill-warn"
                        : "pill-info"
                  }`}
                >
                  {group.length}
                </span>
              </div>
              <div className="space-y-2">
                {group.slice(0, 6).map((s) => (
                  <SuggestionRow key={s.terminId} s={s} />
                ))}
                {group.length > 6 && (
                  <Link
                    href={`/termine?view=list&klaerung=1&bis=${addDaysISO(new Date(), 90)}`}
                    className="text-xs"
                    style={{ color: "var(--accent)" }}
                  >
                    + {group.length - 6} weitere
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SuggestionRow({ s }: { s: Suggestion }) {
  const ampelClass =
    s.proposedMa?.ampel === "GRUEN"
      ? "ampel-gruen"
      : s.proposedMa?.ampel === "GELB"
        ? "ampel-gelb"
        : s.proposedMa?.ampel === "ROT"
          ? "ampel-rot"
          : "ampel-neutral";
  const scorePct = s.proposedMa ? Math.round(s.proposedMa.score * 100) : 0;

  return (
    <div
      className="rounded-lg p-3"
      style={{
        background: "var(--surface-2)",
        border: "1px solid var(--border)",
      }}
    >
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <div className="flex-1 min-w-0">
          <Link
            href={`/termine/${s.terminId}`}
            className="text-sm font-medium"
            style={{ color: "var(--fg)" }}
          >
            {s.patientName}
          </Link>
          <span
            className="text-xs ml-2 tabular-nums"
            style={{ color: "var(--fg-muted)" }}
          >
            {s.originalDate.toLocaleString("de-DE", {
              weekday: "short",
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            · {s.patientOrt}
          </span>
        </div>
      </div>

      {s.proposedMa ? (
        <div className="mt-2 flex items-start gap-3 flex-wrap">
          <div
            className="flex-1 min-w-0 p-2 rounded-md"
            style={{
              background: "var(--surface)",
              border: "1px solid color-mix(in srgb, var(--accent) 25%, transparent)",
            }}
          >
            <div
              className="text-[10px] uppercase tracking-wide font-semibold mb-0.5"
              style={{ color: "var(--accent)" }}
            >
              🎯 Vorschlag der Planung
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
                {s.proposedMa.name}
              </span>
              <span className={`pill ${ampelClass}`}>{scorePct}/100</span>
              {s.proposedDate && (
                <span className="text-xs" style={{ color: "var(--fg-muted)" }}>
                  verschoben auf{" "}
                  {s.proposedDate.toLocaleDateString("de-DE", {
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                  })}
                </span>
              )}
            </div>
            {s.alternatives.length > 0 && (
              <div
                className="text-[11px] mt-1"
                style={{ color: "var(--fg-subtle)" }}
              >
                Alternativen: {s.alternatives.map((a) => a.name).join(", ")}
              </div>
            )}
          </div>
          <div className="flex gap-2 shrink-0">
            <form
              action={`/api/klaerung/${s.terminId}/uebernehmen`}
              method="POST"
              style={{ display: "inline" }}
            >
              <input type="hidden" name="mitarbeiterId" value={s.proposedMa.id} />
              {s.proposedDate && (
                <input
                  type="hidden"
                  name="neuesDatum"
                  value={s.proposedDate.toISOString()}
                />
              )}
              <button type="submit" className="btn-primary btn-sm">
                Übernehmen
              </button>
            </form>
            <Link href={`/termine/${s.terminId}`} className="btn-secondary btn-sm">
              Details
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
            Kein passender Mitarbeiter gefunden — manuelle Bearbeitung nötig.
          </div>
          <Link href={`/termine/${s.terminId}`} className="btn-secondary btn-sm">
            Termin öffnen
          </Link>
        </div>
      )}
    </div>
  );
}

function addDaysISO(d: Date, days: number): string {
  const x = new Date(d.getTime() + days * 86400000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}
