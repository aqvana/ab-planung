import type { ReactNode } from "react";

export type PatientFormData = {
  vorname?: string;
  nachname?: string;
  geburtsdatum?: string;
  strasse?: string;
  plz?: string;
  ort?: string;
  telefon?: string;
  email?: string;
  kundennummer?: string;
  versicherung?: string;
  versichertennummer?: string;
  pflegegrad?: number | null;
  besonderheiten?: string;
  notfallkontakt?: string;
  qualifikationIds?: string[];
};

export function PatientForm({
  action,
  defaults,
  qualis,
  submitLabel,
  cancelHref,
}: {
  action: (formData: FormData) => Promise<void>;
  defaults?: PatientFormData;
  qualis: { id: string; name: string; rang: number }[];
  submitLabel: string;
  cancelHref: string;
}) {
  const d = defaults ?? {};
  const selectedQualis = new Set(d.qualifikationIds ?? []);

  return (
    <form action={action} className="space-y-5">
      {/* Stammdaten */}
      <FormSection title="Stammdaten">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="Vorname *" required>
            <input
              name="vorname"
              className="input"
              defaultValue={d.vorname ?? ""}
              required
              autoComplete="off"
            />
          </Field>
          <Field label="Nachname *" required>
            <input
              name="nachname"
              className="input"
              defaultValue={d.nachname ?? ""}
              required
              autoComplete="off"
            />
          </Field>
          <Field label="Geburtsdatum">
            <input
              name="geburtsdatum"
              type="date"
              className="input"
              defaultValue={d.geburtsdatum ?? ""}
            />
          </Field>
          <Field label="Kundennummer">
            <input
              name="kundennummer"
              className="input"
              defaultValue={d.kundennummer ?? ""}
              placeholder="z. B. BER-P-1234"
              autoComplete="off"
            />
          </Field>
        </div>
      </FormSection>

      {/* Adresse */}
      <FormSection title="Adresse">
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_2fr] gap-3">
          <Field label="Straße + Hausnummer *" required>
            <input
              name="strasse"
              className="input"
              defaultValue={d.strasse ?? ""}
              placeholder="z. B. Friedrichstraße 100"
              required
            />
          </Field>
          <Field label="PLZ *" required>
            <input
              name="plz"
              className="input"
              defaultValue={d.plz ?? ""}
              pattern="\d{5}"
              required
              placeholder="10117"
            />
          </Field>
          <Field label="Ort *" required>
            <input
              name="ort"
              className="input"
              defaultValue={d.ort ?? ""}
              placeholder="Berlin"
              required
            />
          </Field>
        </div>
        <p className="text-xs mt-2" style={{ color: "var(--fg-subtle)" }}>
          Geo-Koordinaten werden beim Speichern automatisch über OpenStreetMap ermittelt. Bei Engpässen läuft das im Hintergrund nach.
        </p>
      </FormSection>

      {/* Kontakt */}
      <FormSection title="Kontakt">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="Telefon">
            <input
              name="telefon"
              type="tel"
              className="input"
              defaultValue={d.telefon ?? ""}
              placeholder="+49 30 …"
            />
          </Field>
          <Field label="E-Mail">
            <input
              name="email"
              type="email"
              className="input"
              defaultValue={d.email ?? ""}
            />
          </Field>
          <Field label="Notfallkontakt" hint="Name + Telefonnummer">
            <input
              name="notfallkontakt"
              className="input"
              defaultValue={d.notfallkontakt ?? ""}
              placeholder="Tochter Frau Müller, +49 30 …"
            />
          </Field>
        </div>
      </FormSection>

      {/* Pflegerische Daten */}
      <FormSection title="Pflegerische Daten">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Field label="Pflegegrad">
            <select
              name="pflegegrad"
              className="select"
              defaultValue={d.pflegegrad?.toString() ?? ""}
            >
              <option value="">—</option>
              <option value="1">PG 1</option>
              <option value="2">PG 2</option>
              <option value="3">PG 3</option>
              <option value="4">PG 4</option>
              <option value="5">PG 5</option>
            </select>
          </Field>
          <Field label="Versicherung">
            <input
              name="versicherung"
              className="input"
              defaultValue={d.versicherung ?? ""}
              placeholder="z. B. AOK, Barmer …"
            />
          </Field>
          <Field label="Versicherten-Nr." hint="Wird verschlüsselt gespeichert">
            <input
              name="versichertennummer"
              className="input"
              defaultValue={d.versichertennummer ?? ""}
            />
          </Field>
        </div>

        <div className="mt-3">
          <div className="label">Benötigte Qualifikationen</div>
          <div className="flex flex-wrap gap-1.5">
            {qualis.map((q) => {
              const checked = selectedQualis.has(q.id);
              return (
                <label
                  key={q.id}
                  className="pill cursor-pointer"
                  style={{
                    background: checked ? "var(--accent-soft)" : "var(--surface-2)",
                    color: checked ? "var(--accent-soft-fg)" : "var(--fg-muted)",
                    border: `1px solid ${checked ? "var(--accent)" : "var(--border)"}`,
                    padding: "5px 10px",
                  }}
                >
                  <input
                    type="checkbox"
                    name="qualifikationIds"
                    value={q.id}
                    defaultChecked={checked}
                    style={{
                      marginRight: 5,
                      accentColor: "var(--accent)",
                    }}
                  />
                  {q.name}
                  <span style={{ marginLeft: 4, opacity: 0.6, fontSize: 10 }}>
                    R{q.rang}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="mt-3">
          <Field label="Besonderheiten" hint="Sichtbar für Pfleger im Tagesplan">
            <textarea
              name="besonderheiten"
              className="textarea"
              defaultValue={d.besonderheiten ?? ""}
              rows={3}
              placeholder="z. B. schwerhörig, Schlüssel beim Nachbarn …"
            />
          </Field>
        </div>
      </FormSection>

      {/* Submit */}
      <div
        className="flex items-center justify-end gap-2 pt-3 border-t sticky bottom-0 pb-3"
        style={{
          borderColor: "var(--border)",
          background: "var(--bg)",
          marginTop: 16,
        }}
      >
        <a href={cancelHref} className="btn-secondary">
          Abbrechen
        </a>
        <button type="submit" className="btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

function FormSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="card">
      <h3 className="card-header text-base mb-3">{title}</h3>
      {children}
    </div>
  );
}

function Field({
  label,
  hint,
  required: _required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && (
        <div className="text-[11px] mt-1" style={{ color: "var(--fg-subtle)" }}>
          {hint}
        </div>
      )}
    </div>
  );
}
