"use client";

import { useState } from "react";
import {
  freigebenTermin,
  inWiedervorlageGeben,
  stornieren,
} from "@/lib/actions/freigabe";
import { archiveTermin } from "@/lib/actions/archiv";

/**
 * Status-Banner + Aktions-Buttons für einen Termin.
 *
 * Eine zentrale Komponente, die für jeden Status genau die richtigen Buttons
 * rendert — kein freies Dropdown mehr. Wiederverwendbar in QuickModal und
 * Termin-Detail-Page.
 */
export type TerminStatusActionsProps = {
  terminId: string;
  status: string;
  mitarbeiterId: string | null;
  /** Wohin redirecten nach Aktion (default: aktuelle Seite). */
  back?: string;
  /** Slot für "Mitarbeiter zuweisen" / "Mitarbeiter ändern" -Knopf (wird vom
   *  Parent gesteuert, z.B. öffnet einen MA-Picker). */
  onAssignMaClick?: () => void;
  /** Slot für "Verschieben" Knopf (z.B. öffnet RescheduleDrawer). */
  onRescheduleClick?: () => void;
  /** Compact-Modus für QuickModal (kleinere Pille, weniger Padding). */
  compact?: boolean;
};

type StatusMeta = {
  label: string;
  pillClass: string;
  description: string;
};

const STATUS_META: Record<string, StatusMeta> = {
  OFFEN: {
    label: "Offen",
    pillClass: "pill pill-warn",
    description: "Kein Mitarbeiter zugewiesen — wartet auf Planung",
  },
  ENTWURF: {
    label: "Entwurf",
    pillClass: "pill pill-violet",
    description: "Mitarbeiter gewählt, noch nicht freigegeben — nicht im Plan",
  },
  EINGEPLANT: {
    label: "Eingeplant",
    pillClass: "pill pill-success",
    description: "Im Plan — Mitarbeiter informiert",
  },
  WIEDERVORLAGE: {
    label: "Wiedervorlage",
    pillClass: "pill pill-warn",
    description: "Muss neu geplant werden",
  },
  DURCHGEFUEHRT: {
    label: "Durchgeführt",
    pillClass: "pill pill-success",
    description: "Termin abgeschlossen",
  },
  AUSFALL: {
    label: "Ausfall",
    pillClass: "pill pill-danger",
    description: "Pfleger hat abgesagt — Folge-Termin in Wiedervorlage",
  },
  STORNIERT: {
    label: "Storniert",
    pillClass: "pill pill-neutral",
    description: "Termin endgültig abgesagt",
  },
};

export function TerminStatusActions({
  terminId,
  status,
  mitarbeiterId,
  back,
  onAssignMaClick,
  onRescheduleClick,
  compact = false,
}: TerminStatusActionsProps) {
  const meta = STATUS_META[status] ?? {
    label: status,
    pillClass: "pill",
    description: "",
  };
  const isImmutable =
    status === "DURCHGEFUEHRT" ||
    status === "AUSFALL" ||
    status === "STORNIERT";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: compact ? 8 : 12,
        padding: compact ? "10px 12px" : "14px 16px",
        background: "var(--surface-2)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius)",
      }}
    >
      {/* Status-Banner */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <span
          key={status /* re-mount → kurze Pop-Animation bei Wechsel */}
          className={meta.pillClass}
          style={{
            fontSize: compact ? 11 : 12,
            padding: compact ? "3px 8px" : "4px 10px",
            animation: "abp-status-pop 0.28s ease-out",
          }}
        >
          <span className="pill-dot" />
          {meta.label}
        </span>
        <span
          style={{
            fontSize: compact ? 11 : 12,
            color: "var(--fg-muted)",
            flex: 1,
            minWidth: 0,
          }}
        >
          {meta.description}
        </span>
      </div>

      {/* Aktions-Buttons */}
      {!isImmutable && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <StatusButtons
            status={status}
            terminId={terminId}
            mitarbeiterId={mitarbeiterId}
            back={back}
            onAssignMaClick={onAssignMaClick}
            onRescheduleClick={onRescheduleClick}
          />
        </div>
      )}

      {/* End-States: nur „Archivieren" — Termin verschwindet aus allen
          Listen, bleibt aber für DSGVO + Audit erhalten. Restore über
          Settings → Archiv. */}
      {isImmutable && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <FormButton
            action={archiveTermin}
            hidden={{ id: terminId, ...(back ? { back } : {}) }}
            label="Archivieren"
            variant="secondary"
            confirm="Termin ins Archiv verschieben? Er verschwindet aus allen Listen, bleibt aber wiederherstellbar."
          />
        </div>
      )}

      <style>{`
        @keyframes abp-status-pop {
          0%   { transform: scale(0.85); opacity: 0; }
          60%  { transform: scale(1.05); opacity: 1; }
          100% { transform: scale(1);    opacity: 1; }
        }
      `}</style>
    </div>
  );
}

