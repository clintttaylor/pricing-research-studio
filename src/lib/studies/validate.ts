import { defaultGgLadder } from "@/lib/pricing/gabor-granger";
import type { StudyMode } from "@/lib/pricing/types";
import { defaultByop, normalizeByop, type ByopConfig } from "@/lib/byop";
import type {
  BillingCadence,
  ProductConcept,
  QuestionTexts,
  ScreenerQuestion,
  StatusAction,
  StudyStatus,
  SubgroupQuestion,
} from "./types";

export const STUDY_MODES: StudyMode[] = [
  "van_westendorp",
  "van_westendorp_nms",
  "gabor_granger",
  "combined_vw_nms_gg",
];

export const CADENCES: BillingCadence[] = ["per_month", "per_seat_month", "per_year", "one_time"];

export function isStudyMode(value: string): value is StudyMode {
  return (STUDY_MODES as string[]).includes(value);
}

export function isCadence(value: string): value is BillingCadence {
  return (CADENCES as string[]).includes(value);
}

export function modeNeedsGg(mode: StudyMode): boolean {
  return mode === "gabor_granger" || mode === "combined_vw_nms_gg";
}

export function modeNeedsVw(mode: StudyMode): boolean {
  return mode !== "gabor_granger";
}

export function modeNeedsNms(mode: StudyMode): boolean {
  return mode === "van_westendorp_nms" || mode === "combined_vw_nms_gg";
}

export function validatePriceLadder(ladder: unknown): { ok: true; ladder: number[] } | { ok: false; error: string } {
  if (!Array.isArray(ladder) || ladder.length < 5 || ladder.length > 9) {
    return { ok: false, error: "Gabor-Granger ladders must contain 5 to 9 prices." };
  }
  const prices: number[] = [];
  for (let i = 0; i < ladder.length; i += 1) {
    const value = Number(ladder[i]);
    if (!Number.isFinite(value) || value <= 0) {
      return { ok: false, error: "Each ladder price must be a positive number." };
    }
    if (i > 0 && !(value > prices[i - 1])) {
      return { ok: false, error: "Ladder prices must be strictly ascending." };
    }
    prices.push(value);
  }
  return { ok: true, ladder: prices };
}

export function defaultLadder(): number[] {
  return defaultGgLadder(20, 80, 7).map((price) => Math.round(price * 100) / 100);
}

function asConcept(value: unknown): ProductConcept | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const title = String(raw.title ?? "").trim();
  const summary = String(raw.summary ?? "").trim();
  if (title.length < 3 || title.length > 160) return null;
  if (summary.length < 10 || summary.length > 2000) return null;
  const winning = Array.isArray(raw.winning_features)
    ? raw.winning_features.map((item) => String(item).slice(0, 160)).slice(0, 15)
    : undefined;
  const tier = typeof raw.tier_description === "string" ? raw.tier_description.slice(0, 1000) : undefined;
  return { title, summary, winning_features: winning, tier_description: tier };
}

function asScreeners(value: unknown): ScreenerQuestion[] | { error: string } {
  if (value == null) return [];
  if (!Array.isArray(value)) return { error: "Screener questions must be a list." };
  if (value.length > 5) return { error: "Use at most 5 screener questions." };
  const questions: ScreenerQuestion[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return { error: "Each screener question must be an object." };
    const raw = item as Record<string, unknown>;
    const prompt = String(raw.prompt ?? "").trim();
    if (prompt.length < 3 || prompt.length > 240) return { error: "Screener prompts must be 3 to 240 characters." };
    const optionsRaw = Array.isArray(raw.options) ? raw.options : [];
    if (optionsRaw.length < 2 || optionsRaw.length > 10) {
      return { error: "Each screener needs 2 to 10 answer options." };
    }
    const options = optionsRaw.map((option, index) => {
      const row = option && typeof option === "object" ? (option as Record<string, unknown>) : {};
      return {
        id: String(row.id ?? `opt_${index + 1}`).slice(0, 40),
        label: String(row.label ?? "").trim().slice(0, 80),
        disqualify: row.disqualify === true,
      };
    });
    if (options.some((option) => option.label.length < 1)) {
      return { error: "Screener options need a label." };
    }
    questions.push({
      id: String(raw.id ?? `scr_${questions.length + 1}`).slice(0, 40),
      prompt,
      options,
    });
  }
  return questions;
}

