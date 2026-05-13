import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { updateScoringConfig } from "@/lib/actions/settings";
import { ScoringEditor } from "@/components/Forms/ScoringEditor";

export const dynamic = "force-dynamic";

export default async function ScoringConfigPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);
  const c = await db.scoringConfig.upsert({
    where: { id: "singleton" },
    create: { id: "singleton" },
    update: {},
  });

  return (
    <PageScaffold
      title="Score-Konfiguration"
      description="Gewichte der Multi-Score-Analyse + Schlaufen-Limits"
    >
      {sp.msg === "gespeichert" && (
        <div className="success-card mb-4 text-sm">
          ✓ Konfiguration gespeichert. Gewichte wurden auf Summe 100 % normalisiert.
        </div>
      )}
      {sp.msg && sp.msg !== "gespeichert" && (
        <div className="warn-card mb-4 text-sm">
          {decodeURIComponent(sp.msg)}
        </div>
      )}

      <ScoringEditor
        action={updateScoringConfig}
        defaults={{
          weightRoute: c.weightRoute,
          weightKontinuität: c.weightKontinuität,
          weightAuslastung: c.weightAuslastung,
          weightQualiMatch: c.weightQualiMatch,
          weightPräferenz: c.weightPräferenz,
          maxMinutenHomeFirst: c.maxMinutenHomeFirst,
          maxMinutenZwischen: c.maxMinutenZwischen,
          maxMinutenLastHome: c.maxMinutenLastHome,
          pufferMinuten: c.pufferMinuten,
        }}
      />
    </PageScaffold>
  );
}
