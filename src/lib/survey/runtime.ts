import { clientAddress } from "@/lib/client-ip";
import {
  byopAdmission,
  completeDisposition,
  entryParamsFromSearch,
  isTerminatedStatus,
  realCompleteAllowed,
  resolveByopRedirect,
  type ByopDisposition,
} from "@/lib/byop";
import { generateId, generateSessionToken } from "@/lib/ids";
import { flagSpeeders } from "@/lib/pricing/qc";
import {
  countRealCompletes,
  findOpenSession,
  findTerminatedSession,
  getRespondentSessionByToken,
  getStudyByCode,
  getWorkspace,
  insertByopEvent,
  insertRespondentSession,
  listRespondentSessions,
  updateRespondentSession,
} from "@/lib/store";
import type { RespondentSessionRecord, StudyRecord } from "@/lib/studies/types";
import {
  applyGgAnswer,
  applyNmsAnswer,
  applyScreenerAnswer,
  applySubgroupAnswer,
  applyVwAnswers,
  ensureGgState,
  firstQuestionStep,
  publicStudyPayload,
} from "./flow";
import type { VwDraft } from "./order-validation";

function nowIso(): string {
  return new Date().toISOString();
}

function newSession(input: {
  study: StudyRecord;
  respondentId: string | null;
  entryParams: Record<string, string>;
  isTest: boolean;
  fingerprint: string;
}): RespondentSessionRecord {
  return {
    id: generateId("ses"),
    studyId: input.study.id,
    respondentId: input.respondentId,
    status: "in_progress",
    disposition: null,
    isTest: input.isTest,
    durationMs: null,
    tooCheap: null,
    bargain: null,
    expensive: null,
    tooExpensive: null,
    nmsBargainIntent: null,
    nmsExpensiveIntent: null,
    ggMaxAcceptedIndex: null,
    ggStartIndex: null,
    answers: {},
    entryParams: input.entryParams,
    exclusionReason: null,
    softFlags: [],
    startedAt: nowIso(),
    submittedAt: null,
    currentStep: "welcome",
    ggState: null,
    byopOutcome: null,
    byopRedirectUrl: null,
    fingerprint: input.fingerprint,
    sessionToken: generateSessionToken(),
    firstQuestionAt: null,
    qualityStatus: "clean",
  };
}

async function finish(
  study: StudyRecord,
  session: RespondentSessionRecord,
  disposition: ByopDisposition,
): Promise<RespondentSessionRecord> {
  const liveRedirect = resolveByopRedirect(study.byop, disposition, {
    respondentId: session.respondentId,
    entryParams: session.entryParams,
    simulated: false,
    screenerRedirectUrl: study.screenerRedirectUrl,
  });
  const redirect = session.isTest ? null : liveRedirect;
  const answers = session.isTest
    ? { ...session.answers, previewRedirectUrl: liveRedirect }
    : session.answers;
  const status =
    disposition === "completed"
      ? "completed"
      : disposition === "quality_fail"
        ? "quality_fail"
        : disposition;
  const finished: RespondentSessionRecord = {
    ...session,
    status,
    disposition,
    byopOutcome: disposition,
    byopRedirectUrl: redirect,
    answers,
    submittedAt: nowIso(),
    currentStep: disposition === "completed" ? "complete" : disposition,
  };
  await updateRespondentSession(finished);
  await insertByopEvent({
    id: generateId("bev"),
    studyId: study.id,
    sessionId: finished.id,
    respondentId: finished.respondentId,
    entryParams: finished.entryParams,
    event: disposition,
    redirectUrl: redirect,
    occurredAt: nowIso(),
  });
  return finished;
}

export async function startSurvey(input: {
  studyCode: string;
  search: string;
  test?: boolean;
  request: Request;
}): Promise<
  | { ok: true; study: ReturnType<typeof publicStudyPayload>; session: RespondentSessionRecord }
  | { ok: false; status: number; error: string; disposition?: string; redirectUrl?: string | null }
