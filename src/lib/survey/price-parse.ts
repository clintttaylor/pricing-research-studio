import { currencyDecimals } from "@/lib/copy/survey";

export function parsePriceInput(raw: string, currency: string): { ok: true; value: number } | { ok: false; reason: "empty" | "not_number" | "not_positive" | "decimals" } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  let text = trimmed.replace(/[^\d,.\-]/g, "");
  if (!text) return { ok: false, reason: "not_number" };
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) {
      text = text.replace(/\./g, "").replace(",", ".");
    } else {
      text = text.replace(/,/g, "");
    }
  } else if (lastComma >= 0 && lastDot < 0) {
    const parts = text.split(",");
    text = parts.length === 2 && parts[1].length <= 2 ? `${parts[0]}.${parts[1]}` : text.replace(/,/g, "");
  }
  if (!/^-?\d+(\.\d+)?$/.test(text)) return { ok: false, reason: "not_number" };
  const value = Number(text);
  if (!Number.isFinite(value)) return { ok: false, reason: "not_number" };
  if (value <= 0) return { ok: false, reason: "not_positive" };
  const decimals = currencyDecimals(currency);
  const fraction = text.includes(".") ? text.split(".")[1] : "";
  if (fraction.length > decimals) return { ok: false, reason: "decimals" };
  return { ok: true, value };
}
