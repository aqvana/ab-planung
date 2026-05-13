"use client";

import { UserMenu } from "@abp/ui";

export function ClientUserMenu({
  user,
  tenants,
}: {
  user: { email: string; displayName?: string; role: string };
  tenants: { slug: string; name: string; current: boolean }[];
}) {
  function submitForm(action: string, fields: Record<string, string>) {
    const form = document.createElement("form");
    form.method = "POST";
    form.action = action;
    for (const [k, v] of Object.entries(fields)) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = k;
      input.value = v;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  }

  return (
    <UserMenu
      user={user}
      tenants={tenants}
      onTenantSwitch={(slug) => submitForm("/api/tenant/switch", { slug })}
      onLogout={() => submitForm("/api/auth/logout", {})}
      onSecurityClick={() => {
        window.location.href = "/settings/security";
      }}
    />
  );
}
