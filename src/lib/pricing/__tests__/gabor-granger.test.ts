import { describe, expect, it } from "vitest";
import {
  analyzeGaborGranger,
  defaultGgLadder,
  isotonicNonIncreasing,
  middleThirdStartIndices,
  simulateStaircase,
  startStaircase,
} from "../gabor-granger";
import { mulberry32 } from "../stats";
import { syntheticGg } from "./fixtures";

describe("Gabor-Granger", () => {
  it("starts the staircase in the middle third of the default 7-price ladder", () => {
    expect(middleThirdStartIndices(7)).toEqual([3, 4, 5]);
    expect(middleThirdStartIndices(5)).toEqual([2, 3, 4]);
    expect(middleThirdStartIndices(9)).toEqual([4, 5, 6]);
    const random = mulberry32(3);
    for (let i = 0; i < 40; i += 1) {
      const state = startStaircase(defaultGgLadder(20, 80, 7), random);
      expect([3, 4, 5]).toContain(state.startIndex);
    }
  });

  it("recovers the highest accepted ladder price for every simulated respondent", () => {
    const ladder = defaultGgLadder(20, 80, 7);
    const random = mulberry32(5);
    let matched = 0;
    const total = 200;
    for (let i = 0; i < total; i += 1) {
      const wtp = 15 + random() * 80;
      const simulated = simulateStaircase(ladder, wtp, random);
      const trueMax = ladder.reduce((acc, price, index) => (wtp >= price ? index + 1 : acc), 0);
      if (simulated.maxAcceptedIndex === trueMax) matched += 1;
      expect(simulated.questionsAsked).toBeLessThanOrEqual(4);
    }
    expect(matched).toBe(total);
  });

  it("builds demand, revenue, elasticity, and the revenue-maximizing price", () => {
    const ladder = [20, 30, 40, 50, 60, 70, 80];
    const rows = syntheticGg(400, 17, ladder);
    const result = analyzeGaborGranger(rows, ladder);
    expect(result.n).toBe(400);
    for (let i = 1; i < result.demand.length; i += 1) {
      expect(result.demand[i]).toBeLessThanOrEqual(result.demand[i - 1] + 1e-12);
    }
    expect(result.revenueMaximizingPrice).not.toBeNull();
    expect(ladder).toContain(result.revenueMaximizingPrice);
    expect(result.elasticity).toHaveLength(6);
  });

  it("warns when revenue still rises at a ladder boundary", () => {
    const ladder = [10, 20, 30, 40, 50];
    const rows = Array.from({ length: 20 }, (_, index) => ({
      id: `e${index}`,
      maxAcceptedIndex: 5,
    }));
    const result = analyzeGaborGranger(rows, ladder);
    expect(result.revenueMaximizingPrice).toBe(50);
    expect(result.edgeOfRangeWarning).toMatch(/edge of the tested range/);
  });

  it("smooths non-monotonic demand with pool adjacent violators", () => {
    expect(isotonicNonIncreasing([0.4, 0.6, 0.5, 0.2])).toEqual([0.5, 0.5, 0.5, 0.2]);
    const ladder = [10, 20, 30, 40, 50];
    const rows = [
      { id: "1", maxAcceptedIndex: 1 },
      { id: "2", maxAcceptedIndex: 3 },
      { id: "3", maxAcceptedIndex: 2 },
      { id: "4", maxAcceptedIndex: 5 },
    ];
    const raw = analyzeGaborGranger(rows, ladder);
    const smoothed = analyzeGaborGranger(rows, ladder, { smooth: true });
    expect(raw.smoothed).toBe(false);
    expect(smoothed.smoothed).toBe(true);
    expect(smoothed.smoothedDemand).not.toBeNull();
  });
});
