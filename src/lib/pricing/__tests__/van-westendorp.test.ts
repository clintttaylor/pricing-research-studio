import { describe, expect, it } from "vitest";
import { classifyVwRespondent, formatImportSummary, validateVwRespondents } from "../validate";
import {
  analyzeVanWestendorp,
  analyzeVanWestendorpPeaks,
  analyzeVanWestendorpSweep,
  evaluateVwCurves,
  findCrossings,
  prepareVanWestendorp,
  vwGrid,
} from "../van-westendorp";
import { noisyImportRows, s8HandWorked, syntheticVw } from "./fixtures";
import type { ValidVwRespondent } from "../types";

function naiveCurves(respondents: ValidVwRespondent[], grid: number[]) {
  const n = respondents.length;
  return grid.map((price) => ({
    tooCheap: respondents.filter((row) => row.tooCheap > price).length / n,
    notCheap: respondents.filter((row) => row.bargain <= price).length / n,
    notExpensive: respondents.filter((row) => row.expensive > price).length / n,
    tooExpensive: respondents.filter((row) => row.tooExpensive <= price).length / n,
  }));
}

describe("Van Westendorp validation", () => {
  it("treats ties as illogical and counts exclusion reasons exactly", () => {
    const summary = validateVwRespondents(noisyImportRows());
    expect(summary.imported).toBe(24);
    expect(summary.incomplete).toBe(1);
    expect(summary.invalidValue).toBe(1);
    expect(summary.outOfOrder).toBe(2);
    expect(summary.valid).toBe(20);
    expect(summary.excluded).toBe(4);
    expect(formatImportSummary(summary)).toContain("Excluded: 4");
    expect(classifyVwRespondent({
      id: "tie",
      tooCheap: 10,
      bargain: 20,
      expensive: 20,
      tooExpensive: 40,
    }).reason).toBe("out_of_order");
  });
});

describe("Van Westendorp curves and interpolation", () => {
  it("matches a naive empirical CDF on S8", () => {
    const rows = s8HandWorked();
    const grid = vwGrid(rows);
    const curves = evaluateVwCurves(rows, grid);
    const naive = naiveCurves(rows, grid);
    naive.forEach((point, index) => {
      expect(curves.tooCheap[index]).toBeCloseTo(point.tooCheap, 12);
      expect(curves.notCheap[index]).toBeCloseTo(point.notCheap, 12);
      expect(curves.notExpensive[index]).toBeCloseTo(point.notExpensive, 12);
      expect(curves.tooExpensive[index]).toBeCloseTo(point.tooExpensive, 12);
    });
  });

  it("recovers S8 crossing points with piecewise-linear interpolation", () => {
    const result = analyzeVanWestendorp(s8HandWorked());
    expect(result.pmc.estimable).toBe(true);
    expect(result.pme.estimable).toBe(true);
    expect(result.opp.estimable).toBe(true);
    expect(result.idp.estimable).toBe(true);
    expect(result.pmc.value).toBeCloseTo(23, 8);
    expect(result.pme.value).toBeCloseTo(43, 8);
    expect(result.opp.crossings[0]).toBeCloseTo(28, 8);
    expect(result.opp.crossings[result.opp.crossings.length - 1]).toBeCloseTo(38, 8);
    expect(result.opp.crossings).toHaveLength(2);
    expect(result.opp.value).toBeCloseTo(33, 8);
    expect(result.idp.value).toBeCloseTo(33, 8);
  });

  it("uses the original convention by default and a narrower labeled range as the alternative", () => {
    const rows = syntheticVw(200, 7);
    const original = analyzeVanWestendorp(rows, { convention: "original" });
    const narrower = analyzeVanWestendorp(rows, { convention: "narrower" });
    expect(original.convention).toBe("original");
    expect(narrower.convention).toBe("narrower");
    expect(original.opp.value).toBeCloseTo(narrower.opp.value ?? NaN, 8);
    expect(original.idp.value).toBeCloseTo(narrower.idp.value ?? NaN, 8);
    expect((narrower.pme.value ?? 0) - (narrower.pmc.value ?? 0)).toBeLessThanOrEqual(
      (original.pme.value ?? 0) - (original.pmc.value ?? 0) + 1e-9,
    );
  });

  it("reports non-estimable points when curves never cross", () => {
    const crossing = findCrossings([10, 20, 30], [0.9, 0.8, 0.7], [0.1, 0.2, 0.3]);
    expect(crossing.estimable).toBe(false);
    expect(crossing.value).toBeNull();
    expect(crossing.note).toMatch(/Not enough overlap/);
  });

  it("uses the median crossing when curves cross more than once", () => {
    const grid = [10, 20, 30, 40];
    const a = [0.8, 0.2, 0.8, 0.2];
    const b = [0.2, 0.8, 0.2, 0.8];
    const crossing = findCrossings(grid, a, b, "median");
    expect(crossing.crossingCount).toBe(3);
    expect(crossing.value).toBeCloseTo(25, 8);
    expect(crossing.note).toMatch(/crossed 3 times/);
  });

  it("matches the sweep implementation on a bootstrap multiplicity vector", () => {
    const rows = syntheticVw(80, 11);
    const prepared = prepareVanWestendorp(rows);
    const multiplicity = rows.map((_, index) => (index % 3 === 0 ? 2 : 1));
    const direct = analyzeVanWestendorp(rows, { multiplicity });
    const sweep = analyzeVanWestendorpSweep(prepared, multiplicity);
    expect(sweep.pmc.value).toBeCloseTo(direct.pmc.value ?? NaN, 8);
    expect(sweep.pme.value).toBeCloseTo(direct.pme.value ?? NaN, 8);
    expect(sweep.opp.value).toBeCloseTo(direct.opp.value ?? NaN, 8);
    expect(sweep.idp.value).toBeCloseTo(direct.idp.value ?? NaN, 8);
    const peaks = analyzeVanWestendorpPeaks(prepared, multiplicity);
    expect(peaks.pmc).toBeCloseTo(direct.pmc.value ?? NaN, 8);
    expect(peaks.pme).toBeCloseTo(direct.pme.value ?? NaN, 8);
    expect(peaks.opp).toBeCloseTo(direct.opp.value ?? NaN, 8);
    expect(peaks.idp).toBeCloseTo(direct.idp.value ?? NaN, 8);
  });
});
