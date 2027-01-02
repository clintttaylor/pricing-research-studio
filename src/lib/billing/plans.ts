export const PLAN_CATALOG = {
  free: {
    id: "free",
    name: "Free",
    priceLabel: "$0",
    summary: "BYOP only, 25 real completes, interactive demo sandbox, and the free browser VW/NMS calculator.",
  },
  per_study: {
    id: "per_study",
    name: "Per-Study",
    priceLabel: "$149 per study",
    introLabel: "$99 Q1 2027 introductory rate",
    amountCents: 9900,
    standardCents: 14900,
  },
  team_month: {
    id: "team_month",
    name: "Team monthly",
    priceLabel: "$199/mo",
    introLabel: "$149/mo Q1 2027 introductory rate, locked for 12 months",
    amountCents: 14900,
    standardCents: 19900,
    interval: "month" as const,
    seats: 5,
  },
  team_year: {
    id: "team_year",
    name: "Team yearly",
    priceLabel: "$1,990/yr",
    introLabel: "$1,490/yr for Year 1",
    amountCents: 149000,
    standardCents: 199000,
    interval: "year" as const,
    seats: 5,
  },
  agency_month: {
    id: "agency_month",
    name: "Agency monthly",
    priceLabel: "$449/mo",
    introLabel: "$349/mo Q1 2027 introductory rate, locked for 12 months",
    amountCents: 34900,
    standardCents: 44900,
    interval: "month" as const,
    seats: 15,
  },
  agency_year: {
    id: "agency_year",
    name: "Agency yearly",
    priceLabel: "$4,490/yr",
    introLabel: "$3,490/yr for Year 1",
    amountCents: 349000,
    standardCents: 449000,
    interval: "year" as const,
    seats: 15,
  },
} as const;

export type CheckoutPlan = Exclude<keyof typeof PLAN_CATALOG, "free">;

export function isCheckoutPlan(value: string): value is CheckoutPlan {
  return value in PLAN_CATALOG && value !== "free";
}

export function planFromCheckout(plan: CheckoutPlan): "per_study" | "team" | "agency" {
  if (plan === "per_study") return "per_study";
  if (plan.startsWith("team")) return "team";
  return "agency";
}

export function seatLimitForPlan(plan: "free" | "per_study" | "team" | "agency"): number {
  if (plan === "team") return 5;
  if (plan === "agency") return 15;
  return 1;
}

export function canCreateShareLinks(plan: string): boolean {
  return plan === "team" || plan === "agency";
}

export function canExportDecks(plan: string, studyPurchased: boolean): boolean {
  return plan === "per_study" || plan === "team" || plan === "agency" || studyPurchased;
}
