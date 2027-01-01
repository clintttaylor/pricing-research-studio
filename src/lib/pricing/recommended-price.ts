import { DIVERGENCE_THRESHOLD } from "./constants";
import type {
  BootstrapResult,
  GaborGrangerResult,
  NmsResult,
  RecommendedPrice,
  StudyMode,
  VanWestendorpResult,
} from "./types";

function ciPair(interval: { low: number | null; high: number | null; suppressed: boolean } | undefined): [number, number] | null {
  if (!interval || interval.suppressed || interval.low === null || interval.high === null) return null;
  return [interval.low, interval.high];
}

export function divergencePct(nms: number, gg: number): number {
  return (Math.abs(nms - gg) / Math.min(nms, gg)) * 100;
}

export function recommendPrice(input: {
  mode: StudyMode;
  vanWestendorp: VanWestendorpResult | null;
  nms: NmsResult | null;
  gaborGranger: GaborGrangerResult | null;
  bootstrap: BootstrapResult | null;
}): {
  recommendedPrice: RecommendedPrice;
  flags: {
    revenuePlateau: boolean;
    divergenceWarning: boolean;
    nmsGgDivergencePct: number | null;
  };
} {
  const pmc = input.vanWestendorp?.pmc.value ?? null;
  const pme = input.vanWestendorp?.pme.value ?? null;
  const nmsRevenue = input.nms?.optimalRevenuePrice ?? null;
  const ggPrice = input.gaborGranger?.revenueMaximizingPrice ?? null;
  const plateau = Boolean(input.nms?.revenuePlateau) || (input.gaborGranger?.revenuePlateauPrices.length ?? 0) > 1;

  let nmsGgDivergencePct: number | null = null;
  let divergenceWarning = false;
  if (nmsRevenue !== null && ggPrice !== null && nmsRevenue > 0 && ggPrice > 0) {
    nmsGgDivergencePct = divergencePct(nmsRevenue, ggPrice);
    divergenceWarning = Math.abs(nmsRevenue - ggPrice) / Math.min(nmsRevenue, ggPrice) > DIVERGENCE_THRESHOLD;
  }

  if (input.mode === "gabor_granger") {
    return {
      recommendedPrice: {
        value: ggPrice,
        ruleApplied: "gg_revenue_maximizing",
        ci90: ciPair(input.bootstrap?.ggRevenueMaximizingPrice),
        bootstrapReplicates: input.bootstrap?.replicates ?? 0,
        deterministicSeed: true,
        guardrailPmc: null,
        guardrailPme: null,
        ggCrosscheckPrice: ggPrice,
        optimalTrialPrice: null,
        idp: null,
      },
      flags: {
        revenuePlateau: plateau,
        divergenceWarning: false,
        nmsGgDivergencePct: null,
      },
    };
  }

  if (input.mode === "van_westendorp") {
    return {
      recommendedPrice: {
        value: input.vanWestendorp?.opp.value ?? null,
        ruleApplied: "opp_inside_pmc_pme",
        ci90: ciPair(input.bootstrap?.opp),
        bootstrapReplicates: input.bootstrap?.replicates ?? 0,
        deterministicSeed: true,
        guardrailPmc: pmc,
        guardrailPme: pme,
        ggCrosscheckPrice: null,
        optimalTrialPrice: null,
        idp: input.vanWestendorp?.idp.value ?? null,
      },
      flags: {
        revenuePlateau: false,
        divergenceWarning: false,
        nmsGgDivergencePct: null,
      },
    };
  }

  return {
    recommendedPrice: {
      value: nmsRevenue,
      ruleApplied: "nms_optimal_revenue_primary",
      ci90: ciPair(input.bootstrap?.nmsOptimalRevenuePrice),
      bootstrapReplicates: input.bootstrap?.replicates ?? 0,
      deterministicSeed: true,
      guardrailPmc: pmc,
      guardrailPme: pme,
      ggCrosscheckPrice: input.mode === "combined_vw_nms_gg" ? ggPrice : null,
      optimalTrialPrice: input.nms?.optimalTrialPrice ?? null,
      idp: input.vanWestendorp?.idp.value ?? null,
    },
    flags: {
      revenuePlateau: plateau,
      divergenceWarning,
      nmsGgDivergencePct,
    },
  };
}
