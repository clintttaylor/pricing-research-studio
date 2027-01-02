import { EPS } from "./constants";
import { median, nearlyZero, uniqueSorted } from "./stats";
import type {
  CrossingPick,
  CrossingPoint,
  CurveConvention,
  ValidVwRespondent,
  VanWestendorpResult,
} from "./types";

interface CurveSet {
  tooCheap: number[];
  notCheap: number[];
  notExpensive: number[];
  tooExpensive: number[];
  bargain: number[];
  expensive: number[];
}

export function vwGrid(respondents: ValidVwRespondent[]): number[] {
  const prices: number[] = [];
  for (const row of respondents) {
    prices.push(row.tooCheap, row.bargain, row.expensive, row.tooExpensive);
  }
  return uniqueSorted(prices);
}

export function evaluateVwCurves(
  respondents: ValidVwRespondent[],
  grid: number[],
  multiplicity?: ArrayLike<number>,
): CurveSet {
  const n = respondents.length;
  const weightAt = (index: number) => (multiplicity ? multiplicity[index] : 1);
  let total = 0;
  if (multiplicity) {
    for (let i = 0; i < n; i += 1) total += multiplicity[i];
  } else {
    total = n;
  }
  const tooCheap: number[] = [];
  const notCheap: number[] = [];
  const notExpensive: number[] = [];
  const tooExpensive: number[] = [];
  const bargain: number[] = [];
  const expensive: number[] = [];

  for (const price of grid) {
    let tcGt = 0;
    let chLe = 0;
    let exGt = 0;
    let teLe = 0;
    let chGt = 0;
    let exLe = 0;
    for (let i = 0; i < n; i += 1) {
      const w = weightAt(i);
      if (w === 0) continue;
      const row = respondents[i];
      if (row.tooCheap > price) tcGt += w;
      if (row.bargain <= price) chLe += w;
      if (row.expensive > price) exGt += w;
      if (row.tooExpensive <= price) teLe += w;
      if (row.bargain > price) chGt += w;
      if (row.expensive <= price) exLe += w;
    }
    const denom = total === 0 ? 1 : total;
    tooCheap.push(tcGt / denom);
    notCheap.push(chLe / denom);
    notExpensive.push(exGt / denom);
    tooExpensive.push(teLe / denom);
    bargain.push(chGt / denom);
    expensive.push(exLe / denom);
  }

  return { tooCheap, notCheap, notExpensive, tooExpensive, bargain, expensive };
}

function pickCrossing(crossings: number[], pick: CrossingPick): number {
  const sorted = [...crossings].sort((a, b) => a - b);
  if (pick === "lowest") return sorted[0];
  if (pick === "highest") return sorted[sorted.length - 1];
  return median(sorted);
}

export function findCrossings(
  grid: number[],
  curveA: number[],
  curveB: number[],
  pick: CrossingPick = "median",
): CrossingPoint {
  if (grid.length === 0) {
    return {
      value: null,
      estimable: false,
      crossingCount: 0,
      crossings: [],
      overlap: null,
      note: "Not enough overlap between these curves to estimate this point.",
    };
  }

  const crossings: number[] = [];
  let overlap: { from: number; to: number } | null = null;
  const diffs = grid.map((_, index) => curveA[index] - curveB[index]);

  const pushCrossing = (price: number) => {
    if (crossings.length === 0 || Math.abs(crossings[crossings.length - 1] - price) > EPS) {
      crossings.push(price);
    }
  };

  let index = 0;
  while (index < grid.length) {
    if (nearlyZero(diffs[index])) {
      let end = index;
      while (end + 1 < grid.length && nearlyZero(diffs[end + 1])) end += 1;
      pushCrossing(grid[index]);
      if (end > index) {
        pushCrossing(grid[end]);
        if (!overlap) overlap = { from: grid[index], to: grid[end] };
        else overlap = { from: overlap.from, to: grid[end] };
      }
      index = end + 1;
      continue;
    }
    if (index + 1 < grid.length && !nearlyZero(diffs[index + 1]) && diffs[index] * diffs[index + 1] < 0) {
      const price =
        grid[index] -
        (diffs[index] * (grid[index + 1] - grid[index])) / (diffs[index + 1] - diffs[index]);
      pushCrossing(price);
    }
    index += 1;
  }

  if (crossings.length === 0) {
    return {
      value: null,
      estimable: false,
      crossingCount: 0,
      crossings: [],
      overlap,
      note: "Not enough overlap between these curves to estimate this point.",
    };
  }

  const value = pickCrossing(crossings, pick);
  let note: string | null = null;
  if (overlap) {
    note = `Curves overlap between ${overlap.from} and ${overlap.to}.`;
  } else if (crossings.length > 1) {
    note = `These curves crossed ${crossings.length} times; the median crossing is shown.`;
  }

  return {
    value,
    estimable: true,
    crossingCount: crossings.length,
    crossings,
    overlap,
    note,
  };
}

