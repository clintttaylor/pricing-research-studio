import { readRequestUser } from "@/lib/auth/session";
import { json } from "@/lib/http";
import { buildStudyResults, parseResultsQuery } from "@/lib/results/analyze-study";
import { cleanedResponsesCsv, qcCsv, rawResponsesCsv, summaryResultsCsv } from "@/lib/results/csv";
import { getStudy, listRespondentSessions } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const { id } = await context.params;
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) return json({ error: "Study not found." }, 404);
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") ?? "summary";
  const sessions = await listRespondentSessions(study.id);
  const payload = await buildStudyResults(study, parseResultsQuery(url));
  let csv = "";
  if (kind === "raw") csv = rawResponsesCsv(sessions);
  else if (kind === "cleaned") csv = cleanedResponsesCsv(study, sessions);
  else if (kind === "qc") csv = qcCsv(study, sessions, payload.result);
  else csv = summaryResultsCsv(payload.result);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${study.studyCode}-${kind}.csv"`,
      "cache-control": "no-store",
    },
  });
}
