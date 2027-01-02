import {
  NMS_DEFAULT_WEIGHTS,
  NMS_OPINIONX_WEIGHTS,
  NMS_TOP_WEIGHTED,
  REVENUE_PLATEAU_FRACTION,
} from "./constants";
import type { NmsResult, NmsWeightPreset, NmsWeights, ValidVwRespondent } from "./types";

export function weightsForPreset(preset: NmsWeightPreset, custom?: NmsWeights): NmsWeights {
  if (preset === "opinionx") return NMS_OPINIONX_WEIGHTS;
  if (preset === "top_weighted") return NMS_TOP_WEIGHTED;
  if (preset === "custom" && custom) return custom;
  return NMS_DEFAULT_WEIGHTS;
}

export function validateCustomWeights(weights: NmsWeights): string | null {
  const values = [
    weights.definitely,
    weights.probably,
    weights.might,
    weights.probablyNot,
    weights.definitelyNot,
  ];
  if (values.some((value) => value < 0 || value > 1 || !Number.isFinite(value))) {
    return "Custom weights must be between 0 and 1.";
  }
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] > values[i - 1]) {
      return "Custom weights must be non-increasing from Definitely to Definitely not.";
    }
  }
  return null;
}

export function intentWeight(intent: number, weights: NmsWeights): number | null {
  if (intent === 1) return weights.definitely;
  if (intent === 2) return weights.probably;
  if (intent === 3) return weights.might;
  if (intent === 4) return weights.probablyNot;
  if (intent === 5) return weights.definitelyNot;
  return null;
}

export function respondentTrialProbability(
  price: number,
  row: Pick<ValidVwRespondent, "tooCheap" | "bargain" | "expensive" | "tooExpensive">,
  wB: number,
  wE: number,
): number {
  const a = row.tooCheap;
  const b = row.bargain;
  const c = row.expensive;
  const e = row.tooExpensive;
  if (price < a) return 0;
  if (b === c && price === b) return (wB + wE) / 2;
  if (price >= e) return 0;
  if (price <= a) return a === b ? wB : 0;
  if (price <= b) {
    if (b === a) return wB;
    return (wB * (price - a)) / (b - a);
  }
  if (price <= c) {
    if (c === b) return (wB + wE) / 2;
    return wB + ((wE - wB) * (price - b)) / (c - b);
  }
  if (e === c) return 0;
  return (wE * (e - price)) / (e - c);
}

function leftLimitAt(
  price: number,
  row: Pick<ValidVwRespondent, "tooCheap" | "bargain" | "expensive" | "tooExpensive">,
  wB: number,
  wE: number,
): number {
  const a = row.tooCheap;
  const b = row.bargain;
  const c = row.expensive;
  const e = row.tooExpensive;
  if (price <= a) return 0;
  if (price < b) {
    if (b === a) return wB;
    return (wB * (price - a)) / (b - a);
  }
  if (price === b) return a === b ? 0 : wB;
  if (price < c) {
    if (c === b) return (wB + wE) / 2;
    return wB + ((wE - wB) * (price - b)) / (c - b);
  }
  if (price === c) return b === c ? wB : wE;
  if (price < e) {
    if (e === c) return 0;
    return (wE * (e - price)) / (e - c);
  }
  return 0;
}

function rightLimitAt(
  price: number,
  row: Pick<ValidVwRespondent, "tooCheap" | "bargain" | "expensive" | "tooExpensive">,
  wB: number,
  wE: number,
): number {
  const a = row.tooCheap;
  const b = row.bargain;
  const c = row.expensive;
  const e = row.tooExpensive;
  if (price < a) return 0;
  if (price === a) {
    if (a === b && b === c) return wE;
    if (a === b) return wB;
    return 0;
  }
  if (price < b) {
    if (b === a) return wB;
    return (wB * (price - a)) / (b - a);
  }
  if (price === b) return b === c ? wE : wB;
  if (price < c) {
    if (c === b) return wE;
    return wB + ((wE - wB) * (price - b)) / (c - b);
  }
  if (price === c) return c === e ? 0 : wE;
  if (price < e) {
    if (e === c) return 0;
    return (wE * (e - price)) / (e - c);
  }
  return 0;
}

