import { NextResponse, type NextRequest } from "next/server";
import { getSession, clearSessionCookie } from "@/lib/session";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (session) {
    await logAudit({
      action: "USER_LOGOUT",
      globalUserId: session.globalUserId,
      metadata: {},
    });
  }
  await clearSessionCookie();
  const url = new URL("/login", req.url);
  url.searchParams.set("msg", "logged-out");
  return NextResponse.redirect(url, { status: 303 });
}
