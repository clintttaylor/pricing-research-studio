import type { AnalysisSettings, GgRespondent, ValidVwRespondent } from "./types";

export const SEED_FIXTURE_CANONICAL =
  '{"respondents":[{"id":"A","prices":["10.00","20.00","30.00","45.00"]},{"id":"B","prices":["20.00","30.00","40.00","50.00"]}],"settings":{"B":1000,"level":0.9,"weights":"default"}}';

export const SEED_FIXTURE_SEED = 1083488761;

export function utf16Compare(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function priceFixed2(value: number): string {
  return value.toFixed(2);
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort(utf16Compare);
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
}

export interface SeedRespondent {
  id: string;
  prices?: [string, string, string, string];
  nmsBargainIntent?: number | null;
  nmsExpensiveIntent?: number | null;
  maxAcceptedIndex?: number;
}

export function canonicalSeedPayload(input: {
  respondents: SeedRespondent[];
  settings: unknown;
}): string {
  const respondents = [...input.respondents]
    .map((row) => {
      const next: SeedRespondent = { id: row.id };
      if (row.prices) next.prices = row.prices;
      if (row.nmsBargainIntent !== undefined) next.nmsBargainIntent = row.nmsBargainIntent;
      if (row.nmsExpensiveIntent !== undefined) next.nmsExpensiveIntent = row.nmsExpensiveIntent;
      if (row.maxAcceptedIndex !== undefined) next.maxAcceptedIndex = row.maxAcceptedIndex;
      return next;
    })
    .sort((a, b) => utf16Compare(a.id, b.id));
  return stableStringify({ respondents, settings: input.settings });
}

export function canonicalStudySnapshot(input: {
  vw?: ValidVwRespondent[];
  gg?: GgRespondent[];
  settings: AnalysisSettings | Record<string, unknown>;
}): string {
  const byId = new Map<string, SeedRespondent>();
  for (const row of input.vw ?? []) {
    byId.set(row.id, {
      id: row.id,
      prices: [
        priceFixed2(row.tooCheap),
        priceFixed2(row.bargain),
        priceFixed2(row.expensive),
        priceFixed2(row.tooExpensive),
      ],
      nmsBargainIntent: row.nmsBargainIntent ?? null,
      nmsExpensiveIntent: row.nmsExpensiveIntent ?? null,
    });
  }
  for (const row of input.gg ?? []) {
    const existing = byId.get(row.id) ?? { id: row.id };
    existing.maxAcceptedIndex = row.maxAcceptedIndex;
    byId.set(row.id, existing);
  }
  return canonicalSeedPayload({
    respondents: [...byId.values()],
    settings: input.settings,
  });
}

export function seedFixturePayload(): string {
  return canonicalSeedPayload({
    respondents: [
      { id: "B", prices: ["20.00", "30.00", "40.00", "50.00"] },
      { id: "A", prices: ["10.00", "20.00", "30.00", "45.00"] },
    ],
    settings: { weights: "default", level: 0.9, B: 1000 },
  });
}
