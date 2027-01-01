import { mulberry32 } from "../stats";
import type { GgRespondent, ValidVwRespondent, VwRespondent } from "../types";
import { simulateStaircase } from "../gabor-granger";

export function lognormal(random: () => number, median: number, sigma: number): number {
  const u = Math.max(random(), 1e-12);
  const v = Math.max(random(), 1e-12);
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return median * Math.exp(sigma * z);
}

export function syntheticVw(n: number, seed: number, median = 40, sigma = 0.35): ValidVwRespondent[] {
  const random = mulberry32(seed);
  const rows: ValidVwRespondent[] = [];
  for (let i = 0; i < n; i += 1) {
    const wtp = lognormal(random, median, sigma);
    const jitter = () => 0.97 + random() * 0.06;
    const tooCheap = 0.55 * wtp * jitter();
    const bargain = 0.85 * wtp * jitter();
    const expensive = 1.2 * wtp * jitter();
    const tooExpensive = 1.65 * wtp * jitter();
    const ordered = [tooCheap, bargain, expensive, tooExpensive].sort((a, b) => a - b);
    rows.push({
      id: `r${String(i).padStart(5, "0")}`,
      tooCheap: ordered[0],
      bargain: ordered[1] + 0.01,
      expensive: ordered[2] + 0.02,
      tooExpensive: ordered[3] + 0.03,
      nmsBargainIntent: 1 + Math.floor(random() * 3),
      nmsExpensiveIntent: 2 + Math.floor(random() * 3),
      durationMs: 40000 + Math.floor(random() * 40000),
    });
  }
  return rows;
}

export function s8HandWorked(): ValidVwRespondent[] {
  return [
    { id: "s8-01", tooCheap: 10, bargain: 20, expensive: 30, tooExpensive: 40 },
    { id: "s8-02", tooCheap: 12, bargain: 22, expensive: 32, tooExpensive: 42 },
    { id: "s8-03", tooCheap: 14, bargain: 24, expensive: 34, tooExpensive: 44 },
    { id: "s8-04", tooCheap: 16, bargain: 26, expensive: 36, tooExpensive: 46 },
    { id: "s8-05", tooCheap: 18, bargain: 28, expensive: 38, tooExpensive: 48 },
    { id: "s8-06", tooCheap: 20, bargain: 30, expensive: 40, tooExpensive: 50 },
    { id: "s8-07", tooCheap: 22, bargain: 32, expensive: 42, tooExpensive: 52 },
    { id: "s8-08", tooCheap: 24, bargain: 34, expensive: 44, tooExpensive: 54 },
    { id: "s8-09", tooCheap: 26, bargain: 36, expensive: 46, tooExpensive: 56 },
    { id: "s8-10", tooCheap: 28, bargain: 38, expensive: 48, tooExpensive: 58 },
  ];
}

export function noisyImportRows(): VwRespondent[] {
  const base = syntheticVw(20, 99);
  const rows: VwRespondent[] = base.map((row) => ({ ...row }));
  rows.push({ id: "bad-incomplete", tooCheap: 10, bargain: null, expensive: 30, tooExpensive: 40 });
  rows.push({ id: "bad-zero", tooCheap: 0, bargain: 20, expensive: 30, tooExpensive: 40 });
  rows.push({ id: "bad-tie", tooCheap: 10, bargain: 20, expensive: 20, tooExpensive: 40 });
  rows.push({ id: "bad-order", tooCheap: 30, bargain: 20, expensive: 25, tooExpensive: 40 });
  return rows;
}

export function syntheticGg(
  n: number,
  seed: number,
  ladder: number[],
  median = 50,
  sigma = 0.4,
): GgRespondent[] {
  const random = mulberry32(seed);
  const rows: GgRespondent[] = [];
  for (let i = 0; i < n; i += 1) {
    const wtp = lognormal(random, median, sigma);
    const simulated = simulateStaircase(ladder, wtp, random);
    rows.push({
      id: `g${String(i).padStart(5, "0")}`,
      maxAcceptedIndex: simulated.maxAcceptedIndex,
      durationMs: 30000 + Math.floor(random() * 20000),
    });
  }
  return rows;
}

export function bimodalVw(n: number, seed: number): ValidVwRespondent[] {
  const random = mulberry32(seed);
  const rows: ValidVwRespondent[] = [];
  for (let i = 0; i < n; i += 1) {
    const median = random() < 0.7 ? 40 : 70;
    const wtp = lognormal(random, median, 0.28);
    rows.push({
      id: `b${String(i).padStart(5, "0")}`,
      tooCheap: 0.55 * wtp,
      bargain: 0.85 * wtp,
      expensive: 1.2 * wtp,
      tooExpensive: 1.7 * wtp,
      nmsBargainIntent: median < 50 ? 2 : 1,
      nmsExpensiveIntent: median < 50 ? 3 : 2,
      subgroup: median < 50 ? "value" : "premium",
    });
  }
  return rows;
}
