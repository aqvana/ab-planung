import { notFound } from "next/navigation";
import Link from "next/link";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { env } from "@/lib/env";
import { loadKey, decrypt } from "@abp/core";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { MitarbeiterForm } from "@/components/Forms/MitarbeiterForm";
import { updateMitarbeiter } from "@/lib/actions/mitarbeiter";

export const dynamic = "force-dynamic";

export default async function MitarbeiterBearbeitenPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string }>;
}) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);
  const [m, qualis, anstellungsarten] = await Promise.all([
    db.mitarbeiter.findUnique({
      where: { id },
      include: { qualifikationen: true },
    }),
    db.qualifikation.findMany({ orderBy: { rang: "desc" } }),
    db.anstellungsart.findMany({ orderBy: { stunden: "desc" } }),
  ]);
  if (!m) notFound();

  const key = loadKey(env().ENCRYPTION_KEY);
  const tel = m.telefonEnc
    ? (() => {
        try {
          return decrypt(Buffer.from(m.telefonEnc), key);
        } catch {
          return undefined;
        }
      })()
    : undefined;

  const updateAction = async (formData: FormData) => {
    "use server";
    await updateMitarbeiter(id, formData);
  };

  return (
    <PageScaffold
      title={`Bearbeiten: ${m.vorname} ${m.nachname}`}
      description={m.personalnummer}
      actions={
        <Link href={`/mitarbeiter/${id}`} className="btn-secondary btn-sm">
          ← Zurück
        </Link>
      }
    >
      {sp.msg && (
        <div className="danger-card mb-4 text-sm">{decodeURIComponent(sp.msg)}</div>
      )}
      <MitarbeiterForm
        action={updateAction}
        defaults={{
          vorname: m.vorname,
          nachname: m.nachname,
          personalnummer: m.personalnummer,
          email: m.email,
          telefon: tel,
          strasse: m.strasse,
          plz: m.plz,
          ort: m.ort,
          fahrzeug: m.fahrzeug,
          anstellungsartId: m.anstellungsartId,
          startdatumAZ: m.startdatumAZ?.toISOString().slice(0, 10),
          qualifikationIds: m.qualifikationen.map((q) => q.qualifikationId),
        }}
        qualis={qualis}
        anstellungsarten={anstellungsarten}
        submitLabel="Änderungen speichern"
        cancelHref={`/mitarbeiter/${id}`}
      />
    </PageScaffold>
  );
}
