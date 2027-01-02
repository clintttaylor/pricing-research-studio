import { bootstrapAnalysis } from "./bootstrap";
import { NMS_DEFAULT_WEIGHTS } from "./constants";
import { analyzeGaborGranger } from "./gabor-granger";
import { analyzeNms } from "./nms";
import { flagSpeeders, flagSubsequentDuplicateFingerprints, flagVwOutliers } from "./qc";
import { recommendPrice } from "./recommended-price";
import { canonicalSnapshot, seedFromSnapshot, settingsHash, snapshotHash } from "./snapshot";
import { shouldSuppressConfidenceIntervals } from "./subgroups";
import type {
  AnalysisResult,
  AnalysisSettings,
  GgRespondent,
  ValidVwRespondent,
  VwRespondent,
} from "./types";
import { validateVwRespondents } from "./validate";
import { analyzeVanWestendorp } from "./van-westendorp";

export const DEFAULT_SETTINGS: AnalysisSettings = {
  mode: "van_westendorp_nms",
  convention: "original",
  crossingPick: "median",
  nmsWeights: NMS_DEFAULT_WEIGHTS,
  nmsPreset: "default",
  includeOutOfOrder: false,
  excludeFlaggedOutliers: false,
  bootstrapReplicates: 1000,
  ciLevel: 0.9,
  ggLadder: [],
  ggSmooth: false,
  currency: "USD",
};

function pointEstimates(vw: ValidVwRespondent[], settings: AnalysisSettings) {
  const includeNms = settings.mode === "van_westendorp_nms" || settings.mode === "combined_vw_nms_gg";
  const vanWestendorp =
    settings.mode === "gabor_granger"
      ? null
      : analyzeVanWestendorp(vw, {
          convention: settings.convention,
          crossingPick: settings.crossingPick,
        });
  const nms = includeNms
    ? analyzeNms(vw, {
        weights: settings.nmsWeights,
        customWeights: settings.nmsPreset !== "default",
      })
    : null;
  return { vanWestendorp, nms };
}

export function analyzeStudy(input: {
  vwRespondents?: VwRespondent[];
  ggRespondents?: GgRespondent[];
  settings?: Partial<AnalysisSettings>;
}): AnalysisResult {
  const settings: AnalysisSettings = { ...DEFAULT_SETTINGS, ...input.settings };
  const vwInput = input.vwRespondents ?? [];
  const ggInput = input.ggRespondents ?? [];
  const validation = validateVwRespondents(vwInput, {
    includeOutOfOrder: settings.includeOutOfOrder,
  });

  const outlier = flagVwOutliers(validation.validRespondents);
  const speeder = flagSpeeders(
    (settings.mode === "gabor_granger" ? ggInput : validation.validRespondents).map(
      (row) => row.durationMs,
    ),
  );
  const fingerprintFlags = flagSubsequentDuplicateFingerprints(validation.validRespondents);

  let analysisVw = validation.validRespondents;
  if (settings.excludeFlaggedOutliers && outlier.applied) {
    analysisVw = validation.validRespondents.filter((_, index) => !outlier.flags[index]);
  }

  const includeVw = settings.mode !== "gabor_granger";
  const includeNms = settings.mode === "van_westendorp_nms" || settings.mode === "combined_vw_nms_gg";
  const includeGg = settings.mode === "gabor_granger" || settings.mode === "combined_vw_nms_gg";

  const cleanPoints = includeVw ? pointEstimates(analysisVw, settings) : { vanWestendorp: null, nms: null };
  const rawPoints =
    includeVw && outlier.flagged > 0
      ? pointEstimates(validation.validRespondents, settings)
      : cleanPoints;
  const gaborGranger = includeGg
    ? analyzeGaborGranger(ggInput, settings.ggLadder, { smooth: settings.ggSmooth })
    : null;

  const canonical = canonicalSnapshot({
    vw: includeVw ? analysisVw : [],
    gg: includeGg ? ggInput : [],
    settings,
  });
  const hash = snapshotHash(canonical);
  const seed = seedFromSnapshot(canonical);
  const nForCi = includeVw ? analysisVw.length : ggInput.length;
  const suppressCi = shouldSuppressConfidenceIntervals(nForCi);

  const bootstrap = suppressCi
    ? null
    : bootstrapAnalysis({
        vw: includeVw ? analysisVw : [],
        gg: includeGg ? ggInput : [],
        ladder: settings.ggLadder,
        seed,
        replicates: settings.bootstrapReplicates,
        level: settings.ciLevel,
        convention: settings.convention,
        crossingPick: settings.crossingPick,
        nmsWeights: settings.nmsWeights,
        includeNms,
        ggSmooth: settings.ggSmooth,
      });

  const recommendation = recommendPrice({
    mode: settings.mode,
    vanWestendorp: cleanPoints.vanWestendorp,
    nms: cleanPoints.nms,
    gaborGranger,
    bootstrap,
  });

  const lowSampleWarning =
    nForCi < 15
      ? `Too few respondents for reliable estimates (N = ${nForCi})`
      : nForCi < 30
        ? `Small group (N = ${nForCi}): interpret with care.`
        : null;

  return {
    mode: settings.mode,
    snapshotHash: hash,
    settingsHash: settingsHash(settings),
    settings,
    qc: {
      imported: vwInput.length || ggInput.length,
      valid: includeVw ? analysisVw.length : ggInput.length,
      excludedIncomplete: validation.incomplete,
      excludedInvalidValue: validation.invalidValue,
      excludedOutOfOrder: settings.includeOutOfOrder ? 0 : validation.outOfOrder,
      excludedMissingNms: cleanPoints.nms?.excludedMissingNms ?? 0,
      softFlaggedSpeeders: speeder.flagged,
      softFlaggedOutliers: outlier.flagged,
      intentHigherAtExpensive: cleanPoints.nms?.intentHigherAtExpensive ?? 0,
      softFlaggedDuplicateFingerprints: fingerprintFlags.flagged,
    },
    vanWestendorp: cleanPoints.vanWestendorp,
    nms: cleanPoints.nms,
    gaborGranger,
    bootstrap,
    recommendedPrice: recommendation.recommendedPrice,
    flags: recommendation.flags,
    cleanVsRaw:
      outlier.flagged > 0
        ? {
            pmc: rawPoints.vanWestendorp?.pmc.value ?? null,
            pme: rawPoints.vanWestendorp?.pme.value ?? null,
            opp: rawPoints.vanWestendorp?.opp.value ?? null,
            idp: rawPoints.vanWestendorp?.idp.value ?? null,
            nmsOptimalTrialPrice: rawPoints.nms?.optimalTrialPrice ?? null,
            nmsOptimalRevenuePrice: rawPoints.nms?.optimalRevenuePrice ?? null,
          }
        : null,
    lowSampleWarning,
  };
}