> {
  const study = await getStudyByCode(input.studyCode);
  if (!study) return { ok: false, status: 404, error: "Study not found." };
  const isTest = input.test === true;
  if (!isTest && study.status === "paused") {
    return { ok: false, status: 409, error: "This study is paused." };
  }
  if (!isTest && study.status === "closed") {
    return { ok: false, status: 409, error: "This study is closed." };
  }
  if (!isTest && study.status === "draft") {
    return { ok: false, status: 409, error: "This study is not live yet. Use the test link to preview it." };
  }

  const params = new URLSearchParams(input.search.startsWith("?") ? input.search.slice(1) : input.search);
  const identity = entryParamsFromSearch(params, study.byop);
  const terminated = identity.respondentId
    ? await findTerminatedSession(study.id, identity.respondentId)
    : null;
  const admission = byopAdmission({
    config: study.byop,
    respondentId: identity.respondentId,
    alreadyTerminated: Boolean(terminated),
    simulated: isTest,
  });
  if (!admission.allow && admission.disposition === "missing_id") {
    return { ok: false, status: 400, error: "A respondent ID is required for this study.", disposition: "missing_id" };
  }
  if (!admission.allow && admission.disposition === "duplicate") {
    const duplicate = newSession({
      study,
      respondentId: identity.respondentId,
      entryParams: identity.entryParams,
      isTest,
      fingerprint: clientAddress(input.request),
    });
    duplicate.status = "duplicate";
    await insertRespondentSession(duplicate);
    const finished = await finish(study, duplicate, "duplicate");
    return {
      ok: false,
      status: 409,
      error: "This respondent ID already finished the study.",
      disposition: "duplicate",
      redirectUrl: finished.byopRedirectUrl,
    };
  }

  if (!isTest && identity.respondentId) {
    const open = await findOpenSession(study.id, identity.respondentId, false);
    if (open) {
      return { ok: true, study: publicStudyPayload(study), session: open };
    }
  }

  if (!isTest) {
    const workspace = await getWorkspace(study.workspaceId);
    const paid = workspace ? workspace.plan !== "free" : false;
    const completes = await countRealCompletes(study.id);
    const quotaFull =
      (study.targetCompletes != null && completes >= study.targetCompletes) ||
      !realCompleteAllowed(completes, paid);
    if (quotaFull) {
      const over = newSession({
        study,
        respondentId: identity.respondentId,
        entryParams: identity.entryParams,
        isTest,
        fingerprint: clientAddress(input.request),
      });
      over.status = "over_quota";
      await insertRespondentSession(over);
      const finished = await finish(study, over, "over_quota");
      return {
        ok: false,
        status: 409,
        error: "This study is full.",
        disposition: "over_quota",
        redirectUrl: finished.byopRedirectUrl,
      };
    }
  }

  const session = newSession({
    study,
    respondentId: identity.respondentId,
    entryParams: identity.entryParams,
    isTest,
    fingerprint: clientAddress(input.request),
  });
  await insertRespondentSession(session);
  return { ok: true, study: publicStudyPayload(study), session };
}

export async function loadSurveySession(token: string) {
  const session = await getRespondentSessionByToken(token);
  if (!session) return null;
  const { getStudy } = await import("@/lib/store");
  const study = await getStudy(session.studyId);
  if (!study) return null;
  return { study, session, publicStudy: publicStudyPayload(study) };
}

export async function advanceSurvey(input: {
  token: string;
  action: string;
  payload?: Record<string, unknown>;
}): Promise<
  | { ok: true; session: RespondentSessionRecord; study: ReturnType<typeof publicStudyPayload> }
  | { ok: false; status: number; error: string; errors?: Record<string, string | null> }
