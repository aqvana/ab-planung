"use client";

import { useMemo, useState } from "react";
import type { PatientListItem } from "./page";

export function PatientPicker({
  patienten,
  onSelect,
  loading,
}: {
  patienten: PatientListItem[];
  onSelect: (p: PatientListItem) => void;
  loading: boolean;
}) {
  const [q, setQ] = useState("");
  const [hovered, setHovered] = useState<PatientListItem | null>(null);
  const [picked, setPicked] = useState<PatientListItem | null>(null);

  const filtered = useMemo(() => {
    const lq = q.toLowerCase().trim();
    if (!lq) return patienten;
    return patienten.filter((p) =>
      `${p.vorname} ${p.nachname} ${p.ort} ${p.plz}`.toLowerCase().includes(lq),
    );
  }, [q, patienten]);

  const focused = picked ?? hovered ?? filtered[0] ?? null;

  return (
    <div className="card-elevated" style={{ padding: 0, overflow: "hidden" }}>
      <div
        style={{
          padding: "18px 22px",
          borderBottom: "1px solid var(--border)",
          background: "var(--surface-2)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div
            className="section-label"
            style={{ marginBottom: 6 }}
          >
            Schritt 1 von 2
          </div>
          <h2
            className="font-display"
            style={{ fontSize: 22, fontWeight: 600, margin: 0, color: "var(--fg)" }}
          >
            Für wen erzeugen wir Termine?
          </h2>
        </div>
        <div style={{ position: "relative", flex: "1 1 320px", maxWidth: 440 }}>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              position: "absolute",
              left: 12,
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--fg-subtle)",
            }}
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            className="input"
            placeholder="Name, PLZ oder Ort"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
            style={{ paddingLeft: 34 }}
          />
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 380px)",
          minHeight: 460,
        }}
      >
        {/* Liste */}
        <div
          style={{
            borderRight: "1px solid var(--border)",
            maxHeight: 540,
            overflowY: "auto",
          }}
        >
          {filtered.length === 0 && (
            <div
              style={{
                padding: 36,
                textAlign: "center",
                color: "var(--fg-subtle)",
              }}
            >
              Kein Patient gefunden.
            </div>
          )}
          {filtered.map((p) => {
            const active = focused?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onMouseEnter={() => setHovered(p)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => setPicked(p)}
                onDoubleClick={() => onSelect(p)}
                style={{
                  width: "100%",
                  background: active ? "var(--surface-2)" : "transparent",
                  border: "none",
                  borderLeft: `2px solid ${
                    picked?.id === p.id ? "var(--accent)" : "transparent"
                  }`,
                  textAlign: "left",
                  padding: "12px 18px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  fontFamily: "inherit",
                  color: "var(--fg)",
                  transition: "background .12s",
                }}
              >
                <div
                  className="avatar avatar-sm"
                  style={{ background: "var(--accent-gradient)" }}
                >
                  {(p.vorname[0] ?? "?").toUpperCase()}
                  {(p.nachname[0] ?? "?").toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 500,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {p.nachname}, {p.vorname}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--fg-muted)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {p.plz} {p.ort}
                    {p.letzterTermin && (
                      <>
                        {" · "}
                        <span style={{ color: "var(--fg-subtle)" }}>
                          letzter Termin {fmtRelative(p.letzterTermin)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <span
                  className="pill pill-neutral font-mono"
                  style={{ fontSize: 10 }}
                >
                  {p.terminCount}
                </span>
              </button>
            );
          })}
        </div>

        {/* Detail-Vorschau */}
        <div style={{ padding: 22 }}>
          {focused ? (
            <PatientDetail patient={focused} onConfirm={() => onSelect(focused)} loading={loading} />
          ) : (
            <div style={{ color: "var(--fg-subtle)", fontSize: 13 }}>
              Wähle links einen Patienten.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PatientDetail({
  patient,
  onConfirm,
  loading,
}: {
  patient: PatientListItem;
  onConfirm: () => void;
  loading: boolean;
}) {
  const istEndeAbgelaufen =
    patient.zeitraumEnde && new Date(patient.zeitraumEnde) < new Date();

  return (
    <div>
      <div
        className="avatar"
        style={{ width: 48, height: 48, fontSize: 17, marginBottom: 14 }}
      >
        {(patient.vorname[0] ?? "?").toUpperCase()}
        {(patient.nachname[0] ?? "?").toUpperCase()}
      </div>
      <div
        className="font-display"
        style={{
          fontSize: 18,
          fontWeight: 600,
          letterSpacing: "-0.02em",
          color: "var(--fg)",
        }}
      >
        {patient.vorname} {patient.nachname}
      </div>
      <div style={{ fontSize: 13, color: "var(--fg-muted)", marginTop: 2 }}>
        {patient.plz} {patient.ort}
      </div>

      <div
        style={{
          marginTop: 16,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 10,
        }}
      >
        <Stat label="Pflegegrad" value={patient.pflegegrad ?? "—"} />
        <Stat label="Termine" value={patient.terminCount} />
        <Stat
          label="Zeitraum ab"
          value={fmtDate(patient.zeitraumBeginn)}
        />
        <Stat
          label="bis"
          value={patient.zeitraumEnde ? fmtDate(patient.zeitraumEnde) : "offen"}
          tone={istEndeAbgelaufen ? "danger" : undefined}
        />
      </div>

      {istEndeAbgelaufen && (
        <div className="warn-card" style={{ marginTop: 14, fontSize: 12.5 }}>
          Zeitraum dieses Patienten ist abgelaufen. Im nächsten Schritt kannst du ihn verlängern.
        </div>
      )}

      <button
        type="button"
        className="btn-primary"
        onClick={onConfirm}
        disabled={loading}
        style={{ marginTop: 18, width: "100%" }}
      >
        {loading ? "Lade Termin-Historie …" : `Weiter mit ${patient.vorname} →`}
      </button>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone?: "danger";
}) {
  return (
    <div
      style={{
        background: "var(--surface-2)",
        padding: "10px 12px",
        borderRadius: "var(--radius-sm)",
        border: "1px solid var(--border)",
      }}
    >
      <div
        style={{
          fontSize: 10,
          letterSpacing: ".08em",
          textTransform: "uppercase",
          color: "var(--fg-subtle)",
          marginBottom: 4,
        }}
      >
        {label}
      </div>
      <div
        className="font-mono"
        style={{
          fontSize: 14,
          fontWeight: 500,
          color: tone === "danger" ? "var(--danger)" : "var(--fg)",
        }}
      >
        {value}
      </div>
    </div>
  );
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function fmtRelative(iso: string): string {
  const d = new Date(iso);
  const diff = (d.getTime() - Date.now()) / 86400000;
  const abs = Math.abs(Math.round(diff));
  if (abs < 1) return "heute";
  if (diff < 0) return `vor ${abs} ${abs === 1 ? "Tag" : "Tagen"}`;
  return `in ${abs} ${abs === 1 ? "Tag" : "Tagen"}`;
}
