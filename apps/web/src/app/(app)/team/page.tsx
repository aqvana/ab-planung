import { requireTenantContext } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import {
  inviteMember,
  removeTeamMembership,
  verknuepfeMitarbeiter,
} from "@/lib/actions/team";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{
    msg?: string;
    confirmNamesMatch?: string;
    vorname?: string;
    nachname?: string;
    email?: string;
    globalUserId?: string;
    candidates?: string;
  }>;
}) {
  const ctx = await requireTenantContext(["OWNER"]);
  const sp = await searchParams;

  const registry = getRegistryClient();
  const members = await registry.membership.findMany({
    where: { tenantId: ctx.tenantId },
    include: { globalUser: true },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
  });

  // Mitarbeiter-Verknüpfungen aus Standort-Datenbank nachladen
  const tenantDb = await getTenantDb(ctx.tenantSlug);
  const pflegerUserIds = members
    .filter((m) => m.role === "PFLEGER")
    .map((m) => m.globalUserId);
  const linkedMas =
    pflegerUserIds.length > 0
      ? await tenantDb.mitarbeiter.findMany({
          where: { globalUserId: { in: pflegerUserIds } },
          select: {
            id: true,
            vorname: true,
            nachname: true,
            personalnummer: true,
            globalUserId: true,
            status: true,
            archived: true,
          },
        })
      : [];
  const maByUserId = new Map(
    linkedMas.map((m) => [m.globalUserId as string, m]),
  );

  // Namens-Treffer-Dialog vorbereiten (kommt aus /team?confirmNamesMatch=1)
  const candidateIds = sp.candidates
    ? sp.candidates.split(",").filter(Boolean)
    : [];
  const showConfirm =
    sp.confirmNamesMatch === "1" &&
    !!sp.vorname &&
    !!sp.nachname &&
    !!sp.globalUserId &&
    candidateIds.length > 0;
  const candidates = showConfirm
    ? await tenantDb.mitarbeiter.findMany({
        where: { id: { in: candidateIds } },
        select: {
          id: true,
          vorname: true,
          nachname: true,
          personalnummer: true,
          email: true,
          status: true,
          archived: true,
          globalUserId: true,
        },
      })
    : [];

  return (
    <PageScaffold
      title="Team"
      description={`Benutzer mit Zugriff auf ${ctx.tenantSlug.charAt(0).toUpperCase() + ctx.tenantSlug.slice(1)}`}
    >
      {sp.msg && <TeamFlash msg={sp.msg} />}

      {showConfirm && (
        <div
          className="card mb-4"
          style={{
            borderColor: "var(--warn)",
            background:
              "color-mix(in srgb, var(--warn) 8%, var(--surface))",
          }}
        >
          <h3 className="card-header text-base mb-1">
            Mit bestehendem Mitarbeiter verknüpfen?
          </h3>
          <p className="card-sub mb-3">
            Es gibt bereits {candidates.length === 1 ? "einen Eintrag" : `${candidates.length} Einträge`}{" "}
            mit dem Namen <strong>{sp.vorname} {sp.nachname}</strong>. Bitte
            wähle, ob das Anmelde-Konto mit einem dieser Einträge verknüpft
            werden soll oder ob ein neuer Mitarbeiter angelegt werden muss.
          </p>

          <div className="space-y-2">
            {candidates.map((c) => (
              <div
                key={c.id}
                className="rounded-md"
                style={{
                  padding: "12px 14px",
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ flex: 1, minWidth: 240 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      color: "var(--fg)",
                      fontSize: 14,
                    }}
                  >
                    {c.nachname}, {c.vorname}
                    {c.archived && (
                      <span
                        className="pill pill-neutral"
                        style={{ marginLeft: 8, fontSize: 10 }}
                      >
                        archiviert
                      </span>
                    )}
                    {c.globalUserId && (
                      <span
                        className="pill pill-warn"
                        style={{ marginLeft: 8, fontSize: 10 }}
                      >
                        bereits verknüpft
                      </span>
                    )}
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--fg-muted)", marginTop: 2 }}
                  >
                    <span className="font-mono">{c.personalnummer}</span>{" "}
                    · {c.email} · Status {c.status === "AKTIV" ? "aktiv" : "inaktiv"}
                  </div>
                </div>
                <form
                  action={verknuepfeMitarbeiter}
                  style={{ display: "inline" }}
                >
                  <input
                    type="hidden"
                    name="mitarbeiterId"
                    value={c.id}
                  />
                  <input
                    type="hidden"
                    name="globalUserId"
                    value={sp.globalUserId!}
                  />
                  <button
                    type="submit"
                    className="btn-primary btn-sm"
                    disabled={
                      !!c.globalUserId &&
                      c.globalUserId !== sp.globalUserId
                    }
                    title={
                      c.globalUserId && c.globalUserId !== sp.globalUserId
                        ? "Schon mit einem anderen Konto verknüpft"
                        : undefined
                    }
                  >
                    Diesen verknüpfen
                  </button>
                </form>
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
              marginTop: 14,
              paddingTop: 14,
              borderTop: "1px solid var(--border)",
            }}
          >
            <Link
              href={`/mitarbeiter/neu?vorname=${encodeURIComponent(sp.vorname!)}&nachname=${encodeURIComponent(sp.nachname!)}&email=${encodeURIComponent(sp.email ?? "")}&globalUserId=${sp.globalUserId!}&from=team`}
              className="btn-secondary btn-sm"
            >
              Doch neuen Mitarbeiter anlegen
            </Link>
            <Link
              href="/team"
              className="btn-ghost btn-sm"
              style={{ color: "var(--fg-muted)" }}
            >
              Abbrechen
            </Link>
          </div>
        </div>
      )}

      {/* Mitglieder-Tabelle */}
      <div className="card p-0 overflow-hidden">
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ borderColor: "var(--border)" }}
        >
          <h2 className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
            {members.length} Mitglied{members.length === 1 ? "" : "er"}
          </h2>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>E-Mail</th>
              <th>Rolle</th>
              <th>Verknüpfung</th>
              <th>2FA</th>
              <th>Letzter Login</th>
              <th>Status</th>
              <th style={{ width: 120, textAlign: "right" }}></th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const ma =
                m.role === "PFLEGER" ? maByUserId.get(m.globalUserId) : null;
              return (
                <tr key={m.id}>
                  <td className="font-medium" style={{ color: "var(--fg)" }}>
                    {m.globalUser.displayName ??
                      m.globalUser.email.split("@")[0]}
                  </td>
                  <td className="text-xs">{m.globalUser.email}</td>
                  <td>
                    <span
                      className={
                        m.role === "OWNER"
                          ? "pill pill-info"
                          : m.role === "PLANER"
                            ? "pill pill-success"
                            : "pill pill-violet"
                      }
                    >
                      {m.role === "OWNER"
                        ? "Owner"
                        : m.role === "PLANER"
                          ? "Planer"
                          : "Pfleger"}
                    </span>
                  </td>
                  <td>
                    {m.role === "PFLEGER" ? (
                      ma ? (
                        <Link
                          href={`/mitarbeiter/${ma.id}`}
                          className="text-xs"
                          style={{ color: "var(--accent)" }}
                        >
                          ✓ {ma.nachname}, {ma.vorname}
                          <span
                            className="font-mono"
                            style={{ color: "var(--fg-subtle)", marginLeft: 4 }}
                          >
                            {ma.personalnummer}
                          </span>
                        </Link>
                      ) : (
                        <Link
                          href={`/mitarbeiter/neu?vorname=${encodeURIComponent(
                            m.globalUser.displayName?.split(" ")[0] ?? "",
                          )}&nachname=${encodeURIComponent(
                            m.globalUser.displayName?.split(" ").slice(1).join(" ") ?? "",
                          )}&email=${encodeURIComponent(m.globalUser.email)}&globalUserId=${m.globalUserId}&from=team`}
                          className="pill pill-warn"
                          style={{ textDecoration: "none" }}
                        >
                          ⚠ Stammdaten fehlen →
                        </Link>
                      )
                    ) : (
                      <span style={{ color: "var(--fg-subtle)" }}>—</span>
                    )}
                  </td>
                  <td>
                    {m.globalUser.totpEnabled ? (
                      <span className="pill pill-success">an</span>
                    ) : (
                      <span className="pill pill-neutral">aus</span>
                    )}
                  </td>
                  <td className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {m.globalUser.lastLoginAt
                      ? m.globalUser.lastLoginAt.toLocaleString("de-DE", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })
                      : "—"}
                  </td>
                  <td>
                    <span
                      className={
                        m.globalUser.status === "ACTIVE"
                          ? "pill pill-success"
                          : m.globalUser.status === "INVITED"
                            ? "pill pill-info"
                            : "pill pill-danger"
                      }
                    >
                      {m.globalUser.status === "ACTIVE"
                        ? "aktiv"
                        : m.globalUser.status === "INVITED"
                          ? "eingeladen"
                          : "deaktiviert"}
                    </span>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <form
                      action={removeTeamMembership}
                      style={{ display: "inline" }}
                    >
                      <input type="hidden" name="id" value={m.id} />
                      <button
                        type="submit"
                        className="btn-ghost btn-sm"
                        style={{ color: "var(--danger)" }}
                      >
                        Entfernen
                      </button>
                    </form>
                  </td>
                </tr>
              );
            })}
            {members.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="text-center"
                  style={{ color: "var(--fg-subtle)", padding: 32 }}
                >
                  Noch keine Team-Mitglieder.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Hinweis: Pflegekräfte werden über die Mitarbeiter-Verwaltung angelegt */}
      <div
        className="card mt-4"
        style={{
          background:
            "color-mix(in srgb, var(--accent) 6%, var(--surface))",
          borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
        }}
      >
        <h3 className="card-header text-base mb-1">
          Pflegekräfte anlegen
        </h3>
        <p
          className="card-sub mb-2"
          style={{ color: "var(--fg-muted)", marginBottom: 8 }}
        >
          Pflegekräfte werden direkt in der Mitarbeiter-Verwaltung angelegt. Mit
          dem Speichern der Stammdaten wird automatisch auch ein
          Anmelde-Konto erzeugt — die Einladung verschickst du anschließend aus
          der Mitarbeiter-Detail-Seite.
        </p>
        <Link href="/mitarbeiter/neu" className="btn-primary btn-sm">
          Neuen Mitarbeiter anlegen →
        </Link>
      </div>

      {/* Einlade-Form für Owner + Planer */}
      <div className="card mt-4">
        <h3 className="card-header text-base mb-1">Owner oder Planer einladen</h3>
        <p className="card-sub mb-3">
          Vorname, Nachname und E-Mail erfassen, Rolle wählen. Diese Rollen
          haben Zugriff auf Termin-Planung und (bei Owner) auf Einstellungen
          und Audit-Protokoll.
        </p>
        <form
          action={inviteMember}
          className="grid grid-cols-1 md:grid-cols-[1fr_1fr_2fr_180px_auto] gap-3 items-end"
        >
          <div>
            <label className="label" htmlFor="vorname">
              Vorname *
            </label>
            <input
              id="vorname"
              name="vorname"
              type="text"
              className="input"
              required
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label" htmlFor="nachname">
              Nachname *
            </label>
            <input
              id="nachname"
              name="nachname"
              type="text"
              className="input"
              required
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label" htmlFor="email">
              E-Mail *
            </label>
            <input
              id="email"
              name="email"
              type="email"
              className="input"
              placeholder="vorname.nachname@firma.de"
              required
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label" htmlFor="role">
              Rolle *
            </label>
            <select
              id="role"
              name="role"
              className="select"
              defaultValue="PLANER"
              required
            >
              <option value="OWNER">Owner</option>
              <option value="PLANER">Planer</option>
              <option value="PFLEGER">
                Pfleger (besser: Mitarbeiter-Verwaltung nutzen)
              </option>
            </select>
          </div>
          <button type="submit" className="btn-primary">
            Einladen
          </button>
        </form>

        <div
          className="mt-4 text-xs"
          style={{ color: "var(--fg-subtle)", lineHeight: 1.6 }}
        >
          <strong style={{ color: "var(--fg-muted)" }}>Rollen-Übersicht:</strong>
          <ul style={{ paddingLeft: 18, marginTop: 4 }}>
            <li>
              <strong>Owner</strong> — Vollzugriff inkl. Einstellungen, Team,
              Audit
            </li>
            <li>
              <strong>Planer</strong> — Termine + Stammdaten verwalten, keine
              Settings
            </li>
            <li>
              <strong>Pfleger</strong> — sieht nur eigene eingeplante Termine,
              kann Ausfälle melden. Braucht einen Mitarbeiter-Eintrag im
              Standort.
            </li>
          </ul>
        </div>
      </div>
    </PageScaffold>
  );
}

function TeamFlash({ msg }: { msg: string }) {
  const decoded = decodeURIComponent(msg);
  const isError = /fehlt|nicht|ungültig|nicht gefunden/i.test(decoded);
  const cls = isError ? "warn-card" : "success-card";
  return <div className={`${cls} mb-4 text-sm`}>{decoded}</div>;
}
