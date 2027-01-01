import { CADENCE_LABELS, SURVEY_COPY, formatPrice } from "@/lib/copy/survey";
import { answerStaircase, startStaircase, type StaircaseState } from "@/lib/pricing/gabor-granger";
import { mulberry32 } from "@/lib/pricing/stats";
import {
  modeNeedsGg,
  modeNeedsNms,
  modeNeedsVw,
} from "@/lib/studies/validate";
import type { RespondentSessionRecord, StudyRecord } from "@/lib/studies/types";
import { parsedVwDraft, validateVwDraft, type VwDraft } from "./order-validation";

export type SurveyStep =
  | "welcome"
  | "screener"
  | "vw"
  | "nms_bargain"
  | "nms_expensive"
  | "gg_transition"
  | "gg"
  | "subgroup"
  | "complete"
  | "screenout"
  | "closed"
  | "paused"
  | "quota"
  | "duplicate"
  | "missing_id";

export function cadenceLabel(study: StudyRecord): string {
  return CADENCE_LABELS[study.billingCadence] ?? study.billingCadence;
}

export function productName(study: StudyRecord): string {
  return study.productConcept.title;
}

export function firstQuestionStep(study: StudyRecord): SurveyStep {
  if (study.screenerQuestions.length > 0) return "screener";
  if (modeNeedsVw(study.mode)) return "vw";
  if (modeNeedsGg(study.mode)) return "gg";
  if (study.subgroupQuestions.length > 0) return "subgroup";
  return "complete";
}

export function nextAfterVw(study: StudyRecord): SurveyStep {
  if (modeNeedsNms(study.mode)) return "nms_bargain";
  if (modeNeedsGg(study.mode)) return "gg_transition";
  if (study.subgroupQuestions.length > 0) return "subgroup";
  return "complete";
}

export function nextAfterNms(study: StudyRecord): SurveyStep {
  if (modeNeedsGg(study.mode)) return "gg_transition";
  if (study.subgroupQuestions.length > 0) return "subgroup";
  return "complete";
}

export function nextAfterGg(study: StudyRecord): SurveyStep {
  if (study.subgroupQuestions.length > 0) return "subgroup";
  return "complete";
}

export function publicStudyPayload(study: StudyRecord) {
  return {
    studyCode: study.studyCode,
    title: study.title,
    mode: study.mode,
    status: study.status,
    currency: study.currency,
    cadence: cadenceLabel(study),
    product: productName(study),
    concept: study.questionTexts.conceptStatement || study.productConcept.summary,
    screeners: study.screenerQuestions,
    subgroups: study.subgroupQuestions,
    priceLadder: study.priceLadder,
    questions: {
      tooCheap: study.questionTexts.tooCheap || SURVEY_COPY.vwTooCheap(productName(study)),
      bargain: study.questionTexts.bargain || SURVEY_COPY.vwBargain(productName(study)),
      expensive: study.questionTexts.expensive || SURVEY_COPY.vwExpensive(productName(study)),
      tooExpensive: study.questionTexts.tooExpensive || SURVEY_COPY.vwTooExpensive(productName(study)),
    },
  };
}

export function applyScreenerAnswer(
  study: StudyRecord,
  session: RespondentSessionRecord,
  questionId: string,
  optionId: string,
): { session: RespondentSessionRecord; disqualified: boolean } {
  const question = study.screenerQuestions.find((item) => item.id === questionId);
  const option = question?.options.find((item) => item.id === optionId);
  const answers = { ...session.answers, [`screener:${questionId}`]: optionId };
  const nextSession = { ...session, answers };
  if (option?.disqualify) {
    return { session: { ...nextSession, currentStep: "screenout", status: "screenout" }, disqualified: true };
  }
  const remaining = study.screenerQuestions.filter((item) => answers[`screener:${item.id}`] == null);
  if (remaining.length > 0) {
    return { session: { ...nextSession, currentStep: "screener" }, disqualified: false };
  }
  return { session: { ...nextSession, currentStep: firstAfterScreener(study) }, disqualified: false };
}

function firstAfterScreener(study: StudyRecord): SurveyStep {
  if (modeNeedsVw(study.mode)) return "vw";
  if (modeNeedsGg(study.mode)) return "gg";
  if (study.subgroupQuestions.length > 0) return "subgroup";
  return "complete";
}

