import { cookies } from "next/headers";
import { PRS_SESSION_COOKIE, prsCookieOptions, requestIsHttps } from "@/lib/auth/auth-client";
import { generateSessionToken } from "@/lib/ids";
import {
  createAuthSession,
  deleteAuthSession,
  findAuthSession,
  findUserById,
  workspaceForUser,
} from "@/lib/store";
import type { UserRecord, WorkspaceRecord } from "@/lib/studies/types";

export async function issueSessionCookie(userId: string): Promise<string> {
  const token = generateSessionToken();
  const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  await createAuthSession(userId, token, expires);
  return token;
}

export function sessionCookieHeader(token: string, request: Request): string {
  const options = prsCookieOptions(requestIsHttps(request));
  return `${PRS_SESSION_COOKIE}=${token}; Path=${options.path}; HttpOnly; SameSite=Lax; Max-Age=${options.maxAge}${options.secure ? "; Secure" : ""}`;
}

export function clearSessionCookieHeader(request: Request): string {
  const secure = requestIsHttps(request) ? "; Secure" : "";
  return `${PRS_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export async function readRequestUser(request: Request): Promise<{
  user: UserRecord;
  workspace: WorkspaceRecord;
} | null> {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|; )${PRS_SESSION_COOKIE}=([^;]+)`));
  const token = match?.[1];
  if (!token) return null;
  const session = await findAuthSession(token);
  if (!session) return null;
  const user = await findUserById(session.userId);
  if (!user) return null;
  const workspace = await workspaceForUser(user.id);
  if (!workspace) return null;
  return { user, workspace };
}

export async function readCookieUser(): Promise<{ user: UserRecord; workspace: WorkspaceRecord } | null> {
  const jar = await cookies();
  const token = jar.get(PRS_SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await findAuthSession(token);
  if (!session) return null;
  const user = await findUserById(session.userId);
  if (!user) return null;
  const workspace = await workspaceForUser(user.id);
  if (!workspace) return null;
  return { user, workspace };
}

export async function logoutToken(request: Request): Promise<void> {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|; )${PRS_SESSION_COOKIE}=([^;]+)`));
  if (match?.[1]) await deleteAuthSession(match[1]);
}
