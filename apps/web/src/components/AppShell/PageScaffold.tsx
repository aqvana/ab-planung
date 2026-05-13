import type { ReactNode } from "react";
import { TopBar } from "./TopBar";

/**
 * Standard-Layout für jede Page innerhalb /(app)/.
 * Rendert sticky TopBar + scrollendes Content-Area.
 */
export function PageScaffold({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <TopBar title={title} description={description} actions={actions} />
      <div className="flex-1 overflow-y-auto px-6 lg:px-10 py-6 lg:py-8">{children}</div>
    </>
  );
}
