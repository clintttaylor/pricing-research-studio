import { json, readJson } from "@/lib/http";
import { startSurvey } from "@/lib/survey/runtime";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJson(request);
  const started = await startSurvey({
    studyCode: String(body.studyCode ?? ""),
    search: String(body.search ?? ""),
    test: body.test === true,
    request,
  });
  if (!started.ok) return json(started, started.status);
  return json({
    study: started.study,
    sessionToken: started.session.sessionToken,
    session: {
      currentStep: started.session.currentStep,
      status: started.session.status,
      isTest: started.session.isTest,
      tooCheap: started.session.tooCheap,
      bargain: started.session.bargain,
      expensive: started.session.expensive,
      tooExpensive: started.session.tooExpensive,
      nmsBargainIntent: started.session.nmsBargainIntent,
      nmsExpensiveIntent: started.session.nmsExpensiveIntent,
      ggState: started.session.ggState,
      answers: started.session.answers,
      byopRedirectUrl: started.session.byopRedirectUrl,
      previewRedirectUrl: started.session.answers.previewRedirectUrl ?? null,
    },
  });
}
