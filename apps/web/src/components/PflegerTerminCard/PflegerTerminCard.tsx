import Link from "next/link";

/**
 * Termin-Karte für die Pfleger-Tagesplan-Ansicht.
 *
 * Optimiert für Mobile: große Touch-Targets, Tap-to-call für Telefon,
 * Tap-to-open-Maps für Adressen. Wird in /me/heute und /me/termin/[id] genutzt.
 *
 * variant="full" — alle Aktionen sichtbar (Ausfall melden, Notiz)
 * variant="compact" — schmal für Übersichtslisten (z.B. Wochenplan)
 *
 * Rückwirkende Korrekturen: Vergangene Termine, die schon DURCHGEFUEHRT sind
 * (durch Pfleger bestätigt oder Cron-Auto), können bis 30 Tage zurück doch
 * als Ausfall markiert werden. Auch Notizen sind nachträglich speicherbar.
 */

const RUECKWIRKUNG_TAGE = 30;

export type PflegerTermin = {
  id: string;
  start: Date;
  ende: Date;
  dauerMinuten: number;
  wegzeitStart: number | null;
  status: string;
  pflegerNotiz: string | null;
  ausfallGrund: string | null;
  patient: {
    vorname: string;
    nachname: string;
    strasse: string;
    plz: string;
    ort: string;
    pflegegrad: number | null;
    besonderheiten: string | null;
    benötigteQualis: { qualifikation: { name: string } }[];
  };
  /** Telefonnummer bereits entschlüsselt (Server-Seite) */
  telefon: string | null;
  /** Andere MA am gleichen Termin (Co-Einsatz) */
  coMitarbeiter?: { vorname: string; nachname: string }[];
};

