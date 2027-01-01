export function prelaunchNoindexEnabled(
  value: string | undefined = process.env.PRELAUNCH_NOINDEX,
): boolean {
  return value === "true";
}

export const PRELAUNCH_ROBOTS_TAG = "noindex, nofollow";