interface NmsKnot {
  price: number;
  valueAt: number;
  leftLimit: number;
  rightLimit: number;
  slopeAfter: number;
}

interface NmsPerson {
  index: number;
  tooCheap: number;
  bargain: number;
  expensive: number;
  tooExpensive: number;
  wB: number;
  wE: number;
  slopeCheap: number;
  slopeMid: number;
  slopeExp: number;
  knots: NmsKnot[];
}

export interface PreparedNms {
  people: NmsPerson[];
  eventPrice: Float64Array;
  eventPerson: Int32Array;
  eventKnot: Int32Array;
  eventKind: Uint8Array;
  eventCount: number;
  hasTies: boolean;
  excludedMissingNms: number;
  intentHigherAtExpensive: number;
  sourceCount: number;
}

function uniquePrices(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const value of sorted) {
    if (out.length === 0 || out[out.length - 1] !== value) out.push(value);
  }
  return out;
}

function buildKnots(
  person: Pick<NmsPerson, "tooCheap" | "bargain" | "expensive" | "tooExpensive" | "wB" | "wE">,
): NmsKnot[] {
  const prices = uniquePrices([person.tooCheap, person.bargain, person.expensive, person.tooExpensive]);
  const knots = prices.map((price) => ({
    price,
    valueAt: respondentTrialProbability(price, person, person.wB, person.wE),
    leftLimit: leftLimitAt(price, person, person.wB, person.wE),
    rightLimit: rightLimitAt(price, person, person.wB, person.wE),
    slopeAfter: 0,
  }));
  for (let i = 0; i < knots.length - 1; i += 1) {
    const dt = knots[i + 1].price - knots[i].price;
    knots[i].slopeAfter = dt === 0 ? 0 : (knots[i + 1].leftLimit - knots[i].rightLimit) / dt;
  }
  return knots;
}

export function prepareNms(
  respondents: ValidVwRespondent[],
  weights: NmsWeights,
): PreparedNms {
  const people: NmsPerson[] = [];
  let excludedMissingNms = 0;
  let intentHigherAtExpensive = 0;
  let hasTies = false;
  respondents.forEach((row, index) => {
    const bargainIntent = row.nmsBargainIntent;
    const expensiveIntent = row.nmsExpensiveIntent;
    if (
      bargainIntent == null ||
      expensiveIntent == null ||
      intentWeight(bargainIntent, weights) === null ||
      intentWeight(expensiveIntent, weights) === null
    ) {
      excludedMissingNms += 1;
      return;
    }
    if (expensiveIntent < bargainIntent) {
      intentHigherAtExpensive += 1;
    }
    const wB = intentWeight(bargainIntent, weights) as number;
    const wE = intentWeight(expensiveIntent, weights) as number;
    const ordered =
      row.tooCheap < row.bargain && row.bargain < row.expensive && row.expensive < row.tooExpensive;
    if (!ordered) hasTies = true;
    const base = {
      tooCheap: row.tooCheap,
      bargain: row.bargain,
      expensive: row.expensive,
      tooExpensive: row.tooExpensive,
      wB,
      wE,
    };
    people.push({
      index,
      ...base,
      slopeCheap: ordered ? wB / (row.bargain - row.tooCheap) : 0,
      slopeMid: ordered ? (wE - wB) / (row.expensive - row.bargain) : 0,
      slopeExp: ordered ? -wE / (row.tooExpensive - row.expensive) : 0,
      knots: [],
    });
  });
  if (hasTies) {
    for (const person of people) {
      person.knots = buildKnots(person);
    }
  }

  const packed: Array<{ price: number; person: number; knot: number; kind: number }> = [];
  people.forEach((person, personIndex) => {
    if (hasTies) {
      person.knots.forEach((knot, knotIndex) => {
        packed.push({ price: knot.price, person: personIndex, knot: knotIndex, kind: knotIndex });
      });
    } else {
      packed.push({ price: person.tooCheap, person: personIndex, knot: 0, kind: 0 });
      packed.push({ price: person.bargain, person: personIndex, knot: 1, kind: 1 });
      packed.push({ price: person.expensive, person: personIndex, knot: 2, kind: 2 });
      packed.push({ price: person.tooExpensive, person: personIndex, knot: 3, kind: 3 });
    }
  });
  packed.sort((a, b) => a.price - b.price || a.kind - b.kind || a.person - b.person);
  const eventCount = packed.length;
  const eventPrice = new Float64Array(eventCount);
  const eventPerson = new Int32Array(eventCount);
  const eventKnot = new Int32Array(eventCount);
  const eventKind = new Uint8Array(eventCount);
  for (let i = 0; i < eventCount; i += 1) {
    eventPrice[i] = packed[i].price;
    eventPerson[i] = packed[i].person;
    eventKnot[i] = packed[i].knot;
    eventKind[i] = packed[i].kind;
  }

  return {
    people,
    eventPrice,
    eventPerson,
    eventKnot,
    eventKind,
    eventCount,
    hasTies,
    excludedMissingNms,
    intentHigherAtExpensive,
    sourceCount: respondents.length,
  };
}

