import { json, readJson } from "@/lib/http";
import { advanceSurvey } from "@/lib/survey/runtime";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJson(request);
  const result = await advanceSurvey({
    token: String(body.sessionToken ?? ""),
    action: String(body.action ?? ""),
    payload: (body.payload as Record<string, unknown>) ?? {},
  });
  if (!result.ok) return json(result, result.status);
  return json({
    study: result.study,
    session: {
      currentStep: result.session.currentStep,
      status: result.session.status,
      isTest: result.session.isTest,
      tooCheap: result.session.tooCheap,
      bargain: result.session.bargain,
      expensive: result.session.expensive,
      tooExpensive: result.session.tooExpensive,
      nmsBargainIntent: result.session.nmsBargainIntent,
      nmsExpensiveIntent: result.session.nmsExpensiveIntent,
      ggState: result.session.ggState,
      answers: result.session.answers,
      byopRedirectUrl: result.session.byopRedirectUrl,
      previewRedirectUrl: result.session.answers.previewRedirectUrl ?? null,
      disposition: result.session.disposition,
    },
  });
}
