import { hashPassword } from "@/lib/auth/password";
import { issueSessionCookie, sessionCookieHeader } from "@/lib/auth/session";
import { json, readJson } from "@/lib/http";
import { normalizeEmail } from "@/lib/account-roles";
import { createUserWithWorkspace, findUserByEmail } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJson(request);
  const email = normalizeEmail(String(body.email ?? ""));
  const password = String(body.password ?? "");
  const displayName = String(body.displayName ?? "").trim() || "Researcher";
  if (!email) return json({ error: "Enter a valid email address." }, 400);
  if (password.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
  if (await findUserByEmail(email)) return json({ error: "An account with that email already exists." }, 409);
  const { user, workspace } = await createUserWithWorkspace({
    email,
    passwordHash: await hashPassword(password),
    displayName,
  });
  const token = await issueSessionCookie(user.id);
  return json(
    { user: { id: user.id, email: user.email, displayName: user.displayName }, workspace },
    200,
    { "set-cookie": sessionCookieHeader(token, request) },
  );
}
