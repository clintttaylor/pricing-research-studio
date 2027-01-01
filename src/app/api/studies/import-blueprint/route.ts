import { readRequestUser } from "@/lib/auth/session";
import { validateStudyBlueprint } from "@/lib/blueprints/validate";
import { json, readJson } from "@/lib/http";
import { studyFromBlueprint } from "@/lib/studies/from-blueprint";
import { insertStudy } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const body = await readJson(request);
  const raw = body.blueprint ?? body;
  const validated = validateStudyBlueprint(raw);
  if (!validated.ok) return json({ errors: validated.errors }, 400);
  const study = studyFromBlueprint({
    blueprint: validated.blueprint,
    workspaceId: auth.workspace.id,
    ownerUserId: auth.user.id,
  });
  await insertStudy(study);
  return json({ study }, 201);
}
