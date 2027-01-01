import { SITE_NAME } from "./site";

export const FOOTER_ENDORSEMENT = "Part of Market Research Suite · MaxDiff Studio, LLC";

export function buildLlmsText(origin: string): string {
  return `# ${SITE_NAME}

> Pricing Research Studio helps product, pricing, and research teams run Van Westendorp Price Sensitivity Meter, Newton-Miller-Smith, and Gabor-Granger pricing studies, with confidence ranges on price recommendations and board-ready PPTX or PDF decks. Bring Your Own Panel. No panel fees from Pricing Research Studio. Pricing Research Studio is a product line of MaxDiff Studio, LLC.

## Key pages
- [Home](${origin}/): Product overview
- [Free pricing calculator](${origin}/calculator): Browser-based Van Westendorp and Newton-Miller-Smith calculator
- [Panel setup guides](${origin}/guides/panels): BYOP setup for Prolific, CloudResearch Connect, Cint Exchange/Lucid, PureSpectrum, Dynata, Toluna, and Bilendi/Maximiles
- [Bring your own panel](${origin}/help/byop): Entry URLs, five disposition redirects, and provider guides
- [Methodology](${origin}/methodology): Exact formulas, NMS weights, QC rules, and the independent Python/NumPy benchmark
- [Pricing](${origin}/pricing): Free, Per-Study, Team, and Agency plans
- [Help center](${origin}/help): Getting started, exports, BYOP, and FAQ

## Part of Market Research Suite

Market Research Suite (https://marketresearchsuite.com) is the umbrella from MaxDiff Studio, LLC that brings together three focused research Studios:

- MaxDiff Studio (https://maxdiffstudio.com): Prioritize features, messages, and ideas with MaxDiff (Best-Worst Scaling).
- ChoiceBased Studio (https://choicebasedstudio.com): Package products, tiers, and bundles with choice-based conjoint.
- Pricing Research Studio (https://pricingresearchstudio.com): Price offers and validate willingness to pay with Van Westendorp, Newton-Miller-Smith, and Gabor-Granger.

Each Studio works on its own, with its own site, sign-up, and billing. Legal entity: MaxDiff Studio, LLC.

## Contact
- hello@pricingresearchstudio.com
`;
}
