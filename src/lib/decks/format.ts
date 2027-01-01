import { formatPrice } from "@/lib/copy/survey";
import type { ConfidenceInterval } from "@/lib/pricing/types";

export function money(value: number | null | undefined, currency: string): string {
  if (value == null || !Number.isFinite(value)) return "Not estimable";
  return formatPrice(value, currency);
}

export function ciText(
  interval: ConfidenceInterval | [number, number] | null | undefined,
  currency: string,
  levelLabel: string,
): string {
  if (!interval) return `${levelLabel} confidence range withheld`;
  if (Array.isArray(interval)) {
    return `${levelLabel} confidence range: ${money(interval[0], currency)} to ${money(interval[1], currency)}`;
  }
  if (interval.suppressed || interval.low == null || interval.high == null) {
    return interval.note ?? `${levelLabel} confidence range withheld`;
  }
  return `${levelLabel} confidence range: ${money(interval.low, currency)} to ${money(interval.high, currency)}`;
}

export function cadencePhrase(cadence: string): string {
  if (cadence === "per_month") return "per month";
  if (cadence === "per_seat_month") return "per seat per month";
  if (cadence === "per_year") return "per year";
  return "one-time";
}