function StatusButtons({
  status,
  terminId,
  mitarbeiterId,
  back,
  onAssignMaClick,
  onRescheduleClick,
}: {
  status: string;
  terminId: string;
  mitarbeiterId: string | null;
  back?: string;
  onAssignMaClick?: () => void;
  onRescheduleClick?: () => void;
}) {
  const hidden = { id: terminId, ...(back ? { back } : {}) };

  if (status === "OFFEN") {
    return (
      <>
        {onAssignMaClick && (
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={onAssignMaClick}
          >
            Mitarbeiter zuweisen
          </button>
        )}
        <FormButton
          action={inWiedervorlageGeben}
          hidden={hidden}
          label="In Wiedervorlage"
          variant="secondary"
        />
        <FormButton
          action={stornieren}
          hidden={hidden}
          label="Stornieren"
          variant="secondary"
          confirm="Termin wirklich stornieren?"
        />
      </>
    );
  }

  if (status === "ENTWURF") {
    return (
      <>
        <FormButton
          action={freigebenTermin}
          hidden={hidden}
          label="Freigeben →"
          variant="primary"
          disabled={!mitarbeiterId}
          disabledTooltip="Bitte zuerst einen Mitarbeiter zuweisen"
        />
        {onAssignMaClick && (
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={onAssignMaClick}
          >
            Mitarbeiter ändern
          </button>
        )}
        <FormButton
          action={inWiedervorlageGeben}
          hidden={hidden}
          label="In Wiedervorlage"
          variant="secondary"
        />
        <FormButton
          action={stornieren}
          hidden={hidden}
          label="Stornieren"
          variant="secondary"
          confirm="Termin wirklich stornieren?"
        />
      </>
    );
  }

  if (status === "EINGEPLANT") {
    return (
      <>
        {onRescheduleClick && (
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={onRescheduleClick}
          >
            Verschieben
          </button>
        )}
        <FormButton
          action={inWiedervorlageGeben}
          hidden={hidden}
          label="Zurück in Wiedervorlage"
          variant="secondary"
          confirm="Termin aus dem Plan nehmen? Mitarbeiter wird informiert."
        />
        <FormButton
          action={stornieren}
          hidden={hidden}
          label="Stornieren"
          variant="secondary"
          confirm="Termin wirklich stornieren? Mitarbeiter wird informiert."
        />
      </>
    );
  }

  if (status === "WIEDERVORLAGE") {
    return (
      <>
        {onAssignMaClick && (
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={onAssignMaClick}
          >
            Mitarbeiter zuweisen
          </button>
        )}
        <FormButton
          action={stornieren}
          hidden={hidden}
          label="Stornieren"
          variant="secondary"
          confirm="Termin wirklich stornieren?"
        />
      </>
    );
  }

  return null;
}

function FormButton({
  action,
  hidden,
  label,
  variant,
  disabled,
  disabledTooltip,
  confirm,
}: {
  action: (formData: FormData) => Promise<void>;
  hidden: Record<string, string>;
  label: string;
  variant: "primary" | "secondary";
  disabled?: boolean;
  disabledTooltip?: string;
  confirm?: string;
}) {
  const [pending, setPending] = useState(false);
  const className =
    variant === "primary" ? "btn-primary btn-sm" : "btn-secondary btn-sm";

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) {
          e.preventDefault();
          return;
        }
        setPending(true);
      }}
      style={{ display: "inline" }}
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button
        type="submit"
        className={className}
        disabled={disabled || pending}
        title={disabled ? disabledTooltip : undefined}
      >
        {pending ? "…" : label}
      </button>
    </form>
  );
}
