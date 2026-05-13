import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { PatientForm } from "@/components/Forms/PatientForm";
import { createPatient } from "@/lib/actions/patienten";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function PatientNeuPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);
  const qualis = await db.qualifikation.findMany({ orderBy: { rang: "desc" } });

  return (
    <PageScaffold
      title="Neuer Patient"
      description="Stammdaten erfassen — Serie kann nach dem Anlegen erstellt werden"
      actions={
        <Link href="/patienten" className="btn-secondary btn-sm">
          ← Zurück
        </Link>
      }
    >
      {sp.msg && (
        <div className="danger-card mb-4 text-sm">{decodeURIComponent(sp.msg)}</div>
      )}
      <PatientForm
        action={createPatient}
        qualis={qualis}
        submitLabel="Patient anlegen"
        cancelHref="/patienten"
      />
    </PageScaffold>
  );
}
