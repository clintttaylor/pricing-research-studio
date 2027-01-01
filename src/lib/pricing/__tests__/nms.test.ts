import { describe, expect, it } from "vitest";
import { NMS_DEFAULT_WEIGHTS } from "../constants";
import {
  analyzeNms,
  respondentTrialProbability,
  validateCustomWeights,
  weightsForPreset,
} from "../nms";
import { s8HandWorked, syntheticVw } from "./fixtures";

describe("Newton-Miller-Smith", () => {
  it("uses the approved default purchase-likelihood weights", () => {
    expect(weightsForPreset("default")).toEqual(NMS_DEFAULT_WEIGHTS);
    expect(NMS_DEFAULT_WEIGHTS).toEqual({
      definitely: 0.7,
      probably: 0.5,
      might: 0.3,
      probablyNot: 0.1,
      definitelyNot: 0,
    });
  });

  it("rejects increasing custom weights", () => {
    expect(
      validateCustomWeights({
        definitely: 0.5,
        probably: 0.6,
        might: 0.3,
        probablyNot: 0.1,
        definitelyNot: 0,
      }),
    ).toMatch(/non-increasing/);
  });

  it("builds a piecewise-linear respondent trial curve", () => {
    const row = {
      id: "one",
      tooCheap: 10,
      bargain: 20,
      expensive: 30,
      tooExpensive: 40,
    };
    expect(respondentTrialProbability(10, row, 0.7, 0.3)).toBe(0);
    expect(respondentTrialProbability(15, row, 0.7, 0.3)).toBeCloseTo(0.35, 10);
    expect(respondentTrialProbability(20, row, 0.7, 0.3)).toBeCloseTo(0.7, 10);
    expect(respondentTrialProbability(25, row, 0.7, 0.3)).toBeCloseTo(0.5, 10);
    expect(respondentTrialProbability(30, row, 0.7, 0.3)).toBeCloseTo(0.3, 10);
    expect(respondentTrialProbability(35, row, 0.7, 0.3)).toBeCloseTo(0.15, 10);
    expect(respondentTrialProbability(40, row, 0.7, 0.3)).toBe(0);
  });

  it("computes trial, revenue index, and optimal prices on synthetic data", () => {
    const rows = syntheticVw(300, 21).map((row) => ({
      ...row,
      nmsBargainIntent: 2,
      nmsExpensiveIntent: 3,
    }));
    const result = analyzeNms(rows);
    expect(result.n).toBe(300);
    expect(result.optimalTrialPrice).not.toBeNull();
    expect(result.optimalRevenuePrice).not.toBeNull();
    expect(result.optimalRevenuePrice ?? 0).toBeGreaterThanOrEqual(result.optimalTrialPrice ?? 0);
    const peakIndex = result.revenue.findIndex(
      (value) => Math.abs(value - (result.peakRevenue ?? 0)) < 1e-9,
    );
    expect(peakIndex).toBeGreaterThanOrEqual(0);
  });

  it("excludes respondents without NMS answers and counts them", () => {
    const rows = s8HandWorked().map((row, index) => ({
      ...row,
      nmsBargainIntent: index < 8 ? 2 : null,
      nmsExpensiveIntent: index < 8 ? 4 : null,
    }));
    const result = analyzeNms(rows);
    expect(result.n).toBe(8);
    expect(result.excludedMissingNms).toBe(2);
  });
});