function asSubgroups(value: unknown): SubgroupQuestion[] | { error: string } {
  if (value == null) return [];
  if (!Array.isArray(value)) return { error: "Subgroup questions must be a list." };
  if (value.length > 5) return { error: "Use at most 5 subgroup questions." };
  const questions: SubgroupQuestion[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return { error: "Each subgroup question must be an object." };
    const raw = item as Record<string, unknown>;
    const prompt = String(raw.prompt ?? raw.label ?? "").trim();
    if (prompt.length < 1 || prompt.length > 240) return { error: "Subgroup prompts must be 1 to 240 characters." };
    const optionsRaw = Array.isArray(raw.options) ? raw.options : [];
    if (optionsRaw.length < 2 || optionsRaw.length > 10) {
      return { error: "Each subgroup question needs 2 to 10 answer options." };
    }
    const options = optionsRaw.map((option, index) => {
      const row: Record<string, unknown> =
        option && typeof option === "object" ? (option as Record<string, unknown>) : { label: option };
      return {
        id: String(row.id ?? `opt_${index + 1}`).slice(0, 40),
        label: String(row.label ?? "").trim().slice(0, 80),
      };
    });
    if (options.some((option) => option.label.length < 1)) {
      return { error: "Subgroup options need a label." };
    }
    questions.push({
      id: String(raw.id ?? raw.key ?? `sub_${questions.length + 1}`).slice(0, 40),
      prompt,
      options,
    });
  }
  return questions;
}

export interface StudyWriteInput {
  title: string;
  mode: StudyMode;
  productConcept: ProductConcept;
  currency: string;
  billingCadence: BillingCadence;
  priceLadder: number[] | null;
  screenerQuestions: ScreenerQuestion[];
  subgroupQuestions: SubgroupQuestion[];
  questionTexts: QuestionTexts;
  byop: ByopConfig;
  targetCompletes: number | null;
  screenerRedirectUrl: string | null;
  priceMin: number | null;
  priceMax: number | null;
}

export function parseStudyWrite(input: unknown): { ok: true; value: StudyWriteInput } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const title = String(raw.title ?? "").trim();
  if (title.length < 3 || title.length > 140) errors.push("Study title must be 3 to 140 characters.");
  const mode = String(raw.mode ?? "");
  if (!isStudyMode(mode)) errors.push("Choose a valid study mode.");
  const concept = asConcept(raw.productConcept ?? raw.product_concept);
  if (!concept) errors.push("Product concept needs a title and a summary.");
  const currency = String(raw.currency ?? "USD").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) errors.push("Currency must be an ISO-4217 code.");
  const cadence = String(raw.billingCadence ?? raw.billing_cadence ?? "per_month");
  if (!isCadence(cadence)) errors.push("Billing cadence is invalid.");
  let priceLadder: number[] | null = null;
  if (isStudyMode(mode) && modeNeedsGg(mode)) {
    const ladder = validatePriceLadder(raw.priceLadder ?? raw.price_ladder ?? defaultLadder());
    if (!ladder.ok) errors.push(ladder.error);
    else priceLadder = ladder.ladder;
  }
  const screeners = asScreeners(raw.screenerQuestions ?? raw.screener_questions);
  if ("error" in screeners) errors.push(screeners.error);
  const subgroups = asSubgroups(raw.subgroupQuestions ?? raw.subgroup_questions);
  if ("error" in subgroups) errors.push(subgroups.error);
  const byopParsed = normalizeByop(raw.byop ?? defaultByop());
  if ("error" in byopParsed) errors.push(byopParsed.error);
  const target =
    raw.targetCompletes == null && raw.target_completes == null
      ? null
      : Number(raw.targetCompletes ?? raw.target_completes);
  if (target != null && (!Number.isInteger(target) || target < 1 || target > 100000)) {
    errors.push("Target completes must be a whole number from 1 to 100000.");
  }
  const screenerRedirect = String(raw.screenerRedirectUrl ?? raw.screener_redirect_url ?? "").trim();
  if (screenerRedirect && !/^https?:\/\//i.test(screenerRedirect)) {
    errors.push("Screener redirect URL must use http or https.");
  }
  if (errors.length > 0 || !concept || !isStudyMode(mode) || !isCadence(cadence) || "error" in byopParsed) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      title,
      mode,
      productConcept: concept,
      currency,
      billingCadence: cadence,
      priceLadder,
      screenerQuestions: "error" in screeners ? [] : screeners,
      subgroupQuestions: "error" in subgroups ? [] : subgroups,
      questionTexts: (raw.questionTexts ?? raw.question_texts ?? {}) as QuestionTexts,
      byop: byopParsed.config,
      targetCompletes: target,
      screenerRedirectUrl: screenerRedirect || null,
      priceMin: raw.priceMin == null && raw.price_min == null ? null : Number(raw.priceMin ?? raw.price_min),
      priceMax: raw.priceMax == null && raw.price_max == null ? null : Number(raw.priceMax ?? raw.price_max),
    },
  };
}

export function nextStatus(current: StudyStatus, action: StatusAction): StudyStatus | null {
  if (action === "live" && (current === "draft" || current === "paused")) return "fielding";
  if (action === "pause" && current === "fielding") return "paused";
  if (action === "resume" && current === "paused") return "fielding";
  if (action === "close" && (current === "fielding" || current === "paused" || current === "draft")) return "closed";
  return null;
}
