import { readRequestUser } from "@/lib/auth/session";
import { BYOP_ROUND_TRIP_ID, byopEntryUrl, simulateByopRoundTrip } from "@/lib/byop";
import { json, readJson } from "@/lib/http";
import { publicSiteOrigin } from "@/lib/site";
import { getStudy } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const { id } = await context.params;
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) return json({ error: "Study not found." }, 404);
  const body = await readJson(request);
  const respondentId = String(body.respondentId ?? BYOP_ROUND_TRIP_ID);
  const preview = simulateByopRoundTrip(study.byop, respondentId);
  return json({
    entryUrl: byopEntryUrl(publicSiteOrigin(), study.studyCode, study.byop),
    respondentId,
    ...preview,
  });
}