export function analyzeVanWestendorp(
  respondents: ValidVwRespondent[],
  options: {
    convention?: CurveConvention;
    crossingPick?: CrossingPick;
    multiplicity?: ArrayLike<number>;
  } = {},
): VanWestendorpResult {
  const convention = options.convention ?? "original";
  const crossingPick = options.crossingPick ?? "median";
  const grid = vwGrid(respondents);
  const curves = evaluateVwCurves(respondents, grid, options.multiplicity);

  const pmcCurves =
    convention === "original"
      ? { a: curves.tooCheap, b: curves.notCheap }
      : { a: curves.tooCheap, b: curves.expensive };
  const pmeCurves =
    convention === "original"
      ? { a: curves.notExpensive, b: curves.tooExpensive }
      : { a: curves.bargain, b: curves.tooExpensive };

  const pmc = findCrossings(grid, pmcCurves.a, pmcCurves.b, crossingPick);
  const pme = findCrossings(grid, pmeCurves.a, pmeCurves.b, crossingPick);
  const opp = findCrossings(grid, curves.tooCheap, curves.tooExpensive, crossingPick);
  const idp =
    convention === "original"
      ? findCrossings(grid, curves.notCheap, curves.notExpensive, crossingPick)
      : findCrossings(grid, curves.bargain, curves.expensive, crossingPick);

  const inverted =
    pmc.estimable && pme.estimable && pmc.value !== null && pme.value !== null && pmc.value >= pme.value;

  return {
    n: options.multiplicity
      ? Array.from(options.multiplicity).reduce((sum, value) => sum + value, 0)
      : respondents.length,
    convention,
    grid,
    curves,
    pmc,
    pme,
    opp,
    idp,
    acceptableRangeInverted: inverted,
    rangeWarning: inverted ? "The acceptable range could not be determined reliably." : null,
  };
}

export interface PreparedVw {
  respondents: ValidVwRespondent[];
  eventPrice: Float64Array;
  eventIndex: Int32Array;
  eventKind: Uint8Array;
  eventCount: number;
  grid: number[];
}

export function prepareVanWestendorp(respondents: ValidVwRespondent[]): PreparedVw {
  const eventCount = respondents.length * 4;
  const packed = new Array<{ price: number; index: number; kind: number }>(eventCount);
  respondents.forEach((row, index) => {
    const base = index * 4;
    packed[base] = { price: row.tooCheap, index, kind: 0 };
    packed[base + 1] = { price: row.bargain, index, kind: 1 };
    packed[base + 2] = { price: row.expensive, index, kind: 2 };
    packed[base + 3] = { price: row.tooExpensive, index, kind: 3 };
  });
  packed.sort((a, b) => a.price - b.price || a.kind - b.kind || a.index - b.index);
  const eventPrice = new Float64Array(eventCount);
  const eventIndex = new Int32Array(eventCount);
  const eventKind = new Uint8Array(eventCount);
  for (let i = 0; i < eventCount; i += 1) {
    eventPrice[i] = packed[i].price;
    eventIndex[i] = packed[i].index;
    eventKind[i] = packed[i].kind;
  }
  return { respondents, eventPrice, eventIndex, eventKind, eventCount, grid: vwGrid(respondents) };
}

