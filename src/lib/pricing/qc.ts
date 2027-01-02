import {
  OUTLIER_IQR_MULTIPLIER,
  QC_MIN_N,
  SPEEDER_MEDIAN_FRACTION,
} from "./constants";
import { median, percentileType7, quartiles } from "./stats";
import type { ValidVwRespondent } from "./types";

export function flagSpeeders(
  durationsMs: Array<number | null | undefined>,
): { flags: boolean[]; flagged: number; applied: boolean } {
  const completes = durationsMs.filter((value): value is number => typeof value === "number" && value > 0);
  if (completes.length < QC_MIN_N) {
    return { flags: durationsMs.map(() => false), flagged: 0, applied: false };
  }
  const threshold = SPEEDER_MEDIAN_FRACTION * median(completes);
  const flags = durationsMs.map((value) => typeof value === "number" && value > 0 && value < threshold);
  return { flags, flagged: flags.filter(Boolean).length, applied: true };
}

export function flagVwOutliers(respondents: ValidVwRespondent[]): {
  flags: boolean[];
  flagged: number;
  applied: boolean;
} {
  if (respondents.length < QC_MIN_N) {
    return { flags: respondents.map(() => false), flagged: 0, applied: false };
  }

  const columns: Array<keyof Pick<ValidVwRespondent, "tooCheap" | "bargain" | "expensive" | "tooExpensive">> = [
    "tooCheap",
    "bargain",
    "expensive",
    "tooExpensive",
  ];

  const fences = columns.map((column) => {
    const logs = respondents.map((row) => Math.log(row[column]));
    const { q1, q3, iqr } = quartiles(logs);
    const sorted = [...respondents.map((row) => row[column])].sort((a, b) => a - b);
    return {
      lowFence: q1 - OUTLIER_IQR_MULTIPLIER * iqr,
      highFence: q3 + OUTLIER_IQR_MULTIPLIER * iqr,
      pLow: percentileType7(sorted, 0.005),
      pHigh: percentileType7(sorted, 0.995),
    };
  });

  const flags = respondents.map((row) =>
    columns.some((column, index) => {
      const value = row[column];
      const logValue = Math.log(value);
      const fence = fences[index];
      return (
        logValue < fence.lowFence ||
        logValue > fence.highFence ||
        value < fence.pLow ||
        value > fence.pHigh
      );
    }),
  );

  return { flags, flagged: flags.filter(Boolean).length, applied: true };
}

export function flagSubsequentDuplicateFingerprints(
  rows: Array<{
    fingerprint?: string | null;
    tooCheap: number;
    bargain: number;
    expensive: number;
    tooExpensive: number;
    submittedAt?: string | null;
  }>,
): { flags: boolean[]; flagged: number } {
  const order = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const aTime = a.row.submittedAt ?? "";
      const bTime = b.row.submittedAt ?? "";
      if (aTime !== bTime) return aTime < bTime ? -1 : 1;
      return a.index - b.index;
    });
  const seen = new Set<string>();
  const flags = rows.map(() => false);
  for (const item of order) {
    const fingerprint = item.row.fingerprint;
    if (!fingerprint) continue;
    const key = [
      fingerprint,
      item.row.tooCheap,
      item.row.bargain,
      item.row.expensive,
      item.row.tooExpensive,
    ].join("|");
    if (seen.has(key)) flags[item.index] = true;
    else seen.add(key);
  }
  return { flags, flagged: flags.filter(Boolean).length };
}
