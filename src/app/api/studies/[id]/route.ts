import { readRequestUser } from "@/lib/auth/session";
import { json, readJson } from "@/lib/http";
import { deleteStudy, getStudy, patchStudy } from "@/lib/studies/service";
import { countRealCompletes } from "@/lib/store";

export const dynamic = "force-dynamic";

async function ownedStudy(request: Request, id: string) {
  const auth = await readRequestUser(request);
  if (!auth) return { error: json({ error: "Sign in required." }, 401) };
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) return { error: json({ error: "Study not found." }, 404) };
  return { auth, study };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const loaded = await ownedStudy(request, id);
  if ("error" in loaded) return loaded.error;
  const realCompletes = await countRealCompletes(id);
  return json({ study: loaded.study, realCompletes });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const loaded = await ownedStudy(request, id);
  if ("error" in loaded) return loaded.error;
  const patched = await patchStudy(loaded.study, await readJson(request));
  if (!patched.ok) return json({ errors: patched.errors }, 400);
  return json({ study: patched.study });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const loaded = await ownedStudy(request, id);
  if ("error" in loaded) return loaded.error;
  await deleteStudy(id);
  return json({ ok: true });
}
