"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import type { PatientListItem, PreselectedPatient, MitarbeiterRef } from "./page";
import { PatientPicker } from "./PatientPicker";
import { PatternPanel } from "./PatternPanel";
import { PreviewPane } from "./PreviewPane";
import { detectPattern, defaultBeginn, defaultEnde } from "@/lib/termine/detect-pattern";

type Feiertag = { date: string; name: string };

export type ZuweisungsModus = "SMART" | "FIXED_MA" | "OFFEN";

export type WizardState = {
  wochentage: number[];
  uhrzeit: string;
  dauerMinuten: number;
  intervallWochen: 1 | 2 | 4;
  beginnIso: string; // YYYY-MM-DD
  endeIso: string;
  ausnahmen: Set<string>;
  feiertageSkippen: boolean;
  /** „SMART" = automatischer Vorschlag · „FIXED_MA" = 1 gewählter MA für alle · „OFFEN" = nichts zuweisen */
  zuweisungsModus: ZuweisungsModus;
  /** nur bei zuweisungsModus = FIXED_MA */
  fixedMitarbeiterId: string | null;
};

export function Wizard({
  tenantSlug,
  patienten,
  preselected,
  feiertage,
  mitarbeiterList,
}: {
  tenantSlug: string;
  patienten: PatientListItem[];
  preselected: PreselectedPatient | null;
  feiertage: Feiertag[];
  mitarbeiterList: MitarbeiterRef[];
}) {
  const router = useRouter();
  const [loadingPatient, setLoadingPatient] = useState(false);

  function selectPatient(p: PatientListItem) {
    setLoadingPatient(true);
    router.push(`/termine/erstellen?patient=${p.id}`);
  }
  function resetPatient() {
    router.push("/termine/erstellen");
  }

  useEffect(() => {
    if (preselected) setLoadingPatient(false);
  }, [preselected]);

  if (!preselected) {
    return (
      <PatientPicker
        patienten={patienten}
        onSelect={selectPatient}
        loading={loadingPatient}
      />
    );
  }

  return (
    <Step2
      tenantSlug={tenantSlug}
      patient={preselected}
      feiertage={feiertage}
      mitarbeiterList={mitarbeiterList}
      onBack={resetPatient}
    />
  );
}

function Step2({
  tenantSlug,
  patient,
  feiertage,
  mitarbeiterList,
  onBack,
}: {
  tenantSlug: string;
  patient: PreselectedPatient;
  feiertage: Feiertag[];
  mitarbeiterList: MitarbeiterRef[];
  onBack: () => void;
}) {
  // Initial-State: aus erkanntem Pattern + Patient-Zeitraum
  const initial: WizardState = useMemo(() => {
    const detected = detectPattern(
      patient.vergangeneTermine.map((t) => ({
        start: new Date(t.start),
        dauerMinuten: t.dauerMinuten,
      })),
    );
    const beginnD = patient.zeitraumBeginn
      ? new Date(patient.zeitraumBeginn)
      : defaultBeginn();
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    let effBeginn = beginnD > now ? beginnD : now;
    // Wenn der Patient schon Termine in der Zukunft hat, default-Beginn auf
    // den Tag NACH dem letzten bestehenden Termin springen — sonst kollidiert
    // jeder generierte Termin mit den bereits angelegten.
    if (patient.bestehendeTermine.length > 0) {
      const lastExisting = patient.bestehendeTermine
        .map((t) => new Date(t.start))
        .sort((a, b) => b.getTime() - a.getTime())[0]!;
      const dayAfterLast = new Date(lastExisting);
      dayAfterLast.setDate(dayAfterLast.getDate() + 1);
      dayAfterLast.setHours(0, 0, 0, 0);
      if (dayAfterLast > effBeginn) effBeginn = dayAfterLast;
    }
    let endeD = patient.zeitraumEnde
      ? new Date(patient.zeitraumEnde)
      : defaultEnde(effBeginn);
    // Wenn das Ende des Patient-Zeitraums vor dem effektiven Beginn liegt:
    // sicher auf "+12 Wochen" wechseln. Sonst wäre die Vorschau leer.
    if (endeD <= effBeginn) endeD = defaultEnde(effBeginn);

    // Default-Modus: SMART wenn Pattern erkannt UND aktive MA vorhanden, sonst OFFEN
    const defaultModus: ZuweisungsModus =
      detected.confidence >= 2 && mitarbeiterList.length > 0 ? "SMART" : "OFFEN";

    return {
      wochentage: detected.wochentage,
      uhrzeit: detected.uhrzeit,
      dauerMinuten: detected.dauerMinuten,
      intervallWochen: detected.intervallWochen,
      beginnIso: toIso(effBeginn),
      endeIso: toIso(endeD),
      ausnahmen: new Set<string>(),
      feiertageSkippen: true,
      zuweisungsModus: defaultModus,
      fixedMitarbeiterId: null,
    };
  }, [patient, mitarbeiterList.length]);

  const [state, setState] = useState<WizardState>(initial);

  // Wenn Patient sich ändert (theoretisch), reset
  useEffect(() => {
    setState(initial);
  }, [initial]);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 400px) 1fr",
        gap: 20,
        alignItems: "start",
      }}
    >
      <PatternPanel
        patient={patient}
        state={state}
        onChange={setState}
        onBack={onBack}
      />
      <PreviewPane
        tenantSlug={tenantSlug}
        patient={patient}
        state={state}
        onChange={setState}
        onToggleAusnahme={(iso) =>
          setState((s) => {
            const next = new Set(s.ausnahmen);
            if (next.has(iso)) next.delete(iso);
            else next.add(iso);
            return { ...s, ausnahmen: next };
          })
        }
        feiertage={feiertage}
        mitarbeiterList={mitarbeiterList}
      />
    </div>
  );
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function pad(n: number): string {
  return n.toString().padStart(2, "0");
}
