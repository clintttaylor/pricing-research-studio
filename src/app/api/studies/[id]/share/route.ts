import { canCreateShareLinks } from "@/lib/billing/plans";
import { readRequestUser } from "@/lib/auth/session";
import { json, readJson } from "@/lib/http";
import { createShareLink } from "@/lib/results/share";
import { getStudy, listShareLinks, revokeShareLink } from "@/lib/store";
import { publicSiteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

async function owned(request: Request, id: string) {
  const auth = await readRequestUser(request);
  if (!auth) return { error: json({ error: "Sign in required." }, 401) };
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) return { error: json({ error: "Study not found." }, 404) };
  return { auth, study };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const loaded = await owned(request, id);
  if ("error" in loaded) return loaded.error;
  const links = await listShareLinks(id);
  return json({
    links: links.map((link) => ({
      id: link.id,
      revokedAt: link.revokedAt,
      createdAt: link.createdAt,
    })),
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const loaded = await owned(request, id);
  if ("error" in loaded) return loaded.error;
  if (!canCreateShareLinks(loaded.auth.workspace.plan)) {
    return json({ error: "Read-only share links are included on Team and Agency." }, 403);
  }
  const created = await createShareLink(id, loaded.auth.user.id);
  return json({
    id: created.id,
    url: `${publicSiteOrigin()}/share/${created.token}`,
  });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const loaded = await owned(request, id);
  if ("error" in loaded) return loaded.error;
  const body = await readJson(request);
  const linkId = typeof body.id === "string" ? body.id : "";
  const ok = await revokeShareLink(linkId, id);
  if (!ok) return json({ error: "Share link not found." }, 404);
  return json({ ok: true });
}
