import { GG_ALL_ZERO_REVENUE_NOTE, REVENUE_PLATEAU_FRACTION } from "./constants";
import type { GaborGrangerResult, GgElasticity, GgRespondent } from "./types";

export function snapGgIntervalToLadder(
  low: number,
  high: number,
  ladder: number[],
): { low: number; high: number } {
  const prices = [...ladder].sort((a, b) => a - b);
  if (prices.length === 0) return { low, high };
  let snappedLow = prices[0];
  for (const price of prices) {
    if (price <= low + 1e-12) snappedLow = price;
  }
  let snappedHigh = prices[prices.length - 1];
  for (let i = prices.length - 1; i >= 0; i -= 1) {
    if (prices[i] + 1e-12 >= high) snappedHigh = prices[i];
  }
  return { low: snappedLow, high: snappedHigh };
}

export function defaultGgLadder(low: number, high: number, count = 7): number[] {
  if (count < 5 || count > 9) {
    throw new Error("Gabor-Granger ladders must contain 5 to 9 prices.");
  }
  if (!(low > 0) || !(high > low)) {
    throw new Error("Ladder bounds must be positive and strictly increasing.");
  }
  const prices: number[] = [];
  for (let i = 0; i < count; i += 1) {
    prices.push(low + ((high - low) * i) / (count - 1));
  }
  return prices;
}

export function middleThirdStartIndices(count: number): number[] {
  const first = Math.floor(count / 3);
  const last = Math.ceil((2 * count) / 3) - 1;
  const indices: number[] = [];
  for (let i = first; i <= last; i += 1) indices.push(i + 1);
  return indices;
}

export function pickStaircaseStart(count: number, random: () => number): number {
  const choices = middleThirdStartIndices(count);
  const pick = Math.min(choices.length - 1, Math.floor(random() * choices.length));
  return choices[pick];
}

export interface StaircaseState {
  ladder: number[];
  lo: number;
  hi: number;
  current: number;
  startIndex: number;
  done: boolean;
  questionsAsked: number;
}

export function startStaircase(ladder: number[], random: () => number): StaircaseState {
  const startIndex = pickStaircaseStart(ladder.length, random);
  return {
    ladder,
    lo: 0,
    hi: ladder.length + 1,
    current: startIndex,
    startIndex,
    done: false,
    questionsAsked: 0,
  };
}

export function answerStaircase(state: StaircaseState, yes: boolean): StaircaseState {
  if (state.done) return state;
  const next = { ...state, questionsAsked: state.questionsAsked + 1 };
  if (yes) next.lo = state.current;
  else next.hi = state.current;
  if (next.hi === next.lo + 1) {
    next.done = true;
    return next;
  }
  next.current = yes
    ? Math.floor((state.current + next.hi) / 2)
    : Math.floor((next.lo + state.current) / 2);
  if (next.current === state.current) {
    next.current = yes ? state.current + 1 : state.current - 1;
  }
  return next;
}

export function simulateStaircase(
  ladder: number[],
  willingnessToPay: number,
  random: () => number,
): { maxAcceptedIndex: number; startIndex: number; questionsAsked: number } {
  let state = startStaircase(ladder, random);
  while (!state.done) {
    const price = ladder[state.current - 1];
    state = answerStaircase(state, willingnessToPay >= price);
  }
  return {
    maxAcceptedIndex: state.lo,
    startIndex: state.startIndex,
    questionsAsked: state.questionsAsked,
  };
}

