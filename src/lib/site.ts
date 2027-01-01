export const SITE_NAME = "Pricing Research Studio";
export const SITE_FALLBACK_ORIGIN = "https://pricingresearchstudio.com";
export const SITE_DESCRIPTION =
  "Run Van Westendorp, Newton-Miller-Smith, and Gabor-Granger pricing studies with confidence ranges on price recommendations. Bring Your Own Panel, with no panel fees from Pricing Research Studio.";

const ORIGIN_VARS = ["APP_URL", "NEXT_PUBLIC_APP_URL", "APP_ORIGIN"] as const;

export function publicSiteOrigin(): string {
  for (const name of ORIGIN_VARS) {
    const raw = process.env[name]?.trim();
    if (!raw) continue;
    try {
      const url = new URL(raw);
      if (url.protocol !== "https:" && url.protocol !== "http:") continue;
      if (url.username || url.password || url.search || url.hash) continue;
      if (url.pathname !== "/" && url.pathname !== "") continue;
      return url.origin;
    } catch {
      // Try the next configured origin, then the public fallback.
    }
  }
  return SITE_FALLBACK_ORIGIN;
}
