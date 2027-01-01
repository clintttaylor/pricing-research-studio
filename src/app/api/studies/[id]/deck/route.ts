import { canExportDecks } from "@/lib/billing/plans";
import { readRequestUser } from "@/lib/auth/session";
import { buildPdfDeck } from "@/lib/decks/pdf";
import { buildPptxDeck } from "@/lib/decks/pptx";
import { enforceDeckRateLimit, noteDeckExport } from "@/lib/decks/rate-limit";
import { json } from "@/lib/http";
import { buildStudyResults, parseResultsQuery } from "@/lib/results/analyze-study";
import { getStudy, isStudyPurchased } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await readRequestUser(request);
  if (!auth) return json({ error: "Sign in required." }, 401);
  const { id } = await context.params;
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) return json({ error: "Study not found." }, 404);
  const purchased = await isStudyPurchased(study.id);
  if (!canExportDecks(auth.workspace.plan, purchased)) {
    return json({ error: "PPTX and PDF decks require a paid study." }, 403);
  }
  const limit = await enforceDeckRateLimit(auth.user.id);
  if (!limit.ok) {
    return json({ error: "Too many deck downloads. Try again in an hour." }, 429, {
      "Retry-After": String(limit.retryAfter),
    });
  }
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "pptx";
  const payload = await buildStudyResults(study, parseResultsQuery(url));
  const generatedOn = new Date().toISOString().slice(0, 10);
  const buffer = format === "pdf" ? await buildPdfDeck(payload, generatedOn) : await buildPptxDeck(payload, generatedOn);
  await noteDeckExport(auth.user.id, study.id, format);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type":
        format === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "content-disposition": `attachment; filename="${study.studyCode}-executive-deck.${format}"`,
      "cache-control": "no-store",
    },
  });
}
