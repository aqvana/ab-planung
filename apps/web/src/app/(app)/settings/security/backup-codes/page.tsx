/**
 * Einmal-Anzeige neu erzeugter Backup-Codes nach Regenerate.
 */
import { redirect } from "next/navigation";
import Link from "next/link";
import { requireSession } from "@/lib/auth/guards";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { BackupCodesView } from "./BackupCodesView";

export const dynamic = "force-dynamic";

export default async function BackupCodesPage({
  searchParams,
}: {
  searchParams: Promise<{ codes?: string }>;
}) {
  await requireSession();
  const sp = await searchParams;
  const codesParam = sp.codes;
  if (!codesParam) redirect("/settings/security");
  const codes = codesParam.split("\n").filter(Boolean);

  return (
    <PageScaffold
      title="Neue Backup-Codes"
      description="10 frische Notausgang-Codes"
      actions={
        <Link href="/settings/security" className="btn-secondary btn-sm">
          ← Zur Sicherheit
        </Link>
      }
    >
      <BackupCodesView codes={codes} />
    </PageScaffold>
  );
}
