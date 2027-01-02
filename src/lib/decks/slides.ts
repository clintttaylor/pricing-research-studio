import { CONFIDENCE_FOOTNOTE, DIVERGENCE_CALLOUT, RESULT_LABELS } from "@/lib/results/copy";
import type { StudyResultsPayload } from "@/lib/results/analyze-study";
import { cadencePhrase, ciText, money } from "./format";

export interface DeckSlide {
  title: string;
  bullets: string[];
}

export function buildDeckSlides(payload: StudyResultsPayload, generatedOn: string): DeckSlide[] {
  const { study, result } = payload;
  const currency = study.currency;
  const cadence = cadencePhrase(study.billingCadence);
  const level = result.settings.ciLevel === 0.95 ? "95%" : "90%";
  const rec = result.recommendedPrice;
  const recCi = rec.ci90
    ? `${level} confidence range: ${money(rec.ci90[0], currency)} to ${money(rec.ci90[1], currency)}`
    : result.lowSampleWarning ?? "Confidence range withheld";

  const slides: DeckSlide[] = [
    {
      title: study.title,
      bullets: [
        `Date: ${generatedOn}`,
        `Sample size: ${result.qc.valid} valid respondents`,
        `Recommended price: ${money(rec.value, currency)} ${cadence} (${recCi}).`,
        result.flags.divergenceWarning ? DIVERGENCE_CALLOUT : "",
        result.nms?.revenuePlateau
          ? `Revenue is within 1% of its peak from ${money(result.nms.revenuePlateau.from, currency)} to ${money(result.nms.revenuePlateau.to, currency)}.`
          : "",
        result.bootstrap?.bimodalRevenueNote ?? "",
        result.gaborGranger?.edgeOfRangeWarning ?? "",
        CONFIDENCE_FOOTNOTE,
      ].filter(Boolean),
    },
    {
      title: "The answer at a glance",
      bullets: [
        `${RESULT_LABELS.recommendedPrice}: ${money(rec.value, currency)} (${recCi})`,
        `${RESULT_LABELS.acceptableRange}: ${money(rec.guardrailPmc, currency)} to ${money(rec.guardrailPme, currency)}`,
        `${RESULT_LABELS.opp}: ${money(result.vanWestendorp?.opp.value, currency)} (${ciText(result.bootstrap?.opp, currency, level)})`,
        `${RESULT_LABELS.idp}: ${money(result.vanWestendorp?.idp.value, currency)} (${ciText(result.bootstrap?.idp, currency, level)})`,
        `${RESULT_LABELS.nmsOptimalRevenue}: ${money(result.nms?.optimalRevenuePrice, currency)} (${ciText(result.bootstrap?.nmsOptimalRevenuePrice, currency, level)})`,
        `${RESULT_LABELS.ggRevenueMax}: ${result.gaborGranger?.revenueMaximizingPriceNote ?? money(result.gaborGranger?.revenueMaximizingPrice, currency)} (${ciText(result.bootstrap?.ggRevenueMaximizingPrice, currency, level)})`,
        CONFIDENCE_FOOTNOTE,
      ],
    },
  ];

  if (result.vanWestendorp) {
    slides.push({
      title: "Van Westendorp price sensitivity",
      bullets: [
        "Four curves show the share of respondents who find each price too cheap, not cheap, not expensive, or too expensive.",
        `PMC: ${money(result.vanWestendorp.pmc.value, currency)} (${ciText(result.bootstrap?.pmc, currency, level)})`,
        `PME: ${money(result.vanWestendorp.pme.value, currency)} (${ciText(result.bootstrap?.pme, currency, level)})`,
        `OPP: ${money(result.vanWestendorp.opp.value, currency)} (${ciText(result.bootstrap?.opp, currency, level)})`,
        `IDP: ${money(result.vanWestendorp.idp.value, currency)} (${ciText(result.bootstrap?.idp, currency, level)})`,
        result.vanWestendorp.pmc.note ?? "",
        result.vanWestendorp.rangeWarning ?? "",
        "The acceptable range runs from PMC to PME. Crossing points use straight-line interpolation between neighboring answered prices.",
        CONFIDENCE_FOOTNOTE,
      ].filter(Boolean),
    });
  }

  if (result.nms) {
    slides.push({
      title: "Revenue view (NMS)",
      bullets: [
        "Purchase-likelihood answers turn the acceptable range into a trial curve and a revenue index.",
        `${RESULT_LABELS.nmsOptimalTrial}: ${money(result.nms.optimalTrialPrice, currency)} (${ciText(result.bootstrap?.nmsOptimalTrialPrice, currency, level)})`,
        `${RESULT_LABELS.nmsOptimalRevenue}: ${money(result.nms.optimalRevenuePrice, currency)} (${ciText(result.bootstrap?.nmsOptimalRevenuePrice, currency, level)})`,
        result.nms.revenuePlateau
          ? `Revenue is within 1% of its peak from ${money(result.nms.revenuePlateau.from, currency)} to ${money(result.nms.revenuePlateau.to, currency)}.`
          : "No revenue plateau was detected.",
        result.nms.customWeights ? "Custom purchase-likelihood weights applied." : "Default purchase-likelihood weights: 0.70 / 0.50 / 0.30 / 0.10 / 0.00.",
        "Revenue is an index, not a forecast of booked revenue.",
        CONFIDENCE_FOOTNOTE,
      ],
    });
  }

  if (result.gaborGranger) {
    slides.push({
      title: "Gabor-Granger demand and revenue",
      bullets: [
        "Demand is the share willing to buy at each tested price. Revenue multiplies price by demand.",
        `${RESULT_LABELS.ggRevenueMax} among the prices tested: ${result.gaborGranger.revenueMaximizingPriceNote ?? money(result.gaborGranger.revenueMaximizingPrice, currency)} (${ciText(result.bootstrap?.ggRevenueMaximizingPrice, currency, level)})`,
        result.gaborGranger.edgeOfRangeWarning ?? "The revenue peak sits inside the tested ladder.",
        ...result.gaborGranger.elasticity.map(
          (row) =>
            `Arc elasticity ${money(row.fromPrice, currency)} to ${money(row.toPrice, currency)}: ${row.value == null ? "n/a" : row.value.toFixed(3)} (${row.label})`,
        ),
        result.settings.ggSmooth ? "Smoothed (monotonic) demand is shown." : "Raw observed demand is shown.",
        CONFIDENCE_FOOTNOTE,
      ],
    });
  }

  if (study.mode === "combined_vw_nms_gg") {
    slides.push({
      title: "Method comparison",
      bullets: [
        `VW acceptable range: ${money(rec.guardrailPmc, currency)} to ${money(rec.guardrailPme, currency)}`,
        `NMS Optimal Revenue Price: ${money(result.nms?.optimalRevenuePrice, currency)}`,
        `Gabor-Granger Revenue-Maximizing Price: ${result.gaborGranger?.revenueMaximizingPriceNote ?? money(result.gaborGranger?.revenueMaximizingPrice, currency)}`,
        result.flags.divergenceWarning
          ? DIVERGENCE_CALLOUT
          : "NMS and Gabor-Granger recommendations are within 10% of each other.",
        "Lead with the NMS revenue peak, use Gabor-Granger as a discrete-ladder cross-check, and keep PMC to PME as the guardrail band.",
        CONFIDENCE_FOOTNOTE,
      ],
    });
  }

  slides.push({
    title: "Subgroup comparison",
    bullets:
      payload.subgroups.length === 0
        ? ["No subgroup questions were collected for this study."]
        : payload.subgroups.map((cut) => {
            if (cut.display === "hidden") {
              return `${cut.label}: hidden because N = ${cut.n} is below 5.`;
            }
            const price = money(cut.result?.recommendedPrice.value, currency);
            const range = cut.result?.recommendedPrice.ci90
              ? `${money(cut.result.recommendedPrice.ci90[0], currency)} to ${money(cut.result.recommendedPrice.ci90[1], currency)}`
              : "confidence range suppressed";
            return `${cut.label}: ${price} (${range}). N = ${cut.n}. ${cut.notice ?? ""}`.trim();
          }),
  });

  slides.push({
    title: "Sample, data quality, and methodology notes",
    bullets: [
      `Valid responses: ${result.qc.valid}`,
      `Hard exclusions, out of order: ${result.qc.excludedOutOfOrder}`,
      `Hard exclusions, incomplete: ${result.qc.excludedIncomplete}`,
      `Hard exclusions, invalid value: ${result.qc.excludedInvalidValue}`,
      `Soft-flagged speeders: ${result.qc.softFlaggedSpeeders} (kept unless excluded by the analyst)`,
      `Soft-flagged log-outliers: ${result.qc.softFlaggedOutliers} (kept unless excluded by the analyst)`,
      result.settings.excludeFlaggedOutliers
        ? `Excludes ${result.qc.softFlaggedOutliers} flagged outliers`
        : "Flagged outliers are kept in the default analysis.",
      `NMS weights: ${result.settings.nmsWeights.definitely} / ${result.settings.nmsWeights.probably} / ${result.settings.nmsWeights.might} / ${result.settings.nmsWeights.probablyNot} / ${result.settings.nmsWeights.definitelyNot}`,
      "Bootstrap settings: 1,000 resamples, deterministic seed, percentile confidence ranges.",
      "Methodology: https://pricingresearchstudio.com/methodology",
      CONFIDENCE_FOOTNOTE,
    ],
  });

  return slides;
}
