import { readRequestUser } from "@/lib/auth/session";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ user: null }, 200);
  return json({
    user: { id: auth.user.id, email: auth.user.email, displayName: auth.user.displayName },
    workspace: auth.workspace,
  });
}
