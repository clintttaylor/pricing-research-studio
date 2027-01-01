import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isUnauthenticatedPublicPath } from "@/lib/auth/public-paths";
import { PRELAUNCH_ROBOTS_TAG, prelaunchNoindexEnabled } from "@/lib/prelaunch";

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  if (prelaunchNoindexEnabled()) {
    response.headers.set("X-Robots-Tag", PRELAUNCH_ROBOTS_TAG);
  }
  // Public respondent, share, calculator, and health routes never redirect to SSO.
  if (isUnauthenticatedPublicPath(request.nextUrl.pathname)) {
    response.headers.set("x-prs-public-route", "1");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
