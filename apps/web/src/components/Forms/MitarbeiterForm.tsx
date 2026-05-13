import type { ReactNode } from "react";

export type MitarbeiterFormData = {
  vorname?: string;
  nachname?: string;
  personalnummer?: string;
  email?: string;
  telefon?: string;
  strasse?: string;
  plz?: string;
  ort?: string;
  fahrzeug?: "PKW" | "OEPNV";
  anstellungsartId?: string;
  startdatumAZ?: string;
  qualifikationIds?: string[];
};

export function MitarbeiterForm({
  action,
  defaults,
  hidden,
  qualis,
  anstellungsarten,
  submitLabel,
  cancelHref,
}: {
  action: (formData: FormData) => Promise<void>;
  defaults?: MitarbeiterFormData;
  /** zusätzliche versteckte Felder, z.B. globalUserId aus Team-Flow */
  hidden?: Record<string, string>;
  qualis: { id: string; name: string; rang: number }[];
  anstellungsarten: { id: string; code: string; label: string; stunden: number }[];
  submitLabel: string;
  cancelHref: string;
}) {
  const d = defaults ?? {};
  const selectedQualis = new Set(d.qualifikationIds ?? []);
  const hiddenEntries = Object.entries(hidden ?? {}).filter(
    ([, v]) => v.length > 0,
  );

  return (
    <form action={action} className="space-y-5">
      {hiddenEntries.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <FormSection title="Stammdaten">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="Vorname *">
            <input name="vorname" className="input" defaultValue={d.vorname ?? ""} required autoComplete="off" />
          </Field>
          <Field label="Nachname *">
            <input name="nachname" className="input" defaultValue={d.nachname ?? ""} required autoComplete="off" />
          </Field>
          <Field label="Personal-Nr. *">
            <input
              name="personalnummer"
              className="input"
              defaultValue={d.personalnummer ?? ""}
              required
              placeholder="z. B. BER-1234"
              autoComplete="off"
            />
          </Field>
          <Field label="Startdatum AZ" hint="Arbeitsvertragsbeginn">
            <input
              name="startdatumAZ"
              type="date"
              className="input"
              defaultValue={d.startdatumAZ ?? ""}
            />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Kontakt">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="E-Mail *" hint="Wird auch für den Pfleger-Login verwendet">
            <input
              name="email"
              type="email"
              className="input"
              defaultValue={d.email ?? ""}
              required
              autoComplete="off"
            />
          </Field>
          <Field label="Telefon">
            <input
              name="telefon"
              type="tel"
              className="input"
              defaultValue={d.telefon ?? ""}
              placeholder="+49 30 …"
            />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Wohnadresse (Startpunkt der Tour)">
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_2fr] gap-3">
          <Field label="Straße + Hausnummer *">
            <input
              name="strasse"
              className="input"
              defaultValue={d.strasse ?? ""}
              required
            />
          </Field>
          <Field label="PLZ *">
            <input
              name="plz"
              className="input"
              defaultValue={d.plz ?? ""}
              pattern="\d{5}"
              required
            />
          </Field>
          <Field label="Ort *">
            <input
              name="ort"
              className="input"
              defaultValue={d.ort ?? ""}
              required
            />
          </Field>
        </div>
        <p className="text-xs mt-2" style={{ color: "var(--fg-subtle)" }}>
          Geo-Koordinaten werden beim Speichern automatisch ermittelt.
        </p>
      </FormSection>

      <FormSection title="Beschäftigung">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Field label="Anstellungsart *">
            <select
              name="anstellungsartId"
              className="select"
              defaultValue={d.anstellungsartId ?? ""}
              required
            >
              <option value="">— wählen —</option>
              {anstellungsarten.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} · {a.stunden}h · {a.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Fahrzeug *">
            <select
              name="fahrzeug"
              className="select"
              defaultValue={d.fahrzeug ?? "PKW"}
              required
            >
              <option value="PKW">PKW</option>
              <option value="OEPNV">ÖPNV</option>
            </select>
          </Field>
        </div>

        <div className="mt-3">
          <div className="label">Qualifikationen</div>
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
                    style={{ marginRight: 5, accentColor: "var(--accent)" }}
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
      </FormSection>

      <div
        className="flex items-center justify-end gap-2 pt-3 border-t sticky bottom-0 pb-3"
        style={{ borderColor: "var(--border)", background: "var(--bg)", marginTop: 16 }}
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

function FormSection({ title, children }: { title: string; children: ReactNode }) {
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
  children,
}: {
  label: string;
  hint?: string;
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