function revenueAt(price: number, trial: number): number {
  return price * trial;
}

interface SweepState {
  n: number;
  denom: number;
  breakpoints: number[];
  trial: number[];
  outgoingTrial: number[];
  incomingTrial: number[];
  revenue: number[];
  optimalTrialPrice: number | null;
  optimalRevenuePrice: number | null;
  peakRevenue: number;
}

function sweepNmsOrdered(prepared: PreparedNms, multiplicity?: ArrayLike<number>): SweepState {
  const weightOf = (sourceIndex: number) => (multiplicity ? multiplicity[sourceIndex] : 1);
  let n = 0;
  for (const person of prepared.people) n += weightOf(person.index);
  const denom = n === 0 ? 1 : n;
  const breakpoints: number[] = [];
  const trial: number[] = [];
  const revenue: number[] = [];
  let currentTrialSum = 0;
  let currentSlopeSum = 0;
  let cursor = 0;
  let lastPrice: number | null = null;
  let prevPrice = 0;
  let prevTrial = 0;
  let hasPrev = false;
  let optimalTrialPrice: number | null = null;
  let maxTrial = -Infinity;
  let optimalRevenuePrice: number | null = null;
  let peakRevenue = -Infinity;

  const considerTrial = (price: number, trialShare: number) => {
    if (trialShare > maxTrial + 1e-15) {
      maxTrial = trialShare;
      optimalTrialPrice = price;
    }
  };
  const considerRevenue = (price: number, value: number) => {
    if (value > peakRevenue + 1e-15) {
      peakRevenue = value;
      optimalRevenuePrice = price;
    } else if (
      Math.abs(value - peakRevenue) <= 1e-15 &&
      (optimalRevenuePrice === null || price < optimalRevenuePrice)
    ) {
      optimalRevenuePrice = price;
    }
  };

  while (cursor < prepared.eventCount) {
    const price = prepared.eventPrice[cursor];
    if (lastPrice !== null && price > lastPrice) {
      currentTrialSum += currentSlopeSum * (price - lastPrice);
    }
    let touched = 0;
    while (cursor < prepared.eventCount && prepared.eventPrice[cursor] === price) {
      const person = prepared.people[prepared.eventPerson[cursor]];
      const kind = prepared.eventKind[cursor];
      const w = weightOf(person.index);
      if (w !== 0) {
        touched += w;
        if (kind === 0) currentSlopeSum += person.slopeCheap * w;
        else if (kind === 1) currentSlopeSum += (person.slopeMid - person.slopeCheap) * w;
        else if (kind === 2) currentSlopeSum += (person.slopeExp - person.slopeMid) * w;
        else currentSlopeSum -= person.slopeExp * w;
      }
      cursor += 1;
    }
    if (touched === 0 && lastPrice !== null) {
      lastPrice = price;
      continue;
    }
    const trialShare = currentTrialSum / denom;
    breakpoints.push(price);
    trial.push(trialShare);
    revenue.push(price * trialShare);
    considerTrial(price, trialShare);
    considerRevenue(price, price * trialShare);
    if (hasPrev) {
      const slope = (trialShare - prevTrial) / (price - prevPrice);
      if (slope < 0) {
        const intercept = prevTrial - slope * prevPrice;
        const vertex = -intercept / (2 * slope);
        if (vertex > prevPrice && vertex < price) {
          considerRevenue(vertex, vertex * ((slope * vertex + intercept) / 1));
        }
      }
    }
    prevPrice = price;
    prevTrial = trialShare;
    hasPrev = true;
    lastPrice = price;
  }

  return {
    n,
    denom,
    breakpoints,
    trial,
    outgoingTrial: trial,
    incomingTrial: trial,
    revenue,
    optimalTrialPrice,
    optimalRevenuePrice,
    peakRevenue,
  };
}

