import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeCalculatorText, calculatorCanonicalSnapshot } from "@/lib/calculator/analyze";
import { DEFAULT_SETTINGS } from "../analyze";
import { bootstrapAnalysis } from "../bootstrap";
import {
  SEED_FIXTURE_CANONICAL,
  SEED_FIXTURE_SEED,
  canonicalStudySnapshot,
  seedFixturePayload,
} from "../canonical";
import { GG_ALL_ZERO_REVENUE_NOTE } from "../constants";
import {
  analyzeGaborGranger,
  middleThirdStartIndices,
  snapGgIntervalToLadder,
} from "../gabor-granger";
import { analyzeNms, respondentTrialProbability } from "../nms";
import { flagSubsequentDuplicateFingerprints, flagVwOutliers } from "../qc";
import { seedFromCanonical, sha256Hex } from "../sha256";
import { canonicalSnapshot, seedFromSnapshot } from "../snapshot";
import { mulberry32, percentileType7 } from "../stats";
import type { ValidVwRespondent } from "../types";
import { classifyVwRespondent, validateVwRespondents } from "../validate";
import { analyzeVanWestendorp, findCrossings } from "../van-westendorp";
import { s8HandWorked, syntheticVw } from "./fixtures";

describe("Section 9.1 locked validation rules", () => {
  it("1. records only the two endpoints of a flat curve overlap", () => {
    const grid = [30, 32, 33, 35];
    const curve = [0.4, 0.4, 0.4, 0.4];
    const other = [0.4, 0.4, 0.4, 0.4];
    const crossing = findCrossings(grid, curve, other);
    expect(crossing.crossings).toEqual([30, 35]);
    expect(crossing.value).toBeCloseTo(32.5, 10);

    const s8 = analyzeVanWestendorp(s8HandWorked());
    expect(s8.opp.crossings).toHaveLength(2);
    expect(s8.opp.crossings[0]).toBeCloseTo(28, 10);
    expect(s8.opp.crossings[1]).toBeCloseTo(38, 10);
    expect(s8.opp.value).toBeCloseTo(33, 10);
  });

  it("2. keeps the median crossing when curves cross more than once", () => {
    const grid = [10, 20, 30, 40];
    const a = [0.8, 0.2, 0.8, 0.2];
    const b = [0.2, 0.8, 0.2, 0.8];
    const median = findCrossings(grid, a, b, "median");
    const lowest = findCrossings(grid, a, b, "lowest");
    expect(median.crossingCount).toBe(3);
    expect(median.value).toBeCloseTo(25, 8);
    expect(lowest.value).toBeCloseTo(15, 8);
    expect(analyzeVanWestendorp(s8HandWorked()).opp.value).toBeCloseTo(33, 10);
  });

  it("3. skips zero-width NMS segments and averages a tied bargain/expensive point", () => {
    const tiedCheap = { id: "t1", tooCheap: 20, bargain: 20, expensive: 30, tooExpensive: 40 };
    expect(respondentTrialProbability(19, tiedCheap, 0.7, 0.3)).toBe(0);
    expect(respondentTrialProbability(20, tiedCheap, 0.7, 0.3)).toBeCloseTo(0.7, 10);
    expect(respondentTrialProbability(25, tiedCheap, 0.7, 0.3)).toBeCloseTo(0.5, 10);

    const tiedMid = { id: "t2", tooCheap: 10, bargain: 25, expensive: 25, tooExpensive: 40 };
    expect(respondentTrialProbability(25, tiedMid, 0.7, 0.3)).toBeCloseTo(0.5, 10);
    expect(Number.isFinite(respondentTrialProbability(24, tiedMid, 0.7, 0.3))).toBe(true);

    const tiedHigh = { id: "t3", tooCheap: 10, bargain: 20, expensive: 40, tooExpensive: 40 };
    expect(respondentTrialProbability(40, tiedHigh, 0.7, 0.3)).toBe(0);
    expect(Number.isFinite(respondentTrialProbability(30, tiedHigh, 0.7, 0.3))).toBe(true);

    const allTied = { id: "t4", tooCheap: 20, bargain: 20, expensive: 20, tooExpensive: 20 };
    expect(respondentTrialProbability(20, allTied, 0.7, 0.3)).toBeCloseTo(0.5, 10);

    const rows: ValidVwRespondent[] = [
      { ...tiedCheap, nmsBargainIntent: 1, nmsExpensiveIntent: 3 },
      { ...tiedMid, nmsBargainIntent: 1, nmsExpensiveIntent: 3 },
      { id: "ok", tooCheap: 10, bargain: 20, expensive: 30, tooExpensive: 40, nmsBargainIntent: 2, nmsExpensiveIntent: 3 },
    ];
    const nms = analyzeNms(rows);
    expect(nms.optimalTrialPrice).not.toBeNull();
    expect(Number.isFinite(nms.optimalRevenuePrice ?? NaN)).toBe(true);
  });

  it("4. matches the canonical SHA-256 Mulberry32 seed across Node, worker payload, and Python", () => {
    expect(seedFixturePayload()).toBe(SEED_FIXTURE_CANONICAL);
    expect(seedFromCanonical(SEED_FIXTURE_CANONICAL)).toBe(SEED_FIXTURE_SEED);
    expect(sha256Hex(SEED_FIXTURE_CANONICAL).slice(0, 8)).toBe(
      SEED_FIXTURE_SEED.toString(16).padStart(8, "0"),
    );

    const rows = syntheticVw(16, 4);
    const nodeCanonical = canonicalSnapshot({ vw: rows, settings: DEFAULT_SETTINGS });
    const workerCanonical = calculatorCanonicalSnapshot(rows, true);
    expect(canonicalStudySnapshot({ vw: rows, settings: DEFAULT_SETTINGS })).toBe(nodeCanonical);
    expect(workerCanonical.length).toBeGreaterThan(10);
    expect(seedFromSnapshot(nodeCanonical)).toBe(seedFromCanonical(nodeCanonical));

    const nodeDraws = Array.from({ length: 20 }, mulberry32(SEED_FIXTURE_SEED));
    const python = JSON.parse(
      execFileSync("python3", [path.join(process.cwd(), "benchmarks/python_ground_truth.py"), "--seed-parity"], {
        encoding: "utf8",
      }),
    ) as { canonical: string; seed: number; draws: number[]; fixture_match: boolean };
    expect(python.fixture_match).toBe(true);
    expect(python.canonical).toBe(SEED_FIXTURE_CANONICAL);
    expect(python.seed).toBe(SEED_FIXTURE_SEED);
    python.draws.forEach((draw, index) => {
      expect(draw).toBeCloseTo(nodeDraws[index], 12);
    });

    const calculator = analyzeCalculatorText(
      ["tc,ch,ex,te", ...rows.map((row) => `${row.tooCheap},${row.bargain},${row.expensive},${row.tooExpensive}`)].join(
        "\n",
      ),
    );
    expect(calculator.bootstrap?.seed).toBe(seedFromCanonical(calculatorCanonicalSnapshot(calculator.parse.summary.validRespondents, false)));
  });

  it("5. snaps Gabor-Granger confidence bounds outward to tested ladder prices", () => {
    const ladder = [25, 32, 39, 46, 53, 60, 67];
    expect(snapGgIntervalToLadder(40.2, 51.8, ladder)).toEqual({ low: 39, high: 53 });
    expect(snapGgIntervalToLadder(39, 53, ladder)).toEqual({ low: 39, high: 53 });
    const rows = Array.from({ length: 40 }, (_, index) => ({
      id: `g${index}`,
      maxAcceptedIndex: 3 + (index % 3),
    }));
    const point = analyzeGaborGranger(rows, ladder);
    const boot = bootstrapAnalysis({
      gg: rows,
      ladder,
      seed: 99,
      replicates: 80,
      level: 0.9,
    });
    expect(ladder).toContain(boot.ggRevenueMaximizingPrice.low);
    expect(ladder).toContain(boot.ggRevenueMaximizingPrice.high);
    expect(point.revenueMaximizingPrice).not.toBeNull();
  });

  it("6. uses the general K middle-third start and floor midpoint", () => {
    expect(middleThirdStartIndices(5)).toEqual([2, 3, 4]);
    expect(middleThirdStartIndices(6)).toEqual([3, 4]);
    expect(middleThirdStartIndices(7)).toEqual([3, 4, 5]);
    expect(middleThirdStartIndices(8)).toEqual([3, 4, 5, 6]);
    expect(middleThirdStartIndices(9)).toEqual([4, 5, 6]);
    expect(Math.floor((0 + 5) / 2)).toBe(2);
    expect(Math.floor((2 + 7) / 2)).toBe(4);
  });

  it("7. applies incomplete > invalid_value > out_of_order precedence", () => {
    expect(
      classifyVwRespondent({
        id: "both-missing-and-zero",
        tooCheap: 0,
        bargain: null,
        expensive: 30,
        tooExpensive: 10,
      }).reason,
    ).toBe("incomplete");
    expect(
      classifyVwRespondent({
        id: "zero-and-order",
        tooCheap: 0,
        bargain: 30,
        expensive: 20,
        tooExpensive: 10,
      }).reason,
    ).toBe("invalid_value");
    expect(
      classifyVwRespondent({
        id: "order-only",
        tooCheap: 10,
        bargain: 30,
        expensive: 20,
        tooExpensive: 40,
      }).reason,
    ).toBe("out_of_order");
    const summary = validateVwRespondents([
      { id: "a", tooCheap: null, bargain: 0, expensive: 3, tooExpensive: 1 },
      { id: "b", tooCheap: -1, bargain: 4, expensive: 3, tooExpensive: 2 },
      { id: "c", tooCheap: 10, bargain: 9, expensive: 8, tooExpensive: 7 },
      { id: "d", tooCheap: 10, bargain: 20, expensive: 30, tooExpensive: 40 },
    ]);
    expect(summary.incomplete + summary.invalidValue + summary.outOfOrder).toBe(summary.excluded);
    expect(summary.excluded).toBe(3);
  });

  it("8. soft-flags subsequent duplicate fingerprints only", () => {
    const rows = [
      { fingerprint: "fp-1", tooCheap: 10, bargain: 20, expensive: 30, tooExpensive: 40, submittedAt: "2027-01-01T00:00:01Z" },
      { fingerprint: "fp-1", tooCheap: 10, bargain: 20, expensive: 30, tooExpensive: 40, submittedAt: "2027-01-01T00:00:02Z" },
      { fingerprint: "fp-1", tooCheap: 10, bargain: 20, expensive: 30, tooExpensive: 40, submittedAt: "2027-01-01T00:00:03Z" },
      { fingerprint: "fp-2", tooCheap: 11, bargain: 21, expensive: 31, tooExpensive: 41, submittedAt: "2027-01-01T00:00:04Z" },
    ];
    const flagged = flagSubsequentDuplicateFingerprints(rows);
    expect(flagged.flags).toEqual([false, true, true, false]);
    expect(flagged.flagged).toBe(2);
  });

  it("9. uses Hyndman-Fan Type 7 percentiles for outliers and intervals", () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentileType7(values, 0.25)).toBeCloseTo(3.25, 12);
    expect(percentileType7(values, 0.75)).toBeCloseTo(7.75, 12);
    expect(percentileType7(values, 0.005)).toBeCloseTo(1.045, 12);
    expect(percentileType7(values, 0.995)).toBeCloseTo(9.955, 12);
    const rows = syntheticVw(40, 9);
    rows[0] = { ...rows[0], tooExpensive: 1_000_000 };
    const flags = flagVwOutliers(rows);
    expect(flags.applied).toBe(true);
    expect(flags.flags[0]).toBe(true);
  });

  it("10. reports all-zero Gabor-Granger revenue as not estimable with no plateau", () => {
    const ladder = [25, 32, 39, 46, 53];
    const rows = Array.from({ length: 20 }, (_, index) => ({ id: `z${index}`, maxAcceptedIndex: 0 }));
    const result = analyzeGaborGranger(rows, ladder);
    expect(result.revenue.every((value) => value === 0)).toBe(true);
    expect(result.revenueMaximizingPrice).toBeNull();
    expect(result.revenueMaximizingPriceNote).toBe(GG_ALL_ZERO_REVENUE_NOTE);
    expect(result.revenuePlateauPrices).toEqual([]);
    const boot = bootstrapAnalysis({ gg: rows, ladder, seed: 7, replicates: 30, level: 0.9 });
    expect(boot.ggRevenueMaximizingPrice.suppressed).toBe(true);
  });
});