export function analyzeVanWestendorpSweep(
  prepared: PreparedVw,
  multiplicity: ArrayLike<number>,
  options: { convention?: CurveConvention; crossingPick?: CrossingPick } = {},
): VanWestendorpResult {
  const { respondents, eventPrice, eventIndex, eventKind, eventCount } = prepared;
  const n = respondents.length;
  let total = 0;
  for (let i = 0; i < n; i += 1) total += multiplicity[i];
  const denom = total === 0 ? 1 : total;

  let tcGt = total;
  let chLe = 0;
  let exGt = total;
  let teLe = 0;
  let chGt = total;
  let exLe = 0;

  const grid: number[] = [];
  const tooCheap: number[] = [];
  const notCheap: number[] = [];
  const notExpensive: number[] = [];
  const tooExpensive: number[] = [];
  const bargain: number[] = [];
  const expensive: number[] = [];

  let cursor = 0;
  while (cursor < eventCount) {
    const price = eventPrice[cursor];
    let priceWeight = 0;
    while (cursor < eventCount && eventPrice[cursor] === price) {
      const w = multiplicity[eventIndex[cursor]];
      const kind = eventKind[cursor];
      if (w !== 0) {
        priceWeight += w;
        if (kind === 0) tcGt -= w;
        else if (kind === 1) {
          chLe += w;
          chGt -= w;
        } else if (kind === 2) {
          exGt -= w;
          exLe += w;
        } else teLe += w;
      }
      cursor += 1;
    }
    if (priceWeight === 0) continue;
    grid.push(price);
    tooCheap.push(tcGt / denom);
    notCheap.push(chLe / denom);
    notExpensive.push(exGt / denom);
    tooExpensive.push(teLe / denom);
    bargain.push(chGt / denom);
    expensive.push(exLe / denom);
  }

  const convention = options.convention ?? "original";
  const crossingPick = options.crossingPick ?? "median";
  const pmc =
    convention === "original"
      ? findCrossings(grid, tooCheap, notCheap, crossingPick)
      : findCrossings(grid, tooCheap, expensive, crossingPick);
  const pme =
    convention === "original"
      ? findCrossings(grid, notExpensive, tooExpensive, crossingPick)
      : findCrossings(grid, bargain, tooExpensive, crossingPick);
  const opp = findCrossings(grid, tooCheap, tooExpensive, crossingPick);
  const idp =
    convention === "original"
      ? findCrossings(grid, notCheap, notExpensive, crossingPick)
      : findCrossings(grid, bargain, expensive, crossingPick);
  const inverted =
    pmc.estimable && pme.estimable && pmc.value !== null && pme.value !== null && pmc.value >= pme.value;

  return {
    n: total,
    convention,
    grid,
    curves: { tooCheap, notCheap, notExpensive, tooExpensive, bargain, expensive },
    pmc,
    pme,
    opp,
    idp,
    acceptableRangeInverted: inverted,
    rangeWarning: inverted ? "The acceptable range could not be determined reliably." : null,
  };
}

function pickFromCrossings(crossings: number[], pick: CrossingPick): number | null {
  if (crossings.length === 0) return null;
  return pickCrossing(crossings, pick);
}