function sweepNms(prepared: PreparedNms, multiplicity?: ArrayLike<number>): SweepState {
  if (!prepared.hasTies) return sweepNmsOrdered(prepared, multiplicity);
  const weightOf = (sourceIndex: number) => (multiplicity ? multiplicity[sourceIndex] : 1);
  let n = 0;
  for (const person of prepared.people) n += weightOf(person.index);
  const denom = n === 0 ? 1 : n;
  const prevSlope = new Float64Array(prepared.people.length);
  const breakpoints: number[] = [];
  const trial: number[] = [];
  const outgoingTrial: number[] = [];
  const incomingTrialSeries: number[] = [];
  const revenue: number[] = [];

  let trialSum = 0;
  let slopeSum = 0;
  let lastPrice: number | null = null;
  let prevPrice = 0;
  let prevOutgoingTrial = 0;
  let hasPrev = false;
  let optimalTrialPrice: number | null = null;
  let maxTrial = -Infinity;
  let optimalRevenuePrice: number | null = null;
  let peakRevenue = -Infinity;

  const considerTrial = (price: number, trialShare: number) => {
    if (trialShare > maxTrial + 1e-15) {
      maxTrial = trialShare;
      optimalTrialPrice = price;
    }
  };
  const considerRevenue = (price: number, value: number) => {
    if (value > peakRevenue + 1e-15) {
      peakRevenue = value;
      optimalRevenuePrice = price;
    } else if (
      Math.abs(value - peakRevenue) <= 1e-15 &&
      (optimalRevenuePrice === null || price < optimalRevenuePrice)
    ) {
      optimalRevenuePrice = price;
    }
  };

  let cursor = 0;
  while (cursor < prepared.eventCount) {
    const price = prepared.eventPrice[cursor];
    if (lastPrice !== null && price > lastPrice) {
      trialSum += slopeSum * (price - lastPrice);
    }
    const incomingTrial = trialSum / denom;

    const atPrice: Array<{ personIndex: number; knotIndex: number; weight: number }> = [];
    let touched = 0;
    while (cursor < prepared.eventCount && prepared.eventPrice[cursor] === price) {
      const personIndex = prepared.eventPerson[cursor];
      const person = prepared.people[personIndex];
      const weight = weightOf(person.index);
      if (weight !== 0) {
        touched += weight;
        atPrice.push({ personIndex, knotIndex: prepared.eventKnot[cursor], weight });
      }
      cursor += 1;
    }
    if (touched === 0 && lastPrice !== null) {
      lastPrice = price;
      continue;
    }

    for (const event of atPrice) {
      const knot = prepared.people[event.personIndex].knots[event.knotIndex];
      trialSum += (knot.valueAt - knot.leftLimit) * event.weight;
    }

    const trialShare = trialSum / denom;
    breakpoints.push(price);
    trial.push(trialShare);
    incomingTrialSeries.push(incomingTrial);
    revenue.push(revenueAt(price, trialShare));
    considerTrial(price, trialShare);
    considerRevenue(price, price * trialShare);
    if (hasPrev && price > prevPrice) {
      const slope = (incomingTrial - prevOutgoingTrial) / (price - prevPrice);
      if (slope < 0) {
        const intercept = prevOutgoingTrial - slope * prevPrice;
        const vertex = -intercept / (2 * slope);
        if (vertex > prevPrice && vertex < price) {
          considerRevenue(vertex, vertex * (slope * vertex + intercept));
        }
      }
    }

    for (const event of atPrice) {
      const knot = prepared.people[event.personIndex].knots[event.knotIndex];
      trialSum += (knot.rightLimit - knot.valueAt) * event.weight;
      slopeSum += (knot.slopeAfter - prevSlope[event.personIndex]) * event.weight;
      prevSlope[event.personIndex] = knot.slopeAfter;
    }

    prevPrice = price;
    prevOutgoingTrial = trialSum / denom;
    outgoingTrial.push(prevOutgoingTrial);
    hasPrev = true;
    lastPrice = price;
  }

  return {
    n,
    denom,
    breakpoints,
    trial,
    outgoingTrial,
    incomingTrial: incomingTrialSeries,
    revenue,
    optimalTrialPrice,
    optimalRevenuePrice,
    peakRevenue,
  };
}

