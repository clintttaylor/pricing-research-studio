import { json } from "@/lib/http";
import { buildStudyResults, parseResultsQuery } from "@/lib/results/analyze-study";
import { resolveShareToken } from "@/lib/results/share";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ shareToken: string }> }) {
  const { shareToken } = await context.params;
  const study = await resolveShareToken(shareToken);
  if (!study) return json({ error: "Share link not found." }, 404);
  const payload = await buildStudyResults(study, parseResultsQuery(new URL(request.url)));
  return json({ ...payload, readOnly: true });
}
