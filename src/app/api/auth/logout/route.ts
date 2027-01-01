import { clearSessionCookieHeader, logoutToken } from "@/lib/auth/session";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await logoutToken(request);
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookieHeader(request) });
}