function analyzeNmsPeaksOrdered(
  prepared: PreparedNms,
  multiplicity?: ArrayLike<number>,
): { n: number; optimalTrialPrice: number | null; optimalRevenuePrice: number | null } {
  const weightOf = (sourceIndex: number) => (multiplicity ? multiplicity[sourceIndex] : 1);
  let n = 0;
  for (const person of prepared.people) n += weightOf(person.index);
  if (n === 0) return { n: 0, optimalTrialPrice: null, optimalRevenuePrice: null };
  const denom = n;

  let currentTrialSum = 0;
  let currentSlopeSum = 0;
  let cursor = 0;
  let lastPrice: number | null = null;
  let prevPrice = 0;
  let prevTrialSum = 0;
  let hasPrev = false;
  let optimalTrialPrice: number | null = null;
  let maxTrial = -Infinity;
  let optimalRevenuePrice: number | null = null;
  let peakRevenue = -Infinity;

  while (cursor < prepared.eventCount) {
    const price = prepared.eventPrice[cursor];
    if (lastPrice !== null && price > lastPrice) {
      currentTrialSum += currentSlopeSum * (price - lastPrice);
    }
    let touched = 0;
    while (cursor < prepared.eventCount && prepared.eventPrice[cursor] === price) {
      const person = prepared.people[prepared.eventPerson[cursor]];
      const kind = prepared.eventKind[cursor];
      const w = weightOf(person.index);
      if (w !== 0) {
        touched += w;
        if (kind === 0) currentSlopeSum += person.slopeCheap * w;
        else if (kind === 1) currentSlopeSum += (person.slopeMid - person.slopeCheap) * w;
        else if (kind === 2) currentSlopeSum += (person.slopeExp - person.slopeMid) * w;
        else currentSlopeSum -= person.slopeExp * w;
      }
      cursor += 1;
    }
    if (touched === 0 && lastPrice !== null) {
      lastPrice = price;
      continue;
    }
    const trialShare = currentTrialSum / denom;
    if (trialShare > maxTrial + 1e-15) {
      maxTrial = trialShare;
      optimalTrialPrice = price;
    }
    const revenue = price * trialShare;
    if (revenue > peakRevenue + 1e-15) {
      peakRevenue = revenue;
      optimalRevenuePrice = price;
    } else if (
      Math.abs(revenue - peakRevenue) <= 1e-15 &&
      (optimalRevenuePrice === null || price < optimalRevenuePrice)
    ) {
      optimalRevenuePrice = price;
    }
    if (hasPrev) {
      const slope = (currentTrialSum - prevTrialSum) / (price - prevPrice);
      if (slope < 0) {
        const intercept = prevTrialSum - slope * prevPrice;
        const vertex = -intercept / (2 * slope);
        if (vertex > prevPrice && vertex < price) {
          const vertexRevenue = vertex * ((slope * vertex + intercept) / denom);
          if (vertexRevenue > peakRevenue + 1e-15) {
            peakRevenue = vertexRevenue;
            optimalRevenuePrice = vertex;
          } else if (
            Math.abs(vertexRevenue - peakRevenue) <= 1e-15 &&
            (optimalRevenuePrice === null || vertex < optimalRevenuePrice)
          ) {
            optimalRevenuePrice = vertex;
          }
        }
      }
    }
    prevPrice = price;
    prevTrialSum = currentTrialSum;
    hasPrev = true;
    lastPrice = price;
  }

  return { n, optimalTrialPrice, optimalRevenuePrice };
}

