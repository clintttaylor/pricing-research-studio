export type StudyMode =
  | "van_westendorp"
  | "van_westendorp_nms"
  | "gabor_granger"
  | "combined_vw_nms_gg";

export type CurveConvention = "original" | "narrower";
export type CrossingPick = "median" | "lowest" | "highest";
export type NmsWeightPreset = "default" | "opinionx" | "top_weighted" | "custom";

export type VwExclusionReason = "incomplete" | "invalid_value" | "out_of_order";

export interface VwRespondent {
  id: string;
  tooCheap: number | null;
  bargain: number | null;
  expensive: number | null;
  tooExpensive: number | null;
  nmsBargainIntent?: number | null;
  nmsExpensiveIntent?: number | null;
  durationMs?: number | null;
  subgroup?: string | null;
  fingerprint?: string | null;
  submittedAt?: string | null;
}

export interface ValidVwRespondent {
  id: string;
  tooCheap: number;
  bargain: number;
  expensive: number;
  tooExpensive: number;
  nmsBargainIntent?: number | null;
  nmsExpensiveIntent?: number | null;
  durationMs?: number | null;
  subgroup?: string | null;
  fingerprint?: string | null;
  submittedAt?: string | null;
}

export interface GgRespondent {
  id: string;
  maxAcceptedIndex: number;
  durationMs?: number | null;
  subgroup?: string | null;
}

export interface NmsWeights {
  definitely: number;
  probably: number;
  might: number;
  probablyNot: number;
  definitelyNot: number;
}

export interface CrossingPoint {
  value: number | null;
  estimable: boolean;
  crossingCount: number;
  crossings: number[];
  overlap?: { from: number; to: number } | null;
  note: string | null;
}

export interface VanWestendorpResult {
  n: number;
  convention: CurveConvention;
  grid: number[];
  curves: {
    tooCheap: number[];
    notCheap: number[];
    notExpensive: number[];
    tooExpensive: number[];
    bargain: number[];
    expensive: number[];
  };
  pmc: CrossingPoint;
  pme: CrossingPoint;
  opp: CrossingPoint;
  idp: CrossingPoint;
  acceptableRangeInverted: boolean;
  rangeWarning: string | null;
}

export interface NmsResult {
  n: number;
  weights: NmsWeights;
  customWeights: boolean;
  breakpoints: number[];
  trial: number[];
  revenue: number[];
  optimalTrialPrice: number | null;
  optimalRevenuePrice: number | null;
  peakRevenue: number | null;
  revenuePlateau: { from: number; to: number } | null;
  excludedMissingNms: number;
  intentHigherAtExpensive: number;
}

export interface GgElasticity {
  fromPrice: number;
  toPrice: number;
  value: number | null;
  label: "Elastic" | "Inelastic" | "Unit elastic" | "n/a";
}

export interface GaborGrangerResult {
  n: number;
  ladder: number[];
  demand: number[];
  smoothedDemand: number[] | null;
  revenue: number[];
  revenueMaximizingPrice: number | null;
  revenueMaximizingPriceNote: string | null;
  peakRevenue: number | null;
  revenuePlateauPrices: number[];
  elasticity: GgElasticity[];
  edgeOfRangeWarning: string | null;
  smoothed: boolean;
}

export interface ConfidenceInterval {
  low: number | null;
  high: number | null;
  level: 0.9 | 0.95;
  replicates: number;
  undefinedReplicates: number;
  suppressed: boolean;
  note: string | null;
}

export interface BootstrapResult {
  seed: number;
  generator: "mulberry32";
  replicates: number;
  level: 0.9 | 0.95;
  pmc: ConfidenceInterval;
  pme: ConfidenceInterval;
  opp: ConfidenceInterval;
  idp: ConfidenceInterval;
  nmsOptimalTrialPrice: ConfidenceInterval;
  nmsOptimalRevenuePrice: ConfidenceInterval;
  ggRevenueMaximizingPrice: ConfidenceInterval;
  bimodalRevenueNote: string | null;
}

export interface QcCounts {
  imported: number;
  valid: number;
  excludedIncomplete: number;
  excludedInvalidValue: number;
  excludedOutOfOrder: number;
  excludedMissingNms: number;
  softFlaggedSpeeders: number;
  softFlaggedOutliers: number;
  intentHigherAtExpensive: number;
  softFlaggedDuplicateFingerprints: number;
}

export interface RecommendedPrice {
  value: number | null;
  ruleApplied:
    | "nms_optimal_revenue_primary"
    | "opp_inside_pmc_pme"
    | "gg_revenue_maximizing";
  ci90: [number, number] | null;
  bootstrapReplicates: number;
  deterministicSeed: true;
  guardrailPmc: number | null;
  guardrailPme: number | null;
  ggCrosscheckPrice: number | null;
  optimalTrialPrice: number | null;
  idp: number | null;
}

export interface AnalysisSettings {
  mode: StudyMode;
  convention: CurveConvention;
  crossingPick: CrossingPick;
  nmsWeights: NmsWeights;
  nmsPreset: NmsWeightPreset;
  includeOutOfOrder: boolean;
  excludeFlaggedOutliers: boolean;
  bootstrapReplicates: number;
  ciLevel: 0.9 | 0.95;
  ggLadder: number[];
  ggSmooth: boolean;
  currency: string;
}

export interface AnalysisResult {
  mode: StudyMode;
  snapshotHash: string;
  settingsHash: string;
  settings: AnalysisSettings;
  qc: QcCounts;
  vanWestendorp: VanWestendorpResult | null;
  nms: NmsResult | null;
  gaborGranger: GaborGrangerResult | null;
  bootstrap: BootstrapResult | null;
  recommendedPrice: RecommendedPrice;
  flags: {
    revenuePlateau: boolean;
    divergenceWarning: boolean;
    nmsGgDivergencePct: number | null;
  };
  cleanVsRaw: {
    pmc: number | null;
    pme: number | null;
    opp: number | null;
    idp: number | null;
    nmsOptimalTrialPrice: number | null;
    nmsOptimalRevenuePrice: number | null;
  } | null;
  lowSampleWarning: string | null;
}
