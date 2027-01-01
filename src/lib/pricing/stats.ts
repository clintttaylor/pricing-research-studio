import { EPS } from "./constants";

export function nearlyEqual(a: number, b: number, eps = EPS): boolean {
  return Math.abs(a - b) <= eps;
}

export function nearlyZero(value: number, eps = EPS): boolean {
  return Math.abs(value) <= eps;
}

/** Hyndman-Fan type 7 percentile, matching R and NumPy defaults. */
export function percentileType7(sorted: number[], p: number): number {
  if (sorted.length === 0) {
    throw new Error("percentile of empty array");
  }
  if (sorted.length === 1) return sorted[0];
  const clamped = Math.min(1, Math.max(0, p));
  const h = 1 + (sorted.length - 1) * clamped;
  const j = Math.floor(h);
  const g = h - j;
  const lower = sorted[j - 1];
  const upper = sorted[Math.min(j, sorted.length - 1)];
  return (1 - g) * lower + g * upper;
}

export function median(values: number[]): number {
  if (values.length === 0) {
    throw new Error("median of empty array");
  }
  const sorted = [...values].sort((a, b) => a - b);
  return percentileType7(sorted, 0.5);
}

export function quartiles(values: number[]): { q1: number; q3: number; iqr: number } {
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = percentileType7(sorted, 0.25);
  const q3 = percentileType7(sorted, 0.75);
  return { q1, q3, iqr: q3 - q1 };
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function uniqueSorted(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const value of sorted) {
    if (out.length === 0 || !nearlyEqual(out[out.length - 1], value)) {
      out.push(value);
    }
  }
  return out;
}
