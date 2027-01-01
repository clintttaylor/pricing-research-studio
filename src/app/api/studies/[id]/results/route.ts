import { readRequestUser } from "@/lib/auth/session";
import { json } from "@/lib/http";
import { buildStudyResults, parseResultsQuery } from "@/lib/results/analyze-study";
import { getStudy } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const { id } = await context.params;
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) return json({ error: "Study not found." }, 404);
  const payload = await buildStudyResults(study, parseResultsQuery(new URL(request.url)));
  return json(payload);
}
