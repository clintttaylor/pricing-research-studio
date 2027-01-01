import { readRequestUser } from "@/lib/auth/session";
import { json, readJson } from "@/lib/http";
import { createStudy, listStudies } from "@/lib/studies/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const studies = await listStudies(auth.workspace.id);
  return json({ studies });
}

export async function POST(request: Request) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const created = await createStudy(auth.workspace.id, auth.user.id, await readJson(request));
  if (!created.ok) return json({ errors: created.errors }, 400);
  return json({ study: created.study }, 201);
}
