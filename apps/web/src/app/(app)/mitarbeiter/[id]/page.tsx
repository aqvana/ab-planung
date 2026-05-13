import { notFound } from "next/navigation";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { loadKey, decrypt } from "@abp/core";
import { env } from "@/lib/env";
import Link from "next/link";
import { archiveMitarbeiter } from "@/lib/actions/archiv";
import { getRegistryClient } from "@abp/prisma-registry";
import { PflegerAccountCard } from "./PflegerAccountCard";
import { SetupLinkFlash } from "./SetupLinkFlash";
import { isMailEnabled } from "@/lib/mailer";
import { ExportRoutenplanCard } from "@/components/Export/ExportRoutenplanCard";

export const dynamic = "force-dynamic";

export default async function MitarbeiterDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string; "setup-link"?: string }>;
}) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);
  const m = await db.mitarbeiter.findUnique({
    where: { id },
    include: {
      anstellungsart: true,
      qualifikationen: { include: { qualifikation: true } },
      blockungen: { orderBy: { vonDatum: "desc" } },
    },
  });
  if (!m) notFound();

  const key = loadKey(env().ENCRYPTION_KEY);
  const tel = m.telefonEnc ? decrypt(Buffer.from(m.telefonEnc), key) : null;

  // Pfleger-Anmeldung: verknüpften GlobalUser-Status aus Registry laden
  let pflegerAccount: {
    status: "INVITED" | "ACTIVE" | "DISABLED" | "LOCKED";
    lastLoginAt: Date | null;
    totpEnabled: boolean;
  } | null = null;
  if (m.globalUserId) {
    const registry = getRegistryClient();
    const user = await registry.globalUser.findUnique({
      where: { id: m.globalUserId },
      select: { status: true, lastLoginAt: true, totpEnabled: true },
    });
    if (user) {
      pflegerAccount = {
        status: user.status,
        lastLoginAt: user.lastLoginAt,
        totpEnabled: user.totpEnabled,
      };
    }
  }

  const upcomingTermine = await db.termin.findMany({
    where: { mitarbeiterId: id, start: { gte: new Date() } },
    orderBy: { start: "asc" },
    take: 10,
    include: { patient: { select: { vorname: true, nachname: true, ort: true } } },
  });

  return (
    <PageScaffold
      title={`${m.vorname} ${m.nachname}`}
      description={`${m.personalnummer} · ${m.anstellungsart.code} (${m.anstellungsart.stunden}h)`}
      actions={
        ctx.role === "OWNER" ? (
          <>
            <MaStatusToggle id={id} status={m.status} />
            <form action={archiveMitarbeiter} style={{ display: "inline" }}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="back" value={`/mitarbeiter/${id}`} />
              <button
                type="submit"
                className="btn-secondary btn-sm"
                title="Mitarbeiter ins Archiv verschieben"
                disabled={m.status === "AKTIV"}
              >
                Archivieren
              </button>
            </form>
            <Link href={`/mitarbeiter/${id}/bearbeiten`} className="btn-primary btn-sm">
              Bearbeiten
            </Link>
          </>
        ) : null
      }
    >
      {sp.msg && <MaFlash msg={sp.msg} />}
      {sp["setup-link"] && <SetupLinkFlash url={sp["setup-link"]} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2">
          <h2 className="card-header mb-3">Stammdaten</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Row label="Name" value={`${m.nachname}, ${m.vorname}`} />
            <Row label="Personal-Nr." value={m.personalnummer} />
            <Row label="E-Mail" value={m.email} />
            <Row label="Telefon" value={tel ?? "—"} />
            <Row label="Adresse" value={`${m.strasse}, ${m.plz} ${m.ort}`} />
            <Row label="Fahrzeug" value={m.fahrzeug === "PKW" ? "PKW" : "ÖPNV"} />
            <Row label="Anstellungsart" value={`${m.anstellungsart.code} · ${m.anstellungsart.stunden}h`} />
            <Row label="Status" value={m.status} />
          </dl>
        </div>

        <div className="card">
          <h3 className="card-header text-base mb-2">Qualifikationen</h3>
          {m.qualifikationen.length === 0 && (
            <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>
              Keine Qualifikationen hinterlegt.
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            {m.qualifikationen.map((q) => (
              <span key={q.qualifikationId} className="pill pill-info">
                {q.qualifikation.name}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Pfleger-Anmeldung: GlobalUser-Account + Einlade-Status */}
      {ctx.role === "OWNER" && (
        <PflegerAccountCard
          mitarbeiterId={id}
          email={m.email}
          account={pflegerAccount}
          hasGlobalUserId={!!m.globalUserId}
          mailEnabled={isMailEnabled()}
        />
      )}

      <BlockungenCard maId={id} blockungen={m.blockungen} canEdit={ctx.role === "OWNER"} />

      <ExportRoutenplanCard
        mitarbeiterId={id}
        mitarbeiterName={`${m.vorname} ${m.nachname}`}
      />

      <div className="card mt-4">
        <h2 className="card-header mb-2">Anstehende Termine</h2>
        {upcomingTermine.length === 0 ? (
          <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>
            Keine anstehenden Termine.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Wann</th>
                <th>Patient</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {upcomingTermine.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link href={`/termine/${t.id}`} style={{ color: "var(--fg)" }}>
                      {t.start.toLocaleString("de-DE", {
                        weekday: "short",
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Link>
                  </td>
                  <td>
                    {t.patient.nachname}, {t.patient.vorname}
                    <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {t.patient.ort}
                    </div>
                  </td>
                  <td>
                    <span className="pill">{t.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </PageScaffold>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt
        className="text-xs uppercase tracking-wide"
        style={{ color: "var(--fg-subtle)" }}
      >
        {label}
      </dt>
      <dd className="text-sm mt-0.5" style={{ color: "var(--fg)" }}>
        {value}
      </dd>
    </div>
  );
}

function MaFlash({ msg }: { msg: string }) {
  const map: Record<string, { tone: "success" | "info" | "warn" | "danger"; text: string }> = {
    angelegt: { tone: "success", text: "✓ Mitarbeiter angelegt." },
    aktualisiert: { tone: "success", text: "✓ Stammdaten gespeichert." },
    "status-aktiv": { tone: "success", text: "Status auf AKTIV gesetzt." },
    "status-inaktiv": { tone: "warn", text: "Status auf INAKTIV — zukünftige Termine müssen neu zugewiesen werden." },
    "blockung-angelegt": { tone: "success", text: "✓ Blockung gespeichert. Termine in dem Zeitraum stehen jetzt in der Klärungs-Queue." },
    "blockung-entfernt": { tone: "info", text: "Blockung entfernt." },
  };
  if (msg.includes("URL=")) return null;
  const entry = map[msg];
  if (!entry) {
    return (
      <div className="warn-card mb-4 text-sm">{decodeURIComponent(msg)}</div>
    );
  }
  const cls =
    entry.tone === "success"
      ? "success-card"
      : entry.tone === "warn"
        ? "warn-card"
        : entry.tone === "danger"
          ? "danger-card"
          : "info-card";
  return <div className={`${cls} mb-4 text-sm`}>{entry.text}</div>;
}

function MaStatusToggle({ id, status }: { id: string; status: "AKTIV" | "INAKTIV" }) {
  const action = async (formData: FormData) => {
    "use server";
    const { changeMitarbeiterStatus } = await import("@/lib/actions/mitarbeiter");
    await changeMitarbeiterStatus(id, formData);
  };
  const target = status === "AKTIV" ? "INAKTIV" : "AKTIV";
  return (
    <form action={action} style={{ display: "inline" }}>
      <input type="hidden" name="status" value={target} />
      <button
        type="submit"
        className={target === "AKTIV" ? "btn-secondary btn-sm" : "btn-danger btn-sm"}
      >
        {target === "AKTIV" ? "↻ Reaktivieren" : "✕ Deaktivieren"}
      </button>
    </form>
  );
}

const BLOCKUNG_GRUENDE = [
  { value: "URLAUB", label: "Urlaub", emoji: "🏖" },
  { value: "KRANKHEIT", label: "Krankheit", emoji: "🤒" },
  { value: "FORTBILDUNG", label: "Fortbildung", emoji: "📚" },
  { value: "ANDERES", label: "Anderes", emoji: "✦" },
];

function BlockungenCard({
  maId,
  blockungen,
  canEdit,
}: {
  maId: string;
  blockungen: {
    id: string;
    vonDatum: Date;
    bisDatum: Date;
    grund: string;
    notiz: string | null;
  }[];
  canEdit: boolean;
}) {
  const createAction = async (formData: FormData) => {
    "use server";
    const { createBlockung } = await import("@/lib/actions/mitarbeiter");
    await createBlockung(maId, formData);
  };

  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="card mt-4">
      <h2 className="card-header mb-2">Urlaub / Krankheit / Blockungen</h2>

      {blockungen.length === 0 ? (
        <div
          className="text-sm mb-3"
          style={{ color: "var(--fg-subtle)" }}
        >
          Keine Blockungen hinterlegt.
        </div>
      ) : (
        <table className="data-table mb-4">
          <thead>
            <tr>
              <th>Zeitraum</th>
              <th>Grund</th>
              <th>Notiz</th>
              {canEdit && <th></th>}
            </tr>
          </thead>
          <tbody>
            {blockungen.map((b) => (
              <BlockungRow key={b.id} maId={maId} b={b} canEdit={canEdit} />
            ))}
          </tbody>
        </table>
      )}

      {canEdit && (
        <details>
          <summary
            className="btn-primary btn-sm cursor-pointer inline-block"
            style={{ listStyle: "none" }}
          >
            + Neue Blockung
          </summary>
          <form
            action={createAction}
            className="mt-3 p-3 rounded-md"
            style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
          >
            <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_1fr_2fr] gap-2 items-end">
              <div>
                <label className="label" htmlFor="von">Von</label>
                <input
                  id="von"
                  name="vonDatum"
                  type="date"
                  className="input"
                  defaultValue={today}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="bis">Bis</label>
                <input
                  id="bis"
                  name="bisDatum"
                  type="date"
                  className="input"
                  defaultValue={today}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="grund">Grund</label>
                <select id="grund" name="grund" className="select" required>
                  {BLOCKUNG_GRUENDE.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.emoji} {g.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="notiz">Notiz</label>
                <input
                  id="notiz"
                  name="notiz"
                  className="input"
                  placeholder="optional"
                />
              </div>
            </div>
            <div className="mt-2 flex justify-end">
              <button type="submit" className="btn-primary btn-sm">
                Anlegen
              </button>
            </div>
            <p className="text-xs mt-2" style={{ color: "var(--fg-subtle)" }}>
              Bestehende Termine in dem Zeitraum landen in der Klärungs-Queue.
            </p>
          </form>
        </details>
      )}
    </div>
  );
}

function BlockungRow({
  maId,
  b,
  canEdit,
}: {
  maId: string;
  b: { id: string; vonDatum: Date; bisDatum: Date; grund: string; notiz: string | null };
  canEdit: boolean;
}) {
  const deleteAction = async () => {
    "use server";
    const { deleteBlockung } = await import("@/lib/actions/mitarbeiter");
    await deleteBlockung(maId, b.id);
  };
  const grund = BLOCKUNG_GRUENDE.find((g) => g.value === b.grund);
  return (
    <tr>
      <td className="tabular-nums">
        {b.vonDatum.toLocaleDateString("de-DE")} – {b.bisDatum.toLocaleDateString("de-DE")}
      </td>
      <td>
        {grund?.emoji} {grund?.label ?? b.grund}
      </td>
      <td>{b.notiz ?? "—"}</td>
      {canEdit && (
        <td style={{ textAlign: "right" }}>
          <form action={deleteAction} style={{ display: "inline" }}>
            <button
              type="submit"
              className="btn-ghost btn-sm"
              style={{ color: "var(--danger)" }}
            >
              Entfernen
            </button>
          </form>
        </td>
      )}
    </tr>
  );
}
