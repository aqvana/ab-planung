import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { meldeAusfall } from "@/lib/actions/me";

export const dynamic = "force-dynamic";

const RUECKWIRKUNG_TAGE = 30;

export default async function AusfallMeldenPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string }>;
}) {
  const { id } = await params;
  const ctx = await requireTenantContext();
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);

  const t = await db.termin.findUnique({
    where: { id },
    include: {
      patient: { select: { vorname: true, nachname: true, ort: true } },
    },
  });
  if (!t) notFound();

  // Schon ausgefallen → zurück
  if (t.status === "AUSFALL") {
    redirect("/me/heute?msg=schon-ausfall");
  }

  // Nur EINGEPLANT (aktiv) oder DURCHGEFUEHRT (nachträglich) erlaubt
  if (t.status !== "EINGEPLANT" && t.status !== "DURCHGEFUEHRT") {
    redirect("/me/heute?msg=ausfall-nicht-moeglich");
  }

  // Rückwirkungs-Limit: 30 Tage nach Termin-Start
  const now = new Date();
  const tageZurueck = Math.floor(
    (now.getTime() - t.start.getTime()) / (24 * 60 * 60 * 1000),
  );
  if (t.status === "DURCHGEFUEHRT" && tageZurueck > RUECKWIRKUNG_TAGE) {
    redirect("/me/heute?msg=zu-alt-fuer-korrektur");
  }

  const istRueckwirkend =
    t.status === "DURCHGEFUEHRT" || t.start.getTime() < now.getTime();

  const submit = async (formData: FormData) => {
    "use server";
    await meldeAusfall(id, formData);
  };

  const start = t.start.toLocaleString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <PageScaffold
      title={istRueckwirkend ? "Doch Ausfall melden" : "Ausfall melden"}
      description={`${t.patient.vorname} ${t.patient.nachname} · ${start}`}
      actions={
        <Link href="/me/heute" className="btn-secondary btn-sm">
          ← Zurück
        </Link>
      }
    >
      <div className="card" style={{ maxWidth: 560 }}>
        {sp.msg && <div className="danger-card mb-4 text-sm">{sp.msg}</div>}
        {istRueckwirkend ? (
          <div className="info-card mb-4 text-sm">
            <strong>Nachträgliche Korrektur:</strong> Dieser Termin liegt
            bereits in der Vergangenheit und wurde automatisch als
            durchgeführt gewertet. Wenn er nicht stattgefunden hat, kannst du
            das hier korrigieren — der Termin wird auf <em>Ausfall</em>{" "}
            umgestellt und die Planung wird informiert. Es wird{" "}
            <strong>kein</strong> automatischer Folge-Termin erzeugt
            (Vergangenheit).
          </div>
        ) : (
          <div className="warn-card mb-4 text-sm">
            <strong>Hinweis:</strong> Nach dem Melden wird automatisch ein
            Wiedervorlage-Termin für die Planung erzeugt. Bitte gib einen
            klaren Grund an.
          </div>
        )}
        <form action={submit} className="space-y-4">
          <div>
            <label className="label" htmlFor="grund">
              Grund für den Ausfall
            </label>
            <textarea
              id="grund"
              name="grund"
              className="textarea"
              placeholder={
                istRueckwirkend
                  ? "z. B. Patient war im Krankenhaus / Termin fand nicht statt"
                  : "z. B. Patient nicht angetroffen / kurzfristig abgesagt / im Krankenhaus"
              }
              required
              minLength={3}
              maxLength={500}
              rows={4}
            />
            <p
              className="text-xs mt-1"
              style={{ color: "var(--fg-subtle)" }}
            >
              Dieser Grund landet im Audit-Log und ist für die Planung
              sichtbar.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Link href="/me/heute" className="btn-ghost btn-sm">
              Abbrechen
            </Link>
            <button type="submit" className="btn-danger">
              {istRueckwirkend ? "Korrektur speichern" : "Ausfall melden"}
            </button>
          </div>
        </form>
      </div>
    </PageScaffold>
  );
}
