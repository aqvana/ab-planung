import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// Team wurde aus Settings rausgelöst → eigener Top-Level-Tab /team.
export default function SettingsTeamRedirect() {
  redirect("/team");
}