> {
  const loaded = await loadSurveySession(input.token);
  if (!loaded) return { ok: false, status: 404, error: "Session not found." };
  const { study } = loaded;
  let session = loaded.session;
  if (session.status !== "in_progress") {
    return { ok: true, session, study: publicStudyPayload(study) };
  }

  if (input.action === "begin") {
    session = {
      ...session,
      currentStep: firstQuestionStep(study),
      firstQuestionAt: session.firstQuestionAt ?? nowIso(),
    };
    if (session.currentStep === "gg") session = ensureGgState(study, session);
    await updateRespondentSession(session);
    return { ok: true, session, study: publicStudyPayload(study) };
  }

  if (input.action === "screener") {
    const result = applyScreenerAnswer(
      study,
      session,
      String(input.payload?.questionId ?? ""),
      String(input.payload?.optionId ?? ""),
    );
    session = result.session;
    if (result.disqualified) {
      session = await finish(study, session, "screenout");
    } else {
      await updateRespondentSession(session);
    }
    return { ok: true, session, study: publicStudyPayload(study) };
  }

  if (input.action === "vw") {
    const draft = (input.payload ?? {}) as unknown as VwDraft;
    const result = applyVwAnswers(study, session, {
      tooCheap: String(draft.tooCheap ?? ""),
      bargain: String(draft.bargain ?? ""),
      expensive: String(draft.expensive ?? ""),
      tooExpensive: String(draft.tooExpensive ?? ""),
    });
    if (!result.ok) return { ok: false, status: 400, error: "Please correct the price answers.", errors: result.errors };
    session = result.session;
    await updateRespondentSession(session);
    return { ok: true, session, study: publicStudyPayload(study) };
  }

  if (input.action === "nms") {
    const which = input.payload?.which === "expensive" ? "expensive" : "bargain";
    const result = applyNmsAnswer(study, session, which, Number(input.payload?.intent));
    if ("error" in result) return { ok: false, status: 400, error: result.error };
    session = result;
    await updateRespondentSession(session);
    return { ok: true, session, study: publicStudyPayload(study) };
  }

  if (input.action === "gg_continue") {
    session = ensureGgState(study, { ...session, currentStep: "gg" });
    await updateRespondentSession(session);
    return { ok: true, session, study: publicStudyPayload(study) };
  }

  if (input.action === "gg") {
    session = applyGgAnswer(study, session, input.payload?.yes === true);
    await updateRespondentSession(session);
    return { ok: true, session, study: publicStudyPayload(study) };
  }

  if (input.action === "subgroup") {
    session = applySubgroupAnswer(
      study,
      session,
      String(input.payload?.questionId ?? ""),
      String(input.payload?.optionId ?? ""),
    );
    await updateRespondentSession(session);
    return { ok: true, session, study: publicStudyPayload(study) };
  }

  if (input.action === "complete") {
    return completeSurvey(input.token);
  }

  return { ok: false, status: 400, error: "Unknown survey action." };
}

export async function completeSurvey(token: string) {
  const loaded = await loadSurveySession(token);
  if (!loaded) return { ok: false as const, status: 404, error: "Session not found." };
  const { study } = loaded;
  let session = loaded.session;
  if (session.status !== "in_progress") {
    return { ok: true as const, session, study: publicStudyPayload(study) };
  }
  const started = session.firstQuestionAt ? Date.parse(session.firstQuestionAt) : Date.parse(session.startedAt);
  const durationMs = Math.max(0, Date.now() - started);
  session = { ...session, durationMs };

  if (!session.isTest) {
    const prior = (await listRespondentSessions(study.id)).filter(
      (row) => row.status === "completed" && row.isTest !== true && row.durationMs,
    );
    const speeder = flagSpeeders([...prior.map((row) => row.durationMs), durationMs]);
    if (speeder.applied && speeder.flags[speeder.flags.length - 1]) {
      session = { ...session, softFlags: [...session.softFlags, "speeder"], qualityStatus: "flagged" };
    }
  }

  const disposition = completeDisposition(session.qualityStatus, study.byop.treatFlaggedAsQualityFail);
  session = await finish(study, session, disposition);
  return { ok: true as const, session, study: publicStudyPayload(study) };
}

export function sessionIsTerminated(session: RespondentSessionRecord): boolean {
  return isTerminatedStatus(session.status);
}
