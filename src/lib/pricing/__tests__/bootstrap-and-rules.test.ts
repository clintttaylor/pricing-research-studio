import { describe, expect, it } from "vitest";
import { analyzeStudy } from "../analyze";
import { detectBimodalRevenue } from "../bootstrap";
import { flagSpeeders, flagVwOutliers } from "../qc";
import { recommendPrice } from "../recommended-price";
import { seedFromSnapshot, canonicalSnapshot } from "../snapshot";
import { subgroupDisplay, subgroupNotice } from "../subgroups";
import { DEFAULT_SETTINGS } from "../analyze";
import { bimodalVw, syntheticGg, syntheticVw } from "./fixtures";
import { defaultGgLadder } from "../gabor-granger";
import { analyzeVanWestendorp } from "../van-westendorp";
import { analyzeNms } from "../nms";
import { analyzeGaborGranger } from "../gabor-granger";

describe("QC, subgroups, and recommended price", () => {
  it("flags speeders only when at least 30 completes exist", () => {
    const short = flagSpeeders(Array.from({ length: 20 }, () => 10000));
    expect(short.applied).toBe(false);
    const durations = [...Array.from({ length: 29 }, () => 10000), 1000];
    const flagged = flagSpeeders(durations);
    expect(flagged.applied).toBe(true);
    expect(flagged.flagged).toBe(1);
  });

  it("soft-flags extreme log-IQR outliers and keeps them by default", () => {
    const rows = syntheticVw(40, 4);
    rows[0] = { ...rows[0], tooExpensive: 100000 };
    const flags = flagVwOutliers(rows);
    expect(flags.applied).toBe(true);
    expect(flags.flags[0]).toBe(true);
    const kept = analyzeStudy({
      vwRespondents: rows,
      settings: { mode: "van_westendorp", bootstrapReplicates: 20 },
    });
    expect(kept.qc.softFlaggedOutliers).toBeGreaterThan(0);
    expect(kept.qc.valid).toBe(40);
  });

  it("applies subgroup display thresholds", () => {
    expect(subgroupDisplay(30)).toBe("normal");
    expect(subgroupDisplay(20)).toBe("caution");
    expect(subgroupDisplay(10)).toBe("suppress_ci");
    expect(subgroupDisplay(4)).toBe("hidden");
    expect(subgroupNotice(4)).toBe("SUBGROUP_SUPPRESSED");
  });

  it("leads with NMS optimal revenue for VW+NMS and combined studies", () => {
    const vw = syntheticVw(80, 8);
    const ladder = defaultGgLadder(20, 80, 7);
    const gg = syntheticGg(80, 8, ladder);
    const vanWestendorp = analyzeVanWestendorp(vw);
    const nms = analyzeNms(vw);
    const gaborGranger = analyzeGaborGranger(gg, ladder);
    const combined = recommendPrice({
      mode: "combined_vw_nms_gg",
      vanWestendorp,
      nms,
      gaborGranger,
      bootstrap: null,
    });
    expect(combined.recommendedPrice.ruleApplied).toBe("nms_optimal_revenue_primary");
    expect(combined.recommendedPrice.value).toBe(nms.optimalRevenuePrice);
    expect(combined.recommendedPrice.ggCrosscheckPrice).toBe(gaborGranger.revenueMaximizingPrice);
    expect(combined.recommendedPrice.guardrailPmc).toBe(vanWestendorp.pmc.value);

    const vwOnly = recommendPrice({
      mode: "van_westendorp",
      vanWestendorp,
      nms: null,
      gaborGranger: null,
      bootstrap: null,
    });
    expect(vwOnly.recommendedPrice.ruleApplied).toBe("opp_inside_pmc_pme");
    expect(vwOnly.recommendedPrice.value).toBe(vanWestendorp.opp.value);

    const ggOnly = recommendPrice({
      mode: "gabor_granger",
      vanWestendorp: null,
      nms: null,
      gaborGranger,
      bootstrap: null,
    });
    expect(ggOnly.recommendedPrice.ruleApplied).toBe("gg_revenue_maximizing");
  });
});

describe("Bootstrap confidence intervals", () => {
  it("is deterministic for the same snapshot seed", () => {
    const rows = syntheticVw(60, 12);
    const first = analyzeStudy({
      vwRespondents: rows,
      settings: { mode: "van_westendorp_nms", bootstrapReplicates: 40 },
    });
    const second = analyzeStudy({
      vwRespondents: rows,
      settings: { mode: "van_westendorp_nms", bootstrapReplicates: 40 },
    });
    expect(first.snapshotHash).toBe(second.snapshotHash);
    expect(first.bootstrap?.seed).toBe(second.bootstrap?.seed);
    expect(first.bootstrap?.opp).toEqual(second.bootstrap?.opp);
    expect(first.bootstrap?.nmsOptimalRevenuePrice).toEqual(second.bootstrap?.nmsOptimalRevenuePrice);
  });

  it("suppresses confidence ranges below 15 respondents", () => {
    const result = analyzeStudy({
      vwRespondents: syntheticVw(12, 2),
      settings: { mode: "van_westendorp", bootstrapReplicates: 20 },
    });
    expect(result.bootstrap).toBeNull();
    expect(result.lowSampleWarning).toMatch(/Too few respondents/);
  });

  it("detects a bimodal revenue bootstrap distribution", () => {
    const values = [...Array.from({ length: 40 }, () => 40), ...Array.from({ length: 40 }, () => 70)];
    expect(detectBimodalRevenue(values, 49)).toMatch(/Two price levels/);
  });

  it("recovers a plausible acceptable range on synthetic log-normal data", () => {
    const rows = syntheticVw(400, 33);
    const result = analyzeVanWestendorp(rows);
    expect(result.pmc.value ?? 0).toBeGreaterThan(15);
    expect(result.pme.value ?? 0).toBeLessThan(90);
    expect(result.opp.value ?? 0).toBeGreaterThan(result.pmc.value ?? 0);
    expect(result.opp.value ?? 0).toBeLessThan(result.pme.value ?? 100);
  });

  it("records a revenue plateau or peak on bimodal NMS data", () => {
    const rows = bimodalVw(200, 44);
    const nms = analyzeNms(rows);
    expect(nms.optimalRevenuePrice).not.toBeNull();
    expect(nms.peakRevenue ?? 0).toBeGreaterThan(0);
  });
});

describe("performance", () => {
  it("runs N=2000 bootstrap analysis well under 2 seconds", () => {
    const rows = syntheticVw(2000, 2027);
    analyzeStudy({
      vwRespondents: rows.slice(0, 50),
      settings: { mode: "van_westendorp_nms", bootstrapReplicates: 5 },
    });
    const started = Date.now();
    const result = analyzeStudy({
      vwRespondents: rows,
      settings: { mode: "van_westendorp_nms", bootstrapReplicates: 1000 },
    });
    const elapsed = Date.now() - started;
    expect(result.bootstrap?.replicates).toBe(1000);
    expect(result.vanWestendorp?.opp.estimable).toBe(true);
    expect(elapsed).toBeLessThan(2000);
  });
});

describe("snapshot seed", () => {
  it("changes when analysis settings change", () => {
    const rows = syntheticVw(20, 1);
    const a = canonicalSnapshot({ vw: rows, settings: DEFAULT_SETTINGS });
    const b = canonicalSnapshot({
      vw: rows,
      settings: { ...DEFAULT_SETTINGS, ciLevel: 0.95 },
    });
    expect(seedFromSnapshot(a)).not.toBe(seedFromSnapshot(b));
  });
});
