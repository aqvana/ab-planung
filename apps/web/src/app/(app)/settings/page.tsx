import { redirect } from "next/navigation";
import { requireTenantContext } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

export default async function SettingsIndex() {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  if (ctx.role === "OWNER") redirect("/settings/qualifikationen");
  redirect("/settings/archiv");
}