export function analyzeNmsPeaks(
  prepared: PreparedNms,
  multiplicity?: ArrayLike<number>,
): { n: number; optimalTrialPrice: number | null; optimalRevenuePrice: number | null } {
  if (!prepared.hasTies) return analyzeNmsPeaksOrdered(prepared, multiplicity);
  const swept = sweepNms(prepared, multiplicity);
  if (swept.n === 0) return { n: 0, optimalTrialPrice: null, optimalRevenuePrice: null };
  return {
    n: swept.n,
    optimalTrialPrice: swept.optimalTrialPrice,
    optimalRevenuePrice: swept.optimalRevenuePrice,
  };
}

export function analyzeNms(
  respondents: ValidVwRespondent[],
  options: {
    weights?: NmsWeights;
    customWeights?: boolean;
    multiplicity?: ArrayLike<number>;
    prepared?: PreparedNms;
  } = {},
): NmsResult {
  const weights = options.weights ?? NMS_DEFAULT_WEIGHTS;
  const prepared = options.prepared ?? prepareNms(respondents, weights);
  const swept = sweepNms(prepared, options.multiplicity);
  const {
    n,
    breakpoints,
    trial,
    outgoingTrial,
    incomingTrial,
    revenue,
    optimalTrialPrice,
    optimalRevenuePrice,
    peakRevenue,
  } = swept;

  let revenuePlateau: { from: number; to: number } | null = null;
  if (optimalRevenuePrice !== null && peakRevenue > 0) {
    const threshold = peakRevenue * (1 - REVENUE_PLATEAU_FRACTION);
    let from: number | null = null;
    let to: number | null = null;
    const samples: { price: number; revenue: number }[] = [];
    for (let i = 0; i < breakpoints.length; i += 1) {
      samples.push({ price: breakpoints[i], revenue: revenue[i] });
    }
    for (let i = 0; i < breakpoints.length - 1; i += 1) {
      const p0 = breakpoints[i];
      const p1 = breakpoints[i + 1];
      const t0 = outgoingTrial[i];
      const t1 = incomingTrial[i + 1];
      const slope = (t1 - t0) / (p1 - p0);
      const intercept = t0 - slope * p0;
      if (slope < 0) {
        const vertex = -intercept / (2 * slope);
        if (vertex > p0 && vertex < p1) {
          samples.push({
            price: vertex,
            revenue: revenueAt(vertex, slope * vertex + intercept),
          });
        }
      }
    }
    samples.sort((a, b) => a.price - b.price);
    for (const sample of samples) {
      if (sample.revenue >= threshold) {
        if (from === null) from = sample.price;
        to = sample.price;
      }
    }
    if (from !== null && to !== null && to > from) {
      revenuePlateau = { from, to };
    }
  }

  return {
    n,
    weights,
    customWeights: Boolean(options.customWeights),
    breakpoints,
    trial,
    revenue,
    optimalTrialPrice: n === 0 ? null : optimalTrialPrice,
    optimalRevenuePrice: n === 0 ? null : optimalRevenuePrice,
    peakRevenue: n === 0 || peakRevenue === -Infinity ? null : peakRevenue,
    revenuePlateau,
    excludedMissingNms: prepared.excludedMissingNms,
    intentHigherAtExpensive: prepared.intentHigherAtExpensive,
  };
}

export function nmsChartGrid(respondents: ValidVwRespondent[], extraPrices: number[] = []): number[] {
  if (respondents.length === 0) return [...extraPrices];
  let min = Infinity;
  let max = -Infinity;
  for (const row of respondents) {
    min = Math.min(min, row.tooCheap);
    max = Math.max(max, row.tooExpensive);
  }
  const points: number[] = [];
  for (let i = 0; i < 200; i += 1) {
    points.push(min + ((max - min) * i) / 199);
  }
  return [...new Set([...points, ...extraPrices])].sort((a, b) => a - b);
}
