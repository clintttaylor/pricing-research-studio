export const MCP_STUDIO = "pricing_research_studio" as const;

export const PRICING_MCP_TOOLS = ["pricing_create_study", "pricing_get_pricing_results"] as const;
export type PricingMcpTool = (typeof PRICING_MCP_TOOLS)[number];

export const PRICING_MODES = [
  "van_westendorp",
  "van_westendorp_nms",
  "gabor_granger",
  "combined_vw_nms_gg",
] as const;

export interface PricingResultsPayload {
  mode: (typeof PRICING_MODES)[number];
  snapshot_hash: string;
  settings_hash: string;
  currency: string;
  billing_cadence: string;
  recommended_price: {
    value: number | null;
    rule_applied: string;
    ci_90: [number, number] | null;
    bootstrap_replicates: number;
    deterministic_seed: true;
    guardrail_pmc: number | null;
    guardrail_pme: number | null;
    gg_crosscheck_price: number | null;
  };
  flags: {
    revenue_plateau: boolean;
    divergence_warning: boolean;
    nms_gg_divergence_pct: number | null;
  };
  qc_counts: {
    valid_n: number;
    excluded_out_of_order: number;
    soft_flagged_speeders: number;
    soft_flagged_outliers: number;
  };
  subgroup_notice: string | null;
}

export interface CachedPricingSnapshot {
  studyId: string;
  workspaceId: string;
  snapshotHash: string;
  settingsHash: string;
  result: PricingResultsPayload;
}

const memoryCache = new Map<string, CachedPricingSnapshot>();

export function cacheKey(studyId: string, snapshotHash: string, settingsHash: string): string {
  return `${studyId}::${snapshotHash}::${settingsHash}`;
}

export function putCachedPricingSnapshot(snapshot: CachedPricingSnapshot): void {
  memoryCache.set(cacheKey(snapshot.studyId, snapshot.snapshotHash, snapshot.settingsHash), snapshot);
  memoryCache.set(snapshot.studyId, snapshot);
}

export function getCachedPricingSnapshot(
  studyId: string,
  snapshotHash?: string,
  settingsHash?: string,
): CachedPricingSnapshot | null {
  if (snapshotHash && settingsHash) {
    return memoryCache.get(cacheKey(studyId, snapshotHash, settingsHash)) ?? null;
  }
  return memoryCache.get(studyId) ?? null;
}

export function toPricingResultsPayload(input: {
  mode: PricingResultsPayload["mode"];
  snapshotHash: string;
  settingsHash: string;
  currency: string;
  billingCadence: string;
  recommended: {
    value: number | null;
    ruleApplied: string;
    ci90: [number, number] | null;
    bootstrapReplicates: number;
    guardrailPmc: number | null;
    guardrailPme: number | null;
    ggCrosscheckPrice: number | null;
  };
  flags: PricingResultsPayload["flags"];
  qc: {
    valid: number;
    excludedOutOfOrder: number;
    softFlaggedSpeeders: number;
    softFlaggedOutliers: number;
  };
  subgroupNotice?: string | null;
}): PricingResultsPayload {
  return {
    mode: input.mode,
    snapshot_hash: input.snapshotHash,
    settings_hash: input.settingsHash,
    currency: input.currency,
    billing_cadence: input.billingCadence,
    recommended_price: {
      value: input.recommended.value,
      rule_applied: input.recommended.ruleApplied,
      ci_90: input.recommended.ci90,
      bootstrap_replicates: input.recommended.bootstrapReplicates,
      deterministic_seed: true,
      guardrail_pmc: input.recommended.guardrailPmc,
      guardrail_pme: input.recommended.guardrailPme,
      gg_crosscheck_price: input.recommended.ggCrosscheckPrice,
    },
    flags: input.flags,
    qc_counts: {
      valid_n: input.qc.valid,
      excluded_out_of_order: input.qc.excludedOutOfOrder,
      soft_flagged_speeders: input.qc.softFlaggedSpeeders,
      soft_flagged_outliers: input.qc.softFlaggedOutliers,
    },
    subgroup_notice: input.subgroupNotice ?? null,
  };
}