export function isotonicNonIncreasing(values: number[]): number[] {
  const n = values.length;
  const level = [...values];
  const weight = Array(n).fill(1);
  const start = Array.from({ length: n }, (_, i) => i);
  let blocks = n;

  const merge = (i: number) => {
    const w = weight[i] + weight[i + 1];
    level[i] = (level[i] * weight[i] + level[i + 1] * weight[i + 1]) / w;
    weight[i] = w;
    for (let j = i + 1; j < blocks - 1; j += 1) {
      level[j] = level[j + 1];
      weight[j] = weight[j + 1];
      start[j] = start[j + 1];
    }
    blocks -= 1;
  };

  let i = 0;
  while (i < blocks - 1) {
    if (level[i] < level[i + 1]) {
      merge(i);
      if (i > 0) i -= 1;
    } else {
      i += 1;
    }
  }

  const out = Array(n).fill(0);
  for (let b = 0; b < blocks; b += 1) {
    const from = start[b];
    const to = b === blocks - 1 ? n : start[b + 1];
    for (let j = from; j < to; j += 1) out[j] = level[b];
  }
  return out;
}

function elasticityLabel(value: number | null): GgElasticity["label"] {
  if (value === null) return "n/a";
  const abs = Math.abs(value);
  if (abs > 1) return "Elastic";
  if (abs < 1) return "Inelastic";
  return "Unit elastic";
}

export function analyzeGaborGranger(
  respondents: GgRespondent[],
  ladder: number[],
  options: { smooth?: boolean; multiplicity?: ArrayLike<number> } = {},
): GaborGrangerResult {
  const k = ladder.length;
  const counts = Array(k).fill(0);
  let n = 0;
  respondents.forEach((row, index) => {
    const w = options.multiplicity ? options.multiplicity[index] : 1;
    if (w === 0) return;
    n += w;
    for (let j = 1; j <= k; j += 1) {
      if (row.maxAcceptedIndex >= j) counts[j - 1] += w;
    }
  });
  const demand = counts.map((count) => (n === 0 ? 0 : count / n));
  const smoothedDemand = options.smooth ? isotonicNonIncreasing(demand) : null;
  const used = smoothedDemand ?? demand;
  const revenue = used.map((share, index) => ladder[index] * share);

  let peakRevenue = -Infinity;
  let revenueMaximizingPrice: number | null = null;
  revenue.forEach((value, index) => {
    if (value > peakRevenue + 1e-15) {
      peakRevenue = value;
      revenueMaximizingPrice = ladder[index];
    }
  });

  const allZeroRevenue = n > 0 && revenue.every((value) => value === 0);
  if (allZeroRevenue) {
    revenueMaximizingPrice = null;
    peakRevenue = 0;
  }

  const revenuePlateauPrices =
    peakRevenue > 0
      ? ladder.filter((_, index) => revenue[index] >= peakRevenue * (1 - REVENUE_PLATEAU_FRACTION))
      : [];

  const elasticity: GgElasticity[] = [];
  for (let j = 0; j < k - 1; j += 1) {
    const d0 = used[j];
    const d1 = used[j + 1];
    const p0 = ladder[j];
    const p1 = ladder[j + 1];
    if (d0 + d1 === 0) {
      elasticity.push({ fromPrice: p0, toPrice: p1, value: null, label: "n/a" });
      continue;
    }
    const value =
      ((d1 - d0) / ((d1 + d0) / 2)) / ((p1 - p0) / ((p1 + p0) / 2));
    elasticity.push({
      fromPrice: p0,
      toPrice: p1,
      value,
      label: elasticityLabel(value),
    });
  }

  let edgeOfRangeWarning: string | null = null;
  if (
    !allZeroRevenue &&
    revenueMaximizingPrice !== null &&
    (revenueMaximizingPrice === ladder[0] || revenueMaximizingPrice === ladder[k - 1])
  ) {
    edgeOfRangeWarning =
      "Revenue is still rising at the edge of the tested range. Consider testing lower (or higher) prices.";
  }

  return {
    n,
    ladder,
    demand,
    smoothedDemand,
    revenue,
    revenueMaximizingPrice: n === 0 ? null : revenueMaximizingPrice,
    revenueMaximizingPriceNote: allZeroRevenue ? GG_ALL_ZERO_REVENUE_NOTE : null,
    peakRevenue: n === 0 || peakRevenue === -Infinity ? null : peakRevenue,
    revenuePlateauPrices,
    elasticity,
    edgeOfRangeWarning,
    smoothed: Boolean(options.smooth),
  };
}