export function PflegerTerminCard({
  termin,
  variant = "full",
}: {
  termin: PflegerTermin;
  variant?: "full" | "compact";
}) {
  const now = new Date();
  const isVergangen = termin.ende.getTime() < now.getTime();
  const isLaufend = termin.start.getTime() <= now.getTime() && !isVergangen;
  // „Vermutlich durchgeführt" = vergangen + noch EINGEPLANT (Cron hat noch
  // nicht zugeschlagen oder Pfleger hat keinen Ausfall gemeldet)
  const isVermutlichDurchgefuehrt =
    isVergangen && termin.status === "EINGEPLANT";

  // Rückwirkende Aktion möglich? — bei EINGEPLANT/DURCHGEFUEHRT bis 30 Tage zurück.
  // Ausfall + Storniert sind Endzustände, da sind keine Pfleger-Aktionen mehr nötig.
  const tageZurueck = Math.floor(
    (now.getTime() - termin.start.getTime()) / (24 * 60 * 60 * 1000),
  );
  const innerhalbRueckwirkung = tageZurueck <= RUECKWIRKUNG_TAGE;
  const kannAktionAusfuehren =
    innerhalbRueckwirkung &&
    (termin.status === "EINGEPLANT" || termin.status === "DURCHGEFUEHRT");

  const startLabel = termin.start.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const endeLabel = termin.ende.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${termin.patient.strasse}, ${termin.patient.plz} ${termin.patient.ort}`,
  )}`;
  const telHref = termin.telefon
    ? `tel:${termin.telefon.replace(/[^+\d]/g, "")}`
    : null;

  const statusPill = (() => {
    if (termin.status === "AUSFALL")
      return <span className="pill pill-danger">Ausfall gemeldet</span>;
    if (termin.status === "DURCHGEFUEHRT")
      return <span className="pill pill-success">Abgeschlossen</span>;
    if (isVermutlichDurchgefuehrt)
      return (
        <span className="pill pill-success" title="Wird nachts automatisch als durchgeführt markiert">
          Abgeschlossen
        </span>
      );
    if (isLaufend) return <span className="pill pill-info">Läuft jetzt</span>;
    return <span className="pill pill-success">Eingeplant</span>;
  })();

  // Optisches Dimmen für vergangene Termine
  const dimmed = isVergangen || termin.status === "AUSFALL";

  return (
    <div
      className="card"
      style={{
        padding: variant === "compact" ? "12px 14px" : "16px 18px",
        opacity: dimmed ? 0.7 : 1,
        borderLeft: isLaufend ? "3px solid var(--accent)" : undefined,
      }}
    >
      {/* Header: Zeit + Status */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: variant === "compact" ? 6 : 10,
        }}
      >
        <div>
          <div
            className="font-mono"
            style={{
              fontSize: variant === "compact" ? 20 : 26,
              fontWeight: 600,
              color: "var(--fg)",
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1.1,
            }}
          >
            {startLabel}
            <span
              style={{
                fontSize: variant === "compact" ? 14 : 18,
                color: "var(--fg-subtle)",
                fontWeight: 400,
                margin: "0 4px",
              }}
            >
              –
            </span>
            {endeLabel}
          </div>
          <div
            className="text-xs"
            style={{ color: "var(--fg-muted)", marginTop: 2 }}
          >
            {termin.dauerMinuten} Min
            {termin.wegzeitStart != null &&
              ` · Anfahrt ca. ${termin.wegzeitStart} Min`}
          </div>
        </div>
        {statusPill}
      </div>

      {/* Patient + Tap-Links */}
      <div style={{ marginBottom: variant === "compact" ? 6 : 12 }}>
        <div
          style={{
            fontSize: variant === "compact" ? 15 : 18,
            fontWeight: 600,
            color: "var(--fg)",
            lineHeight: 1.3,
          }}
        >
          {termin.patient.vorname} {termin.patient.nachname}
        </div>
        <a
          href={mapsHref}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 14,
            color: "var(--accent)",
            textDecoration: "none",
            marginTop: 4,
            minHeight: 36,
            paddingTop: 4,
            paddingBottom: 4,
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 21s-7-6.5-7-12a7 7 0 1 1 14 0c0 5.5-7 12-7 12Z" />
            <circle cx="12" cy="9" r="2.5" />
          </svg>
          {termin.patient.strasse}, {termin.patient.plz} {termin.patient.ort}
        </a>
        {telHref && (
          <div>
            <a
              href={telHref}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 15,
                color: "var(--accent)",
                textDecoration: "none",
                marginTop: 4,
                minHeight: 36,
                paddingTop: 4,
                paddingBottom: 4,
                fontWeight: 500,
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.37 1.9.72 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.35 1.85.59 2.81.72A2 2 0 0 1 22 16.92Z" />
              </svg>
              {termin.telefon}
            </a>
          </div>
        )}
      </div>

      {/* Qualis + Pflegegrad */}
      {variant === "full" &&
        (termin.patient.pflegegrad != null ||
          termin.patient.benötigteQualis.length > 0) && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 4,
              marginBottom: 12,
            }}
          >
            {termin.patient.pflegegrad != null && (
              <span className="pill pill-info">
                Pflegegrad {termin.patient.pflegegrad}
              </span>
            )}
            {termin.patient.benötigteQualis.map((q, i) => (
              <span key={i} className="pill pill-neutral">
                {q.qualifikation.name}
              </span>
            ))}
          </div>
        )}

      {/* Besonderheiten als Warn-Karte (full) */}
      {variant === "full" && termin.patient.besonderheiten && (
        <div
          style={{
            padding: "8px 12px",
            background: "color-mix(in srgb, var(--warn) 10%, var(--surface))",
            border: "1px solid color-mix(in srgb, var(--warn) 30%, transparent)",
            borderRadius: "var(--radius)",
            fontSize: 13,
            color: "var(--fg)",
            marginBottom: 12,
            lineHeight: 1.4,
          }}
        >
          <strong style={{ color: "var(--warn)" }}>Hinweis: </strong>
          {termin.patient.besonderheiten}
        </div>
      )}

      {/* Compact: Besonderheiten als Inline-Warnzeile (nicht voller Block) */}
      {variant === "compact" && termin.patient.besonderheiten && (
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 6,
            fontSize: 12,
            color: "var(--warn)",
            marginBottom: 4,
            lineHeight: 1.35,
          }}
          title={termin.patient.besonderheiten}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flexShrink: 0, marginTop: 1 }}
          >
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
            }}
          >
            {termin.patient.besonderheiten}
          </span>
        </div>
      )}

      {/* Co-Mitarbeiter */}
      {variant === "full" &&
        termin.coMitarbeiter &&
        termin.coMitarbeiter.length > 0 && (
          <div
            className="text-xs"
            style={{ color: "var(--fg-muted)", marginBottom: 10 }}
          >
            Doppel-Einsatz mit:{" "}
            {termin.coMitarbeiter
              .map((c) => `${c.vorname} ${c.nachname}`)
              .join(", ")}
          </div>
        )}

      {/* Ausfallgrund anzeigen wenn schon gemeldet */}
      {variant === "full" && termin.status === "AUSFALL" && termin.ausfallGrund && (
        <div
          style={{
            padding: "8px 12px",
            background: "var(--surface-2)",
            borderRadius: "var(--radius)",
            fontSize: 13,
            color: "var(--fg-muted)",
            marginBottom: 12,
          }}
        >
          <strong>Ausfall-Grund:</strong> {termin.ausfallGrund}
        </div>
      )}

      {/* Vorhandene Pfleger-Notiz */}
      {variant === "full" && termin.pflegerNotiz && (
        <div
          style={{
            padding: "8px 12px",
            background: "var(--surface-2)",
            borderRadius: "var(--radius)",
            fontSize: 13,
            color: "var(--fg-muted)",
            marginBottom: 12,
            lineHeight: 1.4,
          }}
        >
          <strong>Deine Notiz:</strong> {termin.pflegerNotiz}
        </div>
      )}

      {/* Aktionen — bei aktiven Terminen ODER rückwirkend innerhalb 30 Tagen */}
      {variant === "full" && kannAktionAusfuehren && (
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            marginTop: 8,
          }}
        >
          <Link
            href={`/me/termin/${termin.id}/ausfall`}
            className="btn-secondary"
            style={{
              flex: "1 1 140px",
              minHeight: 44,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 14,
            }}
          >
            {termin.status === "DURCHGEFUEHRT" || isVermutlichDurchgefuehrt
              ? "Doch Ausfall melden"
              : "Ausfall melden"}
          </Link>
          <Link
            href={`/me/termin/${termin.id}/notiz`}
            className="btn-secondary"
            style={{
              flex: "1 1 140px",
              minHeight: 44,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 14,
            }}
          >
            {termin.pflegerNotiz ? "Notiz bearbeiten" : "Notiz hinzufügen"}
          </Link>
        </div>
      )}

      {/* Hinweis wenn Termin älter als 30 Tage und kein nachträgliches Ändern mehr */}
      {variant === "full" &&
        isVergangen &&
        !innerhalbRueckwirkung &&
        termin.status !== "AUSFALL" && (
          <div
            className="text-xs"
            style={{
              color: "var(--fg-subtle)",
              marginTop: 8,
              fontStyle: "italic",
            }}
          >
            Nachträgliche Korrekturen sind nur bis 30 Tage nach dem Termin
            möglich.
          </div>
        )}

      {/* Compact-Variante: Klick auf Karte öffnet Detail */}
      {variant === "compact" && (
        <Link
          href={`/me/termin/${termin.id}`}
          className="text-xs"
          style={{ color: "var(--accent)", textDecoration: "none" }}
        >
          Details ansehen →
        </Link>
      )}
    </div>
  );
}
