import { notFound } from "next/navigation";
import Link from "next/link";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { env } from "@/lib/env";
import { loadKey, decrypt } from "@abp/core";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { PatientForm } from "@/components/Forms/PatientForm";
import { updatePatient } from "@/lib/actions/patienten";

export const dynamic = "force-dynamic";

export default async function PatientBearbeitenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const db = await getTenantDb(ctx.tenantSlug);
  const [p, qualis] = await Promise.all([
    db.patient.findUnique({
      where: { id },
      include: { benötigteQualis: true },
    }),
    db.qualifikation.findMany({ orderBy: { rang: "desc" } }),
  ]);
  if (!p) notFound();

  const key = loadKey(env().ENCRYPTION_KEY);
  const tryDecrypt = (b: Uint8Array | null): string | undefined => {
    if (!b) return undefined;
    try {
      return decrypt(Buffer.from(b), key);
    } catch {
      return undefined;
    }
  };

  const updateAction = async (formData: FormData) => {
    "use server";
    await updatePatient(id, formData);
  };

  return (
    <PageScaffold
      title={`Bearbeiten: ${p.vorname} ${p.nachname}`}
      description={p.kundennummer ?? "Patient"}
      actions={
        <Link href={`/patienten/${id}`} className="btn-secondary btn-sm">
          ← Zurück
        </Link>
      }
    >
      <PatientForm
        action={updateAction}
        defaults={{
          vorname: p.vorname,
          nachname: p.nachname,
          geburtsdatum: tryDecrypt(p.geburtsdatumEnc),
          strasse: p.strasse,
          plz: p.plz,
          ort: p.ort,
          telefon: tryDecrypt(p.telefonEnc),
          email: p.email ?? undefined,
          kundennummer: p.kundennummer ?? undefined,
          versicherung: p.versicherung ?? undefined,
          versichertennummer: tryDecrypt(p.versichertennummerEnc),
          pflegegrad: p.pflegegrad,
          besonderheiten: p.besonderheiten ?? undefined,
          notfallkontakt: p.notfallkontakt ?? undefined,
          qualifikationIds: p.benötigteQualis.map((q) => q.qualifikationId),
        }}
        qualis={qualis}
        submitLabel="Änderungen speichern"
        cancelHref={`/patienten/${id}`}
      />
    </PageScaffold>
  );
}
