import type { ValidVwRespondent, VwExclusionReason, VwRespondent } from "./types";

export interface ClassifiedVwRow {
  respondent: VwRespondent;
  valid: boolean;
  reason: VwExclusionReason | null;
}

export interface VwValidationSummary {
  imported: number;
  valid: number;
  excluded: number;
  incomplete: number;
  invalidValue: number;
  outOfOrder: number;
  rows: ClassifiedVwRow[];
  validRespondents: ValidVwRespondent[];
}

export function classifyVwRespondent(
  respondent: VwRespondent,
  options: { includeOutOfOrder?: boolean } = {},
): ClassifiedVwRow {
  const prices = [
    respondent.tooCheap,
    respondent.bargain,
    respondent.expensive,
    respondent.tooExpensive,
  ];
  if (prices.some((price) => price === null || price === undefined || !Number.isFinite(price))) {
    return { respondent, valid: false, reason: "incomplete" };
  }
  const [tooCheap, bargain, expensive, tooExpensive] = prices as number[];
  if (tooCheap <= 0 || bargain <= 0 || expensive <= 0 || tooExpensive <= 0) {
    return { respondent, valid: false, reason: "invalid_value" };
  }
  const inOrder = tooCheap < bargain && bargain < expensive && expensive < tooExpensive;
  if (!inOrder) {
    if (options.includeOutOfOrder) {
      return { respondent, valid: true, reason: "out_of_order" };
    }
    return { respondent, valid: false, reason: "out_of_order" };
  }
  return { respondent, valid: true, reason: null };
}

export function validateVwRespondents(
  respondents: VwRespondent[],
  options: { includeOutOfOrder?: boolean } = {},
): VwValidationSummary {
  const rows = respondents.map((respondent) => classifyVwRespondent(respondent, options));
  const validRespondents: ValidVwRespondent[] = [];
  let incomplete = 0;
  let invalidValue = 0;
  let outOfOrder = 0;
  for (const row of rows) {
    if (row.reason === "incomplete") incomplete += 1;
    if (row.reason === "invalid_value") invalidValue += 1;
    if (row.reason === "out_of_order") outOfOrder += 1;
    if (!row.valid) continue;
    validRespondents.push({
      id: row.respondent.id,
      tooCheap: row.respondent.tooCheap as number,
      bargain: row.respondent.bargain as number,
      expensive: row.respondent.expensive as number,
      tooExpensive: row.respondent.tooExpensive as number,
      nmsBargainIntent: row.respondent.nmsBargainIntent,
      nmsExpensiveIntent: row.respondent.nmsExpensiveIntent,
      durationMs: row.respondent.durationMs,
      subgroup: row.respondent.subgroup,
      fingerprint: row.respondent.fingerprint,
      submittedAt: row.respondent.submittedAt,
    });
  }
  const valid = validRespondents.length;
  return {
    imported: respondents.length,
    valid,
    excluded: respondents.length - valid,
    incomplete,
    invalidValue,
    outOfOrder,
    rows,
    validRespondents,
  };
}

export function isStrictlyOrdered(
  tooCheap: number,
  bargain: number,
  expensive: number,
  tooExpensive: number,
): boolean {
  return tooCheap < bargain && bargain < expensive && expensive < tooExpensive;
}

export function formatImportSummary(summary: VwValidationSummary): string {
  return `Imported ${summary.imported} rows. Valid: ${summary.valid}. Excluded: ${summary.excluded} (incomplete ${summary.incomplete}, invalid value ${summary.invalidValue}, out of order ${summary.outOfOrder}).`;
}
