import { readRequestUser } from "@/lib/auth/session";
import { json, readJson } from "@/lib/http";
import { changeStudyStatus, getStudy } from "@/lib/studies/service";
import type { StatusAction } from "@/lib/studies/types";

export const dynamic = "force-dynamic";

const ACTIONS = new Set(["live", "pause", "close", "resume"]);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const { id } = await context.params;
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) return json({ error: "Study not found." }, 404);
  const body = await readJson(request);
  const action = String(body.action ?? "");
  if (!ACTIONS.has(action)) return json({ error: "Use live, pause, close, or resume." }, 400);
  const changed = await changeStudyStatus(study, action as StatusAction);
  if (!changed.ok) return json({ error: changed.error }, 409);
  return json({ study: changed.study });
}
