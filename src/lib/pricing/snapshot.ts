import { canonicalStudySnapshot, stableStringify } from "./canonical";
import { seedFromCanonical, sha256Hex } from "./sha256";
import type { AnalysisSettings, GgRespondent, ValidVwRespondent } from "./types";

export { sha256Hex, seedFromCanonical };

export function canonicalSnapshot(input: {
  vw?: ValidVwRespondent[];
  gg?: GgRespondent[];
  settings: AnalysisSettings;
}): string {
  return canonicalStudySnapshot(input);
}

export function snapshotHash(canonical: string): string {
  return `sha256:${sha256Hex(canonical)}`;
}

export function settingsHash(settings: AnalysisSettings): string {
  return `sha256:${sha256Hex(stableStringify(settings))}`;
}

export function seedFromSnapshot(canonical: string): number {
  return seedFromCanonical(canonical);
}
