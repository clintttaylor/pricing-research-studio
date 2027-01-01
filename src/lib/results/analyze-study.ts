import { generateId } from "@/lib/ids";
import { putCachedPricingSnapshot, toPricingResultsPayload } from "@/lib/mcp/contract";
import { analyzeStudy, DEFAULT_SETTINGS } from "@/lib/pricing/analyze";
import { NMS_DEFAULT_WEIGHTS } from "@/lib/pricing/constants";
import { settingsHash } from "@/lib/pricing/snapshot";
import { subgroupDisplay, subgroupNotice } from "@/lib/pricing/subgroups";
import type { AnalysisResult, AnalysisSettings } from "@/lib/pricing/types";
import {
  getAnalysisSnapshot,
  listRespondentSessions,
  putAnalysisSnapshot,
} from "@/lib/store";
import type { StudyRecord } from "@/lib/studies/types";
import { prepareStudyData } from "./respondents";

export interface ResultsQuery {
  excludeFlaggedOutliers?: boolean;
  includeOutOfOrder?: boolean;
  ciLevel?: 0.9 | 0.95;
  convention?: "original" | "narrower";
  ggSmooth?: boolean;
  subgroupQuestionId?: string | null;
  subgroupOptionId?: string | null;
}

export interface SubgroupCut {
  questionId: string;
  optionId: string;
  label: string;
  n: number;
  display: ReturnType<typeof subgroupDisplay>;
  notice: string | null;
  result: AnalysisResult | null;
}

export interface StudyResultsPayload {
  study: {
    id: string;
    title: string;
    mode: StudyRecord["mode"];
    currency: string;
    billingCadence: string;
    subgroupQuestions: StudyRecord["subgroupQuestions"];
  };
  settings: AnalysisSettings;
  result: AnalysisResult;
  qcDetail: {
    validN: number;
    excludedOutOfOrder: number;
    softFlaggedSpeeders: number;
    softFlaggedOutliers: number;
  };
  subgroups: SubgroupCut[];
  cached: boolean;
}

function studySettings(study: StudyRecord, query: ResultsQuery): AnalysisSettings {
  return {
    ...DEFAULT_SETTINGS,
    mode: study.mode,
    convention: query.convention ?? study.curveConvention,
    nmsWeights: NMS_DEFAULT_WEIGHTS,
    includeOutOfOrder: query.includeOutOfOrder ?? study.includeOutOfOrder,
    excludeFlaggedOutliers: query.excludeFlaggedOutliers ?? study.excludeFlaggedOutliers,
    bootstrapReplicates: study.bootstrapReplicates || 1000,
    ciLevel: query.ciLevel ?? (study.ciLevel === 0.95 ? 0.95 : 0.9),
    ggLadder: study.priceLadder ?? [],
    ggSmooth: Boolean(query.ggSmooth),
    currency: study.currency,
  };
}

async function analyzePrepared(
  study: StudyRecord,
  query: ResultsQuery,
): Promise<{ result: AnalysisResult; cached: boolean; prepared: ReturnType<typeof prepareStudyData> }> {
  const sessions = await listRespondentSessions(study.id);
  const prepared = prepareStudyData(study, sessions, query);
  const settings = studySettings(study, query);
  const preview = analyzeStudy({
    vwRespondents: prepared.vwRespondents,
    ggRespondents: prepared.ggRespondents,
    settings,
  });
  const cached = await getAnalysisSnapshot(study.id, preview.snapshotHash, preview.settingsHash);
  if (cached) {
    return { result: cached.result as AnalysisResult, cached: true, prepared };
  }
  await putAnalysisSnapshot({
    id: generateId("snap"),
    studyId: study.id,
    snapshotHash: preview.snapshotHash,
    settingsHash: preview.settingsHash,
    mode: study.mode,
    result: preview,
    createdAt: new Date().toISOString(),
  });
  putCachedPricingSnapshot({
    studyId: study.id,
    workspaceId: study.workspaceId,
    snapshotHash: preview.snapshotHash,
    settingsHash: preview.settingsHash,
    result: toPricingResultsPayload({
      mode: study.mode,
      snapshotHash: preview.snapshotHash,
      settingsHash: preview.settingsHash,
      currency: study.currency,
      billingCadence: study.billingCadence,
      recommended: preview.recommendedPrice,
      flags: {
        revenue_plateau: preview.flags.revenuePlateau,
        divergence_warning: preview.flags.divergenceWarning,
        nms_gg_divergence_pct: preview.flags.nmsGgDivergencePct,
      },
      qc: preview.qc,
    }),
  });
  return { result: preview, cached: false, prepared };
}

export async function buildStudyResults(study: StudyRecord, query: ResultsQuery = {}): Promise<StudyResultsPayload> {
  const { result, cached } = await analyzePrepared(study, query);
  const subgroups: SubgroupCut[] = [];
  if (!query.subgroupOptionId) {
    const sessions = await listRespondentSessions(study.id);
    for (const question of study.subgroupQuestions) {
      for (const option of question.options) {
        const cutPrepared = prepareStudyData(study, sessions, {
          subgroupQuestionId: question.id,
          subgroupOptionId: option.id,
        });
        const n = study.mode === "gabor_granger" ? cutPrepared.ggRespondents.length : cutPrepared.vwRespondents.length;
        const display = subgroupDisplay(n);
        if (display === "hidden") {
          subgroups.push({
            questionId: question.id,
            optionId: option.id,
            label: option.label,
            n,
            display,
            notice: subgroupNotice(n),
            result: null,
          });
          continue;
        }
        const cut = analyzeStudy({
          vwRespondents: cutPrepared.vwRespondents,
          ggRespondents: cutPrepared.ggRespondents,
          settings: studySettings(study, query),
        });
        subgroups.push({
          questionId: question.id,
          optionId: option.id,
          label: option.label,
          n,
          display,
          notice: subgroupNotice(n),
          result: cut,
        });
      }
    }
  }

  return {
    study: {
      id: study.id,
      title: study.title,
      mode: study.mode,
      currency: study.currency,
      billingCadence: study.billingCadence,
      subgroupQuestions: study.subgroupQuestions,
    },
    settings: result.settings,
    result,
    qcDetail: {
      validN: result.qc.valid,
      excludedOutOfOrder: result.qc.excludedOutOfOrder,
      softFlaggedSpeeders: result.qc.softFlaggedSpeeders,
      softFlaggedOutliers: result.qc.softFlaggedOutliers,
    },
    subgroups,
    cached,
  };
}

export function parseResultsQuery(url: URL): ResultsQuery {
  const ci = url.searchParams.get("ci");
  return {
    excludeFlaggedOutliers: url.searchParams.get("excludeOutliers") === "1",
    includeOutOfOrder: url.searchParams.get("includeOutOfOrder") === "1",
    ciLevel: ci === "95" ? 0.95 : 0.9,
    convention: url.searchParams.get("convention") === "narrower" ? "narrower" : "original",
    ggSmooth: url.searchParams.get("ggSmooth") === "1",
    subgroupQuestionId: url.searchParams.get("subgroupQuestionId"),
    subgroupOptionId: url.searchParams.get("subgroupOptionId"),
  };
}

export { settingsHash };
