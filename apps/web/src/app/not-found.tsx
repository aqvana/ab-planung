import Link from "next/link";
import { BrandMark } from "@abp/ui";

export default function NotFound() {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ background: "var(--bg)" }}
    >
      <div className="text-center max-w-md">
        <BrandMark size={64} style={{ margin: "0 auto" }} />
        <h1
          className="text-3xl font-semibold mt-6"
          style={{ color: "var(--fg)" }}
        >
          Seite nicht gefunden
        </h1>
        <p className="mt-2 text-sm" style={{ color: "var(--fg-muted)" }}>
          Die angeforderte URL existiert nicht oder Sie haben keine Berechtigung.
        </p>
        <div className="mt-6 flex gap-2 justify-center">
          <Link href="/dashboard" className="btn-primary">
            Zum Dashboard
          </Link>
          <Link href="/login" className="btn-secondary">
            Zur Anmeldung
          </Link>
        </div>
      </div>
    </div>
  );
}
