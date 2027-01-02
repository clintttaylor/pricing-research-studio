import type { NmsWeights } from "./types";

export const NMS_DEFAULT_WEIGHTS: NmsWeights = {
  definitely: 0.7,
  probably: 0.5,
  might: 0.3,
  probablyNot: 0.1,
  definitelyNot: 0,
};

export const NMS_OPINIONX_WEIGHTS: NmsWeights = {
  definitely: 0.8,
  probably: 0.6,
  might: 0.4,
  probablyNot: 0.2,
  definitelyNot: 0,
};

export const NMS_TOP_WEIGHTED: NmsWeights = {
  definitely: 0.8,
  probably: 0.5,
  might: 0.25,
  probablyNot: 0.1,
  definitelyNot: 0,
};

export const DEFAULT_BOOTSTRAP_REPLICATES = 1000;
export const DEFAULT_CI_LEVEL = 0.9 as const;
export const SPEEDER_MEDIAN_FRACTION = 0.35;
export const QC_MIN_N = 30;
export const SUBGROUP_CAUTION_N = 30;
export const SUBGROUP_SUPPRESS_CI_N = 15;
export const SUBGROUP_HIDE_N = 5;
export const OUTLIER_IQR_MULTIPLIER = 3;
export const REVENUE_PLATEAU_FRACTION = 0.01;
export const DIVERGENCE_THRESHOLD = 0.1;
export const BIMODAL_GAP_FRACTION = 0.05;
export const BIMODAL_SIDE_FRACTION = 0.2;
export const UNDEFINED_REPLICATE_LIMIT = 0.05;
export const EPS = 1e-12;
export const GG_ALL_ZERO_REVENUE_NOTE =
  "Not estimable (0% purchase intent at all tested prices)";
