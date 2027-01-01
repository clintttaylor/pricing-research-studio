import { SURVEY_COPY, currencyDecimals, formatPrice } from "@/lib/copy/survey";
import { parsePriceInput } from "./price-parse";

export type VwField = "tooCheap" | "bargain" | "expensive" | "tooExpensive";

export interface VwDraft {
  tooCheap: string;
  bargain: string;
  expensive: string;
  tooExpensive: string;
}

const FIELD_LABEL: Record<VwField, string> = {
  tooCheap: "too-cheap",
  bargain: "bargain",
  expensive: '"getting expensive"',
  tooExpensive: "too-expensive",
};

const ORDER: VwField[] = ["tooCheap", "bargain", "expensive", "tooExpensive"];

export function validateVwField(
  field: VwField,
  draft: VwDraft,
  currency: string,
): string | null {
  const parsed = parsePriceInput(draft[field], currency);
  if (!parsed.ok) {
    if (parsed.reason === "empty") return SURVEY_COPY.empty;
    if (parsed.reason === "not_number") return SURVEY_COPY.notNumber;
    if (parsed.reason === "not_positive") return SURVEY_COPY.notPositive;
    return SURVEY_COPY.tooManyDecimals(currencyDecimals(currency));
  }

  const values: Partial<Record<VwField, number>> = {};
  for (const key of ORDER) {
    const item = parsePriceInput(draft[key], currency);
    if (item.ok) values[key] = item.value;
  }

  const currentIndex = ORDER.indexOf(field);
  for (let i = 0; i < currentIndex; i += 1) {
    const earlier = ORDER[i];
    const earlierValue = values[earlier];
    if (earlierValue === undefined) continue;
    if (parsed.value === earlierValue) {
      return SURVEY_COPY.tie(FIELD_LABEL[field], FIELD_LABEL[earlier], formatPrice(parsed.value, currency));
    }
    if (parsed.value < earlierValue) {
      return orderMessage(earlier, field, earlierValue, parsed.value, currency);
    }
  }
  return null;
}

function orderMessage(
  earlier: VwField,
  later: VwField,
  earlierValue: number,
  laterValue: number,
  currency: string,
): string {
  const earlierText = formatPrice(earlierValue, currency);
  const laterText = formatPrice(laterValue, currency);
  if (earlier === "tooCheap" && later === "bargain") {
    return SURVEY_COPY.bargainAboveTooCheap(laterText, earlierText);
  }
  if (earlier === "bargain" && later === "expensive") {
    return SURVEY_COPY.expensiveAboveBargain(laterText, earlierText);
  }
  if (earlier === "expensive" && later === "tooExpensive") {
    return SURVEY_COPY.tooExpensiveAboveExpensive(laterText, earlierText);
  }
  return SURVEY_COPY.tie(FIELD_LABEL[later], FIELD_LABEL[earlier], laterText);
}

export function validateVwDraft(draft: VwDraft, currency: string): Record<VwField, string | null> {
  return {
    tooCheap: validateVwField("tooCheap", draft, currency),
    bargain: validateVwField("bargain", draft, currency),
    expensive: validateVwField("expensive", draft, currency),
    tooExpensive: validateVwField("tooExpensive", draft, currency),
  };
}

export function vwDraftIsComplete(draft: VwDraft, currency: string): boolean {
  const errors = validateVwDraft(draft, currency);
  return ORDER.every((field) => errors[field] === null && draft[field].trim() !== "");
}

export function parsedVwDraft(draft: VwDraft, currency: string): {
  tooCheap: number;
  bargain: number;
  expensive: number;
  tooExpensive: number;
} | null {
  if (!vwDraftIsComplete(draft, currency)) return null;
  const tooCheap = parsePriceInput(draft.tooCheap, currency);
  const bargain = parsePriceInput(draft.bargain, currency);
  const expensive = parsePriceInput(draft.expensive, currency);
  const tooExpensive = parsePriceInput(draft.tooExpensive, currency);
  if (!tooCheap.ok || !bargain.ok || !expensive.ok || !tooExpensive.ok) return null;
  return {
    tooCheap: tooCheap.value,
    bargain: bargain.value,
    expensive: expensive.value,
    tooExpensive: tooExpensive.value,
  };
}
