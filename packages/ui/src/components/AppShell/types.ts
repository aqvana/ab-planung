import type { ReactNode } from "react";

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  /** Wenn gesetzt: über diesem Item kommt ein Divider */
  dividerAbove?: boolean;
  /** Nur für Owner+Admin sichtbar */
  ownerOnly?: boolean;
  /** Nur für Platform-Admin sichtbar */
  adminOnly?: boolean;
  /** Optionaler data-tour-Schlüssel für die Onboarding-Tour */
  tourKey?: string;
};
