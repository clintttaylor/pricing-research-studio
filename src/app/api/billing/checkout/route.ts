import { isCheckoutPlan } from "@/lib/billing/plans";
import { createCheckoutSession } from "@/lib/billing/stripe";
import { readRequestUser } from "@/lib/auth/session";
import { json, readJson } from "@/lib/http";
import { publicSiteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const body = await readJson(request);
  const plan = typeof body.plan === "string" ? body.plan : "";
  if (!isCheckoutPlan(plan)) return json({ error: "Unknown plan." }, 400);
  const studyId = typeof body.studyId === "string" ? body.studyId : null;
  const created = await createCheckoutSession({
    workspaceId: auth.workspace.id,
    customerEmail: auth.user.email,
    plan,
    studyId,
    origin: publicSiteOrigin(),
  });
  if ("error" in created) return json({ error: created.error }, created.status);
  return json({ url: created.url });
}
