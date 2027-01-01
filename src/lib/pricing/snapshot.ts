import { createHash } from "node:crypto";
import type { AnalysisSettings, GgRespondent, ValidVwRespondent } from "./types";

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function canonicalSnapshot(input: {
  vw?: ValidVwRespondent[];
  gg?: GgRespondent[];
  settings: AnalysisSettings;
}): string {
  const vw = [...(input.vw ?? [])]
    .map((row) => ({
      id: row.id,
      tooCheap: row.tooCheap,
      bargain: row.bargain,
      expensive: row.expensive,
      tooExpensive: row.tooExpensive,
      nmsBargainIntent: row.nmsBargainIntent ?? null,
      nmsExpensiveIntent: row.nmsExpensiveIntent ?? null,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const gg = [...(input.gg ?? [])]
    .map((row) => ({
      id: row.id,
      maxAcceptedIndex: row.maxAcceptedIndex,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  return JSON.stringify({ vw, gg, settings: input.settings });
}

export function snapshotHash(canonical: string): string {
  return `sha256:${sha256Hex(canonical)}`;
}

export function settingsHash(settings: AnalysisSettings): string {
  return `sha256:${sha256Hex(JSON.stringify(settings))}`;
}

export function seedFromSnapshot(canonical: string): number {
  const hex = sha256Hex(canonical).slice(0, 8);
  return Number.parseInt(hex, 16) >>> 0;
}