export function applyVwAnswers(
  study: StudyRecord,
  session: RespondentSessionRecord,
  draft: VwDraft,
): { ok: true; session: RespondentSessionRecord } | { ok: false; errors: Record<string, string | null> } {
  const errors = validateVwDraft(draft, study.currency);
  if (Object.values(errors).some(Boolean)) return { ok: false, errors };
  const parsed = parsedVwDraft(draft, study.currency);
  if (!parsed) return { ok: false, errors };
  return {
    ok: true,
    session: {
      ...session,
      tooCheap: parsed.tooCheap,
      bargain: parsed.bargain,
      expensive: parsed.expensive,
      tooExpensive: parsed.tooExpensive,
      answers: { ...session.answers, vw: parsed },
      currentStep: nextAfterVw(study),
    },
  };
}

export function applyNmsAnswer(
  study: StudyRecord,
  session: RespondentSessionRecord,
  which: "bargain" | "expensive",
  intent: number,
): RespondentSessionRecord | { error: string } {
  if (![1, 2, 3, 4, 5].includes(intent)) return { error: "Choose one of the five answers." };
  if (which === "bargain") {
    return {
      ...session,
      nmsBargainIntent: intent,
      currentStep: "nms_expensive",
    };
  }
  return {
    ...session,
    nmsExpensiveIntent: intent,
    currentStep: nextAfterNms(study),
  };
}

export function ensureGgState(study: StudyRecord, session: RespondentSessionRecord): RespondentSessionRecord {
  if (session.ggState || !study.priceLadder) return session;
  const seed = [...session.id].reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const state = startStaircase(study.priceLadder, mulberry32(seed || 1));
  return {
    ...session,
    ggState: state,
    ggStartIndex: state.startIndex,
    currentStep: "gg",
  };
}

export function applyGgAnswer(
  study: StudyRecord,
  session: RespondentSessionRecord,
  yes: boolean,
): RespondentSessionRecord {
  const started = ensureGgState(study, session);
  const state = started.ggState as StaircaseState;
  const next = answerStaircase(state, yes);
  if (!next.done) {
    return { ...started, ggState: next, currentStep: "gg" };
  }
  return {
    ...started,
    ggState: next,
    ggMaxAcceptedIndex: next.lo,
    ggStartIndex: next.startIndex,
    currentStep: nextAfterGg(study),
  };
}

export function applySubgroupAnswer(
  study: StudyRecord,
  session: RespondentSessionRecord,
  questionId: string,
  optionId: string,
): RespondentSessionRecord {
  const answers = { ...session.answers, [`subgroup:${questionId}`]: optionId };
  const remaining = study.subgroupQuestions.filter((item) => answers[`subgroup:${item.id}`] == null);
  return {
    ...session,
    answers,
    currentStep: remaining.length > 0 ? "subgroup" : "complete",
  };
}

export function nmsPrompt(study: StudyRecord, session: RespondentSessionRecord, which: "bargain" | "expensive"): string {
  const cadence = cadenceLabel(study);
  const product = productName(study);
  if (which === "bargain") {
    return SURVEY_COPY.nmsBargain(product, formatPrice(session.bargain ?? 0, study.currency), cadence);
  }
  return SURVEY_COPY.nmsExpensive(product, formatPrice(session.expensive ?? 0, study.currency), cadence);
}

export function ggPrompt(study: StudyRecord, session: RespondentSessionRecord): string {
  const state = session.ggState as StaircaseState | null;
  const price = study.priceLadder && state ? study.priceLadder[state.current - 1] : 0;
  return SURVEY_COPY.ggQuestion(productName(study), formatPrice(price, study.currency), cadenceLabel(study));
}

export function combinedOrder(study: StudyRecord): SurveyStep[] {
  const steps: SurveyStep[] = ["welcome"];
  if (study.screenerQuestions.length) steps.push("screener");
  if (modeNeedsVw(study.mode)) steps.push("vw");
  if (modeNeedsNms(study.mode)) steps.push("nms_bargain", "nms_expensive");
  if (modeNeedsGg(study.mode) && modeNeedsVw(study.mode)) steps.push("gg_transition");
  if (modeNeedsGg(study.mode)) steps.push("gg");
  if (study.subgroupQuestions.length) steps.push("subgroup");
  steps.push("complete");
  return steps;
}
