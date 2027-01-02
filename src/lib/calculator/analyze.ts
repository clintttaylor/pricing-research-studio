import { bootstrapAnalysis } from "@/lib/pricing/bootstrap";
import { canonicalStudySnapshot } from "@/lib/pricing/canonical";
import { NMS_DEFAULT_WEIGHTS } from "@/lib/pricing/constants";
import { analyzeNms } from "@/lib/pricing/nms";
import { flagVwOutliers } from "@/lib/pricing/qc";
import { seedFromCanonical } from "@/lib/pricing/sha256";
import type { AnalysisSettings, ValidVwRespondent } from "@/lib/pricing/types";
import { analyzeVanWestendorp } from "@/lib/pricing/van-westendorp";
import { parseCalculatorTable, type CalculatorParseResult } from "./parse";

export interface CalculatorResult {
  parse: CalculatorParseResult;
  vanWestendorp: ReturnType<typeof analyzeVanWestendorp> | null;
  nms: ReturnType<typeof analyzeNms> | null;
  bootstrap: ReturnType<typeof bootstrapAnalysis> | null;
  outlierFlags: number;
  lowSampleWarning: string | null;
}

function calculatorSettings(includeNms: boolean): AnalysisSettings {
  return {
    mode: includeNms ? "van_westendorp_nms" : "van_westendorp",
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
}

export function calculatorCanonicalSnapshot(rows: ValidVwRespondent[], includeNms: boolean): string {
  return canonicalStudySnapshot({
    vw: rows,
    settings: calculatorSettings(includeNms),
  });
}

export function analyzeCalculatorText(text: string): CalculatorResult {
  const parse = parseCalculatorTable(text);
  const valid = parse.summary.validRespondents;
  if (valid.length === 0) {
    return {
      parse,
      vanWestendorp: null,
      nms: null,
      bootstrap: null,
      outlierFlags: 0,
      lowSampleWarning: null,
    };
  }
  const vanWestendorp = analyzeVanWestendorp(valid, { convention: "original", crossingPick: "median" });
  const nms = parse.hasNms ? analyzeNms(valid, { weights: NMS_DEFAULT_WEIGHTS }) : null;
  const outliers = flagVwOutliers(valid);
  const seed = seedFromCanonical(calculatorCanonicalSnapshot(valid, Boolean(nms)));
  const bootstrap =
    valid.length < 15
      ? null
      : bootstrapAnalysis({
          vw: valid,
          seed,
          replicates: 1000,
          level: 0.9,
          convention: "original",
          crossingPick: "median",
          nmsWeights: NMS_DEFAULT_WEIGHTS,
          includeNms: Boolean(nms),
        });
  const lowSampleWarning =
    valid.length < 15
      ? `Too few respondents for reliable estimates (N = ${valid.length})`
      : valid.length < 30
        ? `Small group (N = ${valid.length}): interpret with care.`
        : null;
  return {
    parse,
    vanWestendorp,
    nms,
    bootstrap,
    outlierFlags: outliers.flagged,
    lowSampleWarning,
  };
}

export function calculatorResultsCsv(result: CalculatorResult): string {
  const lines = ["metric,value,ci_low,ci_high"];
  const vw = result.vanWestendorp;
  const boot = result.bootstrap;
  const add = (metric: string, value: number | null, low?: number | null, high?: number | null) => {
    lines.push([metric, value ?? "", low ?? "", high ?? ""].join(","));
  };
  if (vw) {
    add("pmc", vw.pmc.value, boot?.pmc.low, boot?.pmc.high);
    add("pme", vw.pme.value, boot?.pme.low, boot?.pme.high);
    add("opp", vw.opp.value, boot?.opp.low, boot?.opp.high);
    add("idp", vw.idp.value, boot?.idp.low, boot?.idp.high);
  }
  if (result.nms) {
    add("nms_optimal_trial_price", result.nms.optimalTrialPrice, boot?.nmsOptimalTrialPrice.low, boot?.nmsOptimalTrialPrice.high);
    add("nms_optimal_revenue_price", result.nms.optimalRevenuePrice, boot?.nmsOptimalRevenuePrice.low, boot?.nmsOptimalRevenuePrice.high);
  }
  return lines.join("\n");
}
