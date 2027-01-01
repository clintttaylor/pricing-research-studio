export const SURVEY_COPY = {
  empty: "Please enter a price.",
  notNumber: "Please enter a price using numbers only.",
  notPositive: "Please enter a price greater than zero.",
  tooManyDecimals: (places: number) =>
    places === 0
      ? "Please enter a whole-number price."
      : `Please enter a price with no more than ${places} decimal places.`,
  bargainAboveTooCheap: (ch: string, tc: string) =>
    `Your bargain price (${ch}) should be higher than your too-cheap price (${tc}).`,
  expensiveAboveBargain: (ex: string, ch: string) =>
    `Your "getting expensive" price (${ex}) should be higher than your bargain price (${ch}).`,
  tooExpensiveAboveExpensive: (te: string, ex: string) =>
    `Your too-expensive price (${te}) should be higher than your "getting expensive" price (${ex}).`,
  tie: (later: string, earlier: string, value: string) =>
    `Your ${later} price (${value}) should be higher than your ${earlier} price (${value}). Two prices cannot be the same.`,
  checkPrice: "Please check this price.",
  ggTransition: "Next, we will show you some specific prices.",
  ggQuestion: (product: string, price: string, cadence: string) =>
    `Would you buy ${product} at ${price} ${cadence}?`,
  nmsBargain: (product: string, ch: string, cadence: string) =>
    `If ${product} were priced at ${ch} ${cadence}, how likely would you be to buy it?`,
  nmsExpensive: (product: string, ex: string, cadence: string) =>
    `If ${product} were priced at ${ex} ${cadence}, how likely would you be to buy it?`,
  vwTooCheap: (product: string) =>
    `At what price would ${product} be so cheap that you would doubt its quality?`,
  vwBargain: (product: string) =>
    `At what price would ${product} be a bargain, a great buy for the money?`,
  vwExpensive: (product: string) =>
    `At what price would ${product} start to feel expensive, so that you would have to think twice about buying it?`,
  vwTooExpensive: (product: string) =>
    `At what price would ${product} be so expensive that you would not consider buying it?`,
} as const;

export const NMS_SCALE = [
  { value: 1, label: "Definitely would buy" },
  { value: 2, label: "Probably would buy" },
  { value: 3, label: "Might or might not buy" },
  { value: 4, label: "Probably would not buy" },
  { value: 5, label: "Definitely would not buy" },
] as const;

export const CADENCE_LABELS: Record<string, string> = {
  per_month: "per month",
  per_seat_month: "per seat per month",
  per_year: "per year",
  one_time: "one-time",
};

export const ZERO_DECIMAL_CURRENCIES = new Set([
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "ISK",
  "JPY",
  "KMF",
  "KRW",
  "PYG",
  "RWF",
  "UGX",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
]);

export function currencyDecimals(currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 0 : 2;
}

export function formatPrice(value: number, currency: string): string {
  const decimals = currencyDecimals(currency);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(decimals)}`;
  }
}