export function analyzeVanWestendorpPeaks(
  prepared: PreparedVw,
  multiplicity: ArrayLike<number>,
  options: { convention?: CurveConvention; crossingPick?: CrossingPick } = {},
): { pmc: number | null; pme: number | null; opp: number | null; idp: number | null } {
  const { respondents, eventPrice, eventIndex, eventKind, eventCount } = prepared;
  const n = respondents.length;
  let total = 0;
  for (let i = 0; i < n; i += 1) total += multiplicity[i];
  const denom = total === 0 ? 1 : total;
  const convention = options.convention ?? "original";
  const crossingPick = options.crossingPick ?? "median";

  let tcGt = total;
  let chLe = 0;
  let exGt = total;
  let teLe = 0;
  let chGt = total;
  let exLe = 0;
  void denom;

  const pmcCross: number[] = [];
  const pmeCross: number[] = [];
  const oppCross: number[] = [];
  const idpCross: number[] = [];
  let pmcZeroStart = Number.NaN;
  let pmeZeroStart = Number.NaN;
  let oppZeroStart = Number.NaN;
  let idpZeroStart = Number.NaN;
  let pmcZeroEnd = Number.NaN;
  let pmeZeroEnd = Number.NaN;
  let oppZeroEnd = Number.NaN;
  let idpZeroEnd = Number.NaN;
  let prevPmc = Number.NaN;
  let prevPme = Number.NaN;
  let prevOpp = Number.NaN;
  let prevIdp = Number.NaN;
  let prevPrice = 0;
  let hasPrev = false;

  const pushCross = (crossings: number[], price: number) => {
    if (crossings.length === 0 || Math.abs(crossings[crossings.length - 1] - price) > EPS) {
      crossings.push(price);
    }
  };

  let cursor = 0;
  while (cursor < eventCount) {
    const price = eventPrice[cursor];
    let priceWeight = 0;
    while (cursor < eventCount && eventPrice[cursor] === price) {
      const w = multiplicity[eventIndex[cursor]];
      const kind = eventKind[cursor];
      if (w !== 0) {
        priceWeight += w;
        if (kind === 0) tcGt -= w;
        else if (kind === 1) {
          chLe += w;
          chGt -= w;
        } else if (kind === 2) {
          exGt -= w;
          exLe += w;
        } else teLe += w;
      }
      cursor += 1;
    }
    if (priceWeight === 0) continue;

    const pmcD = convention === "original" ? tcGt - chLe : tcGt - exLe;
    const pmeD = convention === "original" ? exGt - teLe : chGt - teLe;
    const oppD = tcGt - teLe;
    const idpD = convention === "original" ? chLe - exGt : chGt - exLe;

    if (pmcD === 0) {
      if (Number.isNaN(pmcZeroStart)) {
        pmcZeroStart = price;
        pushCross(pmcCross, price);
      }
      pmcZeroEnd = price;
    } else {
      if (!Number.isNaN(pmcZeroStart)) {
        if (pmcZeroEnd !== pmcZeroStart) pushCross(pmcCross, pmcZeroEnd);
        pmcZeroStart = Number.NaN;
      } else if (hasPrev && prevPmc !== 0 && prevPmc * pmcD < 0) {
        pushCross(pmcCross, prevPrice - (prevPmc * (price - prevPrice)) / (pmcD - prevPmc));
      }
    }

    if (pmeD === 0) {
      if (Number.isNaN(pmeZeroStart)) {
        pmeZeroStart = price;
        pushCross(pmeCross, price);
      }
      pmeZeroEnd = price;
    } else {
      if (!Number.isNaN(pmeZeroStart)) {
        if (pmeZeroEnd !== pmeZeroStart) pushCross(pmeCross, pmeZeroEnd);
        pmeZeroStart = Number.NaN;
      } else if (hasPrev && prevPme !== 0 && prevPme * pmeD < 0) {
        pushCross(pmeCross, prevPrice - (prevPme * (price - prevPrice)) / (pmeD - prevPme));
      }
    }

    if (oppD === 0) {
      if (Number.isNaN(oppZeroStart)) {
        oppZeroStart = price;
        pushCross(oppCross, price);
      }
      oppZeroEnd = price;
    } else {
      if (!Number.isNaN(oppZeroStart)) {
        if (oppZeroEnd !== oppZeroStart) pushCross(oppCross, oppZeroEnd);
        oppZeroStart = Number.NaN;
      } else if (hasPrev && prevOpp !== 0 && prevOpp * oppD < 0) {
        pushCross(oppCross, prevPrice - (prevOpp * (price - prevPrice)) / (oppD - prevOpp));
      }
    }

    if (idpD === 0) {
      if (Number.isNaN(idpZeroStart)) {
        idpZeroStart = price;
        pushCross(idpCross, price);
      }
      idpZeroEnd = price;
    } else {
      if (!Number.isNaN(idpZeroStart)) {
        if (idpZeroEnd !== idpZeroStart) pushCross(idpCross, idpZeroEnd);
        idpZeroStart = Number.NaN;
      } else if (hasPrev && prevIdp !== 0 && prevIdp * idpD < 0) {
        pushCross(idpCross, prevPrice - (prevIdp * (price - prevPrice)) / (idpD - prevIdp));
      }
    }

    prevPmc = pmcD;
    prevPme = pmeD;
    prevOpp = oppD;
    prevIdp = idpD;
    prevPrice = price;
    hasPrev = true;
  }

  if (!Number.isNaN(pmcZeroStart) && pmcZeroEnd !== pmcZeroStart) pushCross(pmcCross, pmcZeroEnd);
  if (!Number.isNaN(pmeZeroStart) && pmeZeroEnd !== pmeZeroStart) pushCross(pmeCross, pmeZeroEnd);
  if (!Number.isNaN(oppZeroStart) && oppZeroEnd !== oppZeroStart) pushCross(oppCross, oppZeroEnd);
  if (!Number.isNaN(idpZeroStart) && idpZeroEnd !== idpZeroStart) pushCross(idpCross, idpZeroEnd);

  return {
    pmc: pickFromCrossings(pmcCross, crossingPick),
    pme: pickFromCrossings(pmeCross, crossingPick),
    opp: pickFromCrossings(oppCross, crossingPick),
    idp: pickFromCrossings(idpCross, crossingPick),
  };
}
