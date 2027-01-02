import { neutralizeCsvCell } from "@/lib/byop-reconcile";
import type { AnalysisResult } from "@/lib/pricing/types";
import type { RespondentSessionRecord, StudyRecord } from "@/lib/studies/types";
import { liveCompletedSessions, qcDetail, prepareStudyData } from "./respondents";

function escapeCsvCell(value: unknown): string {
  const text = neutralizeCsvCell(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((cells) => cells.map(escapeCsvCell).join(",")).join("\n");
}

export function rawResponsesCsv(sessions: RespondentSessionRecord[]): string {
  const header = [
    "session_id",
    "respondent_id",
    "status",
    "is_test",
    "too_cheap",
    "bargain",
    "expensive",
    "too_expensive",
    "nms_bargain_intent",
    "nms_expensive_intent",
    "gg_max_accepted_index",
    "duration_ms",
    "exclusion_reason",
  ];
  const rows = sessions
    .filter((session) => session.isTest !== true)
    .map((session) => [
      session.id,
      session.respondentId ?? "",
      session.status,
      session.isTest ? "true" : "false",
      session.tooCheap ?? "",
      session.bargain ?? "",
      session.expensive ?? "",
      session.tooExpensive ?? "",
      session.nmsBargainIntent ?? "",
      session.nmsExpensiveIntent ?? "",
      session.ggMaxAcceptedIndex ?? "",
      session.durationMs ?? "",
      session.exclusionReason ?? "",
    ]);
  return toCsv(header, rows);
}

export function cleanedResponsesCsv(study: StudyRecord, sessions: RespondentSessionRecord[]): string {
  const prepared = prepareStudyData(study, sessions);
  const detail = qcDetail(study, prepared);
  const header = ["session_id", "too_cheap", "bargain", "expensive", "too_expensive", "nms_bargain", "nms_expensive", "gg_max_accepted_index"];
  const rows = detail.classified
    .filter((row) => row.valid)
    .map((row) => {
      const session = prepared.sessions.find((item) => item.id === row.respondent.id);
      return [
        row.respondent.id,
        row.respondent.tooCheap ?? "",
        row.respondent.bargain ?? "",
        row.respondent.expensive ?? "",
        row.respondent.tooExpensive ?? "",
        row.respondent.nmsBargainIntent ?? "",
        row.respondent.nmsExpensiveIntent ?? "",
        session?.ggMaxAcceptedIndex ?? "",
      ];
    });
  return toCsv(header, rows);
}

export function summaryResultsCsv(result: AnalysisResult): string {
  const header = ["metric", "value", "ci_low", "ci_high"];
  const boot = result.bootstrap;
  const rows = [
    ["recommended_price", result.recommendedPrice.value, result.recommendedPrice.ci90?.[0] ?? "", result.recommendedPrice.ci90?.[1] ?? ""],
    ["pmc", result.vanWestendorp?.pmc.value ?? "", boot?.pmc.low ?? "", boot?.pmc.high ?? ""],
    ["pme", result.vanWestendorp?.pme.value ?? "", boot?.pme.low ?? "", boot?.pme.high ?? ""],
    ["opp", result.vanWestendorp?.opp.value ?? "", boot?.opp.low ?? "", boot?.opp.high ?? ""],
    ["idp", result.vanWestendorp?.idp.value ?? "", boot?.idp.low ?? "", boot?.idp.high ?? ""],
    ["nms_optimal_trial_price", result.nms?.optimalTrialPrice ?? "", boot?.nmsOptimalTrialPrice.low ?? "", boot?.nmsOptimalTrialPrice.high ?? ""],
    ["nms_optimal_revenue_price", result.nms?.optimalRevenuePrice ?? "", boot?.nmsOptimalRevenuePrice.low ?? "", boot?.nmsOptimalRevenuePrice.high ?? ""],
    ["gg_revenue_maximizing_price", result.gaborGranger?.revenueMaximizingPriceNote ?? result.gaborGranger?.revenueMaximizingPrice ?? "", boot?.ggRevenueMaximizingPrice.low ?? "", boot?.ggRevenueMaximizingPrice.high ?? ""],
  ];
  return toCsv(header, rows);
}

export function qcCsv(study: StudyRecord, sessions: RespondentSessionRecord[], result: AnalysisResult): string {
  const prepared = prepareStudyData(study, sessions);
  const detail = qcDetail(study, prepared);
  const header = ["session_id", "valid", "reason", "speeder_soft_flag", "outlier_soft_flag", "duration_ms"];
  const validIds = new Set(detail.valid.map((row) => row.id));
  const rows = liveCompletedSessions(sessions).map((session) => {
    const classified = detail.classified.find((row) => row.respondent.id === session.id);
    const validIndex = detail.valid.findIndex((row) => row.id === session.id);
    return [
      session.id,
      validIds.has(session.id) ? "yes" : "no",
      classified?.reason ?? "",
      validIndex >= 0 && detail.speederFlags[validIndex] ? "yes" : "no",
      validIndex >= 0 && detail.outlierFlags[validIndex] ? "yes" : "no",
      session.durationMs ?? "",
    ];
  });
  const summary = [
    [],
    ["qc_valid_n", result.qc.valid],
    ["excluded_out_of_order", result.qc.excludedOutOfOrder],
    ["soft_flagged_speeders", result.qc.softFlaggedSpeeders],
    ["soft_flagged_outliers", result.qc.softFlaggedOutliers],
  ];
  return `${toCsv(header, rows)}\n${toCsv(["metric", "count"], summary.slice(1))}`;
}
