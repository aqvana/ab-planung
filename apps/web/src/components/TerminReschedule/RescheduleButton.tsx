"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  RescheduleDrawer,
  type RescheduleTerminInfo,
  type ManualMaOption,
} from "./RescheduleDrawer";

/**
 * Standalone-Trigger für den Reschedule-Drawer (für Termin-Detail-Page und
 * andere Server-Components). Lädt die MA-Liste vom Server (statisch via Prop)
 * und öffnet den Drawer bei Klick.
 */
export function RescheduleButton({
  termin,
  mitarbeiterList,
  label = "Termin verschieben",
  variant = "primary",
}: {
  termin: RescheduleTerminInfo;
  mitarbeiterList: ManualMaOption[];
  label?: string;
  variant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const blocked =
    termin.status === "DURCHGEFUEHRT" ||
    termin.status === "STORNIERT" ||
    termin.status === "AUSFALL";

  return (
    <>
      <button
        type="button"
        className={variant === "primary" ? "btn-primary" : "btn-secondary"}
        onClick={() => setOpen(true)}
        disabled={blocked}
        title={
          blocked
            ? "Abgeschlossene Termine können nicht verschoben werden"
            : "Vorschläge laden und Termin neu planen"
        }
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 9h18M8 3v4M16 3v4M15 14l-3 3-2-2" />
        </svg>
        {label}
      </button>
      <RescheduleDrawer
        open={open}
        termin={termin}
        mitarbeiterList={mitarbeiterList}
        onClose={() => setOpen(false)}
        onDone={() => {
          setOpen(false);
          router.refresh();
        }}
      />
    </>
  );
}
