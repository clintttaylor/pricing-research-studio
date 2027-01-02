import { createPortalSession } from "@/lib/billing/stripe";
import { readRequestUser } from "@/lib/auth/session";
import { json } from "@/lib/http";
import { publicSiteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const created = await createPortalSession({
    workspaceId: auth.workspace.id,
    origin: publicSiteOrigin(),
  });
  if ("error" in created) return json({ error: created.error }, created.status);
  return json({ url: created.url });
}
