import { flagSpeeders, flagVwOutliers } from "@/lib/pricing/qc";
import { classifyVwRespondent } from "@/lib/pricing/validate";
import type { GgRespondent, VwRespondent } from "@/lib/pricing/types";
import type { RespondentSessionRecord, StudyRecord } from "@/lib/studies/types";

export interface PreparedStudyData {
  sessions: RespondentSessionRecord[];
  vwRespondents: VwRespondent[];
  ggRespondents: GgRespondent[];
  completes: number;
}

function subgroupValue(study: StudyRecord, session: RespondentSessionRecord, questionId?: string | null): string | null {
  if (!questionId) return null;
  const raw = session.answers[`subgroup:${questionId}`];
  return typeof raw === "string" ? raw : null;
}

export function liveCompletedSessions(sessions: RespondentSessionRecord[]): RespondentSessionRecord[] {
  return sessions.filter((session) => session.status === "completed" && session.isTest !== true);
}

export function prepareStudyData(
  study: StudyRecord,
  sessions: RespondentSessionRecord[],
  options: { subgroupQuestionId?: string | null; subgroupOptionId?: string | null } = {},
): PreparedStudyData {
  let completes = liveCompletedSessions(sessions);
  if (options.subgroupQuestionId && options.subgroupOptionId) {
    completes = completes.filter(
      (session) => subgroupValue(study, session, options.subgroupQuestionId) === options.subgroupOptionId,
    );
  }

  const vwRespondents: VwRespondent[] = completes.map((session) => ({
    id: session.id,
    tooCheap: session.tooCheap,
    bargain: session.bargain,
    expensive: session.expensive,
    tooExpensive: session.tooExpensive,
    nmsBargainIntent: session.nmsBargainIntent,
    nmsExpensiveIntent: session.nmsExpensiveIntent,
    durationMs: session.durationMs,
    subgroup: subgroupValue(study, session, study.subgroupQuestions[0]?.id ?? null),
  }));

  const ggRespondents: GgRespondent[] = completes
    .filter((session) => session.ggMaxAcceptedIndex != null)
    .map((session) => ({
      id: session.id,
      maxAcceptedIndex: session.ggMaxAcceptedIndex as number,
      durationMs: session.durationMs,
      subgroup: subgroupValue(study, session, study.subgroupQuestions[0]?.id ?? null),
    }));

  return { sessions: completes, vwRespondents, ggRespondents, completes: completes.length };
}

export function qcDetail(study: StudyRecord, prepared: PreparedStudyData) {
  const classified = prepared.vwRespondents.map((row) => classifyVwRespondent(row));
  const valid = classified.filter((row) => row.valid).map((row) => ({
    id: row.respondent.id,
    tooCheap: row.respondent.tooCheap as number,
    bargain: row.respondent.bargain as number,
    expensive: row.respondent.expensive as number,
    tooExpensive: row.respondent.tooExpensive as number,
    nmsBargainIntent: row.respondent.nmsBargainIntent,
    nmsExpensiveIntent: row.respondent.nmsExpensiveIntent,
    durationMs: row.respondent.durationMs,
    subgroup: row.respondent.subgroup,
  }));
  const outliers = flagVwOutliers(valid);
  const durations =
    study.mode === "gabor_granger"
      ? prepared.ggRespondents.map((row) => row.durationMs)
      : valid.map((row) => row.durationMs);
  const speeders = flagSpeeders(durations);
  return {
    classified,
    valid,
    outlierFlags: outliers.flags,
    speederFlags: speeders.flags,
    outlierCount: outliers.flagged,
    speederCount: speeders.flagged,
  };
}
