import type { ReactNode } from "react";
import { PageHeader, ThemeToggle, MobileNavToggle } from "@abp/ui";
import { cookies } from "next/headers";
import { SearchButton } from "./SearchButton";
import { HelpButton } from "@/components/Onboarding/HelpButton";
import { InboxBell } from "@/components/Notifications/InboxBell";

export async function TopBar({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  const c = await cookies();
  const theme = c.get("abp-theme")?.value === "dark" ? "dark" : "light";
  return (
    <PageHeader
      title={title}
      description={description}
      leading={<MobileNavToggle />}
      actions={
        <>
          {actions}
          <SearchButton />
          <InboxBell />
          <HelpButton />
          <span data-tour="theme">
            <ThemeToggle initialTheme={theme} />
          </span>
        </>
      }
    />
  );
}
