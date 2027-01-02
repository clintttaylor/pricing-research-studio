import {
  BIMODAL_GAP_FRACTION,
  BIMODAL_SIDE_FRACTION,
  DEFAULT_BOOTSTRAP_REPLICATES,
  UNDEFINED_REPLICATE_LIMIT,
} from "./constants";
import { analyzeGaborGranger, snapGgIntervalToLadder } from "./gabor-granger";
import { analyzeNmsPeaks, prepareNms } from "./nms";
import { mulberry32, percentileType7 } from "./stats";
import type {
  BootstrapResult,
  ConfidenceInterval,
  CurveConvention,
  CrossingPick,
  GgRespondent,
  NmsWeights,
  ValidVwRespondent,
} from "./types";
import { analyzeVanWestendorpPeaks, prepareVanWestendorp } from "./van-westendorp";

function emptyInterval(level: 0.9 | 0.95, replicates: number, note: string | null): ConfidenceInterval {
  return {
    low: null,
    high: null,
    level,
    replicates,
    undefinedReplicates: replicates,
    suppressed: true,
    note,
  };
}

export function snapGgConfidenceInterval(
  interval: ConfidenceInterval,
  ladder: number[],
): ConfidenceInterval {
  if (interval.suppressed || interval.low === null || interval.high === null || ladder.length === 0) {
    return interval;
  }
  const snapped = snapGgIntervalToLadder(interval.low, interval.high, ladder);
  return { ...interval, low: snapped.low, high: snapped.high };
}

export function percentileInterval(
  values: Array<number | null>,
  level: 0.9 | 0.95,
  replicates: number,
): ConfidenceInterval {
  const defined = values.filter((value): value is number => value !== null && Number.isFinite(value));
  const undefinedReplicates = replicates - defined.length;
  if (defined.length === 0 || undefinedReplicates / replicates > UNDEFINED_REPLICATE_LIMIT) {
    return {
      low: null,
      high: null,
      level,
      replicates,
      undefinedReplicates,
      suppressed: true,
      note: "Confidence range not reliable for this metric.",
    };
  }
  const sorted = [...defined].sort((a, b) => a - b);
  const alpha = (1 - level) / 2;
  return {
    low: percentileType7(sorted, alpha),
    high: percentileType7(sorted, 1 - alpha),
    level,
    replicates,
    undefinedReplicates,
    suppressed: false,
    note: null,
  };
}

export function detectBimodalRevenue(
  values: Array<number | null>,
  pointEstimate: number | null,
): string | null {
  if (pointEstimate === null || pointEstimate === 0) return null;
  const defined = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (defined.length < 10) return null;
  const sorted = [...defined].sort((a, b) => a - b);
  const gapThreshold = Math.abs(pointEstimate) * BIMODAL_GAP_FRACTION;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const gap = sorted[i + 1] - sorted[i];
    if (gap <= gapThreshold) continue;
    const left = i + 1;
    const right = sorted.length - left;
    if (left / sorted.length >= BIMODAL_SIDE_FRACTION && right / sorted.length >= BIMODAL_SIDE_FRACTION) {
      return "Two price levels perform similarly on revenue.";
    }
  }
  return null;
}

function drawMultiplicity(n: number, random: () => number, buf: Int32Array): Int32Array {
  buf.fill(0);
  for (let i = 0; i < n; i += 1) {
    const index = Math.min(n - 1, Math.floor(random() * n));
    buf[index] += 1;
  }
  return buf;
}

