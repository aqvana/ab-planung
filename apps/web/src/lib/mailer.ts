/**
 * Mail-Wrapper mit Graceful-Fallback.
 *
 * Wenn `RESEND_API_KEY` gesetzt: schickt via Resend API.
 * Wenn nicht: loggt + returnt `{ sent: false, reason: "no-key" }`.
 *
 * Aufrufer bekommt immer ein klares `MailResult`-Objekt und kann darauf
 * reagieren (z.B. Setup-Link im UI anzeigen wenn `sent === false`).
 *
 * React-Email-Templates leben unter `apps/web/emails/*.tsx`.
 */

import type { ReactElement } from "react";
import { render } from "@react-email/render";
import { Resend } from "resend";
import { env } from "./env";

export type MailResult =
  | { sent: true; id: string }
  | { sent: false; reason: "no-key" | "error"; error?: string };

let _client: Resend | null | undefined;
function client(): Resend | null {
  if (_client !== undefined) return _client;
  const key = env().RESEND_API_KEY;
  _client = key ? new Resend(key) : null;
  return _client;
}

export async function sendMail({
  to,
  subject,
  react,
  replyTo,
}: {
  to: string | string[];
  subject: string;
  react: ReactElement;
  replyTo?: string;
}): Promise<MailResult> {
  const c = client();
  if (!c) {
    // Kein Key → Inbox-only-Modus. Log für DevOps.
    console.info("[mailer] skipped (no RESEND_API_KEY)", { to, subject });
    return { sent: false, reason: "no-key" };
  }

  try {
    const html = await render(react);
    const text = await render(react, { plainText: true });
    const result = await c.emails.send({
      from: env().EMAIL_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
      replyTo,
    });
    if (result.error) {
      console.error("[mailer] resend-error", result.error);
      return { sent: false, reason: "error", error: String(result.error) };
    }
    return { sent: true, id: result.data?.id ?? "unknown" };
  } catch (e) {
    console.error("[mailer] exception", e);
    return {
      sent: false,
      reason: "error",
      error: e instanceof Error ? e.message : "unknown",
    };
  }
}

/** Prüft schnell ob Mail-Versand grundsätzlich verfügbar ist. */
export function isMailEnabled(): boolean {
  return !!env().RESEND_API_KEY;
}
