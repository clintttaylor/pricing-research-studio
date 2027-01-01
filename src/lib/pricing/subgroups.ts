import {
  SUBGROUP_CAUTION_N,
  SUBGROUP_HIDE_N,
  SUBGROUP_SUPPRESS_CI_N,
} from "./constants";

export type SubgroupDisplay = "normal" | "caution" | "suppress_ci" | "hidden";

export function subgroupDisplay(n: number): SubgroupDisplay {
  if (n < SUBGROUP_HIDE_N) return "hidden";
  if (n < SUBGROUP_SUPPRESS_CI_N) return "suppress_ci";
  if (n < SUBGROUP_CAUTION_N) return "caution";
  return "normal";
}

export function subgroupNotice(n: number): string | null {
  const display = subgroupDisplay(n);
  if (display === "hidden") return "SUBGROUP_SUPPRESSED";
  if (display === "suppress_ci") {
    return `Too few respondents for reliable estimates (N = ${n})`;
  }
  if (display === "caution") {
    return `Small group (N = ${n}): interpret with care.`;
  }
  return null;
}

export function shouldSuppressConfidenceIntervals(n: number): boolean {
  return n < SUBGROUP_SUPPRESS_CI_N;
}
