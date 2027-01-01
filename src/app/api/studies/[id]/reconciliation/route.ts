import { readRequestUser } from "@/lib/auth/session";
import { buildReconciliationCsv } from "@/lib/byop-reconcile";
import { json } from "@/lib/http";
import { getStudy, listByopEvents, listRespondentSessions } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const { id } = await context.params;
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) return json({ error: "Study not found." }, 404);
  const sessions = await listRespondentSessions(id);
  const events = await listByopEvents(id);
  const csv = buildReconciliationCsv(
    sessions.map((session) => ({
      id: session.id,
      respondentId: session.respondentId,
      status: session.status,
      byopOutcome: session.byopOutcome,
      byopRedirectUrl: session.byopRedirectUrl,
      qualityStatus: session.qualityStatus,
      softFlags: session.softFlags,
      startedAt: session.startedAt,
      submittedAt: session.submittedAt,
      durationMs: session.durationMs,
      entryParams: session.entryParams,
      isTest: session.isTest,
    })),
    events.map((event) => ({
      id: event.id,
      respondentId: event.respondentId,
      event: event.event,
      redirectUrl: event.redirectUrl,
      occurredAt: event.occurredAt,
      entryParams: event.entryParams,
    })),
  );
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${study.studyCode}-reconciliation.csv"`,
      "cache-control": "no-store",
    },
  });
}
