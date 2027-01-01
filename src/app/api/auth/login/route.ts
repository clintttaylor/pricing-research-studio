import { verifyPassword } from "@/lib/auth/password";
import { issueSessionCookie, sessionCookieHeader } from "@/lib/auth/session";
import { normalizeEmail } from "@/lib/account-roles";
import { json, readJson } from "@/lib/http";
import { findUserByEmail, workspaceForUser } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJson(request);
  const email = normalizeEmail(String(body.email ?? ""));
  const password = String(body.password ?? "");
  if (!email || !password) return json({ error: "Enter your email and password." }, 400);
  const user = await findUserByEmail(email);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return json({ error: "Email or password is incorrect." }, 401);
  }
  const workspace = await workspaceForUser(user.id);
  const token = await issueSessionCookie(user.id);
  return json(
    { user: { id: user.id, email: user.email, displayName: user.displayName }, workspace },
    200,
    { "set-cookie": sessionCookieHeader(token, request) },
  );
}