export function bootstrapAnalysis(input: {
  vw?: ValidVwRespondent[];
  gg?: GgRespondent[];
  ladder?: number[];
  seed: number;
  replicates?: number;
  level?: 0.9 | 0.95;
  convention?: CurveConvention;
  crossingPick?: CrossingPick;
  nmsWeights?: NmsWeights;
  includeNms?: boolean;
  ggSmooth?: boolean;
}): BootstrapResult {
  const replicates = input.replicates ?? DEFAULT_BOOTSTRAP_REPLICATES;
  const level = input.level ?? 0.9;
  const random = mulberry32(input.seed);
  const vw = input.vw ?? [];
  const gg = input.gg ?? [];
  const preparedVw = vw.length > 0 ? prepareVanWestendorp(vw) : null;
  const preparedNms =
    input.includeNms && vw.length > 0 && input.nmsWeights
      ? prepareNms(vw, input.nmsWeights)
      : null;

  const pmc: Array<number | null> = [];
  const pme: Array<number | null> = [];
  const opp: Array<number | null> = [];
  const idp: Array<number | null> = [];
  const trial: Array<number | null> = [];
  const revenue: Array<number | null> = [];
  const ggPeak: Array<number | null> = [];

  const sharedN = vw.length > 0 ? vw.length : gg.length;
  const multiplicityBuf = new Int32Array(Math.max(sharedN, 1));
  const scratchBuf = new Int32Array(Math.max(vw.length, gg.length, 1));

  for (let b = 0; b < replicates; b += 1) {
    const multiplicity = sharedN > 0 ? drawMultiplicity(sharedN, random, multiplicityBuf) : multiplicityBuf;

    if (preparedVw) {
      const vwMultiplicity = vw.length === sharedN ? multiplicity : drawMultiplicity(vw.length, random, scratchBuf);
      const vwResult = analyzeVanWestendorpPeaks(preparedVw, vwMultiplicity, {
        convention: input.convention,
        crossingPick: input.crossingPick,
      });
      pmc.push(vwResult.pmc);
      pme.push(vwResult.pme);
      opp.push(vwResult.opp);
      idp.push(vwResult.idp);
      if (preparedNms && input.nmsWeights) {
        const nms = analyzeNmsPeaks(preparedNms, vwMultiplicity);
        trial.push(nms.optimalTrialPrice);
        revenue.push(nms.optimalRevenuePrice);
      } else {
        trial.push(null);
        revenue.push(null);
      }
    } else {
      pmc.push(null);
      pme.push(null);
      opp.push(null);
      idp.push(null);
      trial.push(null);
      revenue.push(null);
    }

    if (gg.length > 0 && input.ladder) {
      const ggMultiplicity =
        gg.length === sharedN && vw.length === gg.length
          ? multiplicity
          : vw.length === 0
            ? multiplicity
            : drawMultiplicity(gg.length, random, scratchBuf);
      const ggResult = analyzeGaborGranger(gg, input.ladder, {
        smooth: input.ggSmooth,
        multiplicity: ggMultiplicity,
      });
      ggPeak.push(ggResult.revenueMaximizingPrice);
    } else {
      ggPeak.push(null);
    }
  }

  const nmsPoint = revenue.find((value) => value !== null) ?? null;

  return {
    seed: input.seed,
    generator: "mulberry32",
    replicates,
    level,
    pmc: vw.length ? percentileInterval(pmc, level, replicates) : emptyInterval(level, replicates, null),
    pme: vw.length ? percentileInterval(pme, level, replicates) : emptyInterval(level, replicates, null),
    opp: vw.length ? percentileInterval(opp, level, replicates) : emptyInterval(level, replicates, null),
    idp: vw.length ? percentileInterval(idp, level, replicates) : emptyInterval(level, replicates, null),
    nmsOptimalTrialPrice: input.includeNms
      ? percentileInterval(trial, level, replicates)
      : emptyInterval(level, replicates, null),
    nmsOptimalRevenuePrice: input.includeNms
      ? percentileInterval(revenue, level, replicates)
      : emptyInterval(level, replicates, null),
    ggRevenueMaximizingPrice: gg.length
      ? snapGgConfidenceInterval(percentileInterval(ggPeak, level, replicates), input.ladder ?? [])
      : emptyInterval(level, replicates, null),
    bimodalRevenueNote: detectBimodalRevenue(revenue, nmsPoint),
  };
}
