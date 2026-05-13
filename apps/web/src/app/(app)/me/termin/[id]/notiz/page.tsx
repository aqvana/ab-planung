import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { speicherePflegerNotiz } from "@/lib/actions/me";

export const dynamic = "force-dynamic";

const RUECKWIRKUNG_TAGE = 30;

export default async function NotizPage({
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

  // 30-Tage-Limit für nachträgliche Notiz-Bearbeitung
  const now = new Date();
  const tageZurueck = Math.floor(
    (now.getTime() - t.start.getTime()) / (24 * 60 * 60 * 1000),
  );
  if (tageZurueck > RUECKWIRKUNG_TAGE) {
    redirect("/me/heute?msg=zu-alt-fuer-korrektur");
  }

  const istRueckwirkend = t.start.getTime() < now.getTime();

  const submit = async (formData: FormData) => {
    "use server";
    await speicherePflegerNotiz(id, formData);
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
      title="Notiz hinterlassen"
      description={`${t.patient.vorname} ${t.patient.nachname} · ${start}`}
      actions={
        <Link href="/me/heute" className="btn-secondary btn-sm">
          ← Zurück
        </Link>
      }
    >
      <div className="card" style={{ maxWidth: 720 }}>
        {sp.msg && <div className="danger-card mb-4 text-sm">{sp.msg}</div>}
        <div className="info-card mb-4 text-sm">
          Die Notiz ist für Planung und Owner sichtbar. Bitte sachlich und
          patientenbezogen formulieren.
          {istRueckwirkend && (
            <>
              <br />
              <em>
                Hinweis: Dieser Termin liegt bereits in der Vergangenheit —
                nachträgliche Notizen sind bis 30 Tage nach dem Termin möglich.
              </em>
            </>
          )}
        </div>
        <form action={submit} className="space-y-4">
          <div>
            <label className="label" htmlFor="notiz">
              Notiz zum Termin
            </label>
            <textarea
              id="notiz"
              name="notiz"
              className="textarea"
              placeholder="z. B. Patient hatte heute Probleme mit … / Medikament X war alle / Angehörige bittet um Rückruf"
              defaultValue={t.pflegerNotiz ?? ""}
              required
              minLength={1}
              maxLength={2000}
              rows={6}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Link href="/me/heute" className="btn-ghost btn-sm">
              Abbrechen
            </Link>
            <button type="submit" className="btn-primary">
              Notiz speichern
            </button>
          </div>
        </form>
      </div>
    </PageScaffold>
  );
}
