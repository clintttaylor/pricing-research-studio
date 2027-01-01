const PUBLIC_EXACT = new Set([
  "/",
  "/calculator",
  "/methodology",
  "/pricing",
  "/llms.txt",
  "/api/health",
  "/login",
  "/signup",
]);

const PUBLIC_PREFIXES = [
  "/s/",
  "/share/",
  "/guides/panels",
  "/help/",
  "/api/survey/",
  "/api/share/",
  "/api/stripe/",
  "/methodology/",
];

export function isUnauthenticatedPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix.slice(0, -1) || pathname.startsWith(prefix));
}

export const PRS_SESSION_COOKIE = "prs_session";
export const PRS_ACCOUNT_COOKIE = "prs_account";
export const AUTH_BROKER_ORIGIN = "https://auth.marketresearchsuite.com";
