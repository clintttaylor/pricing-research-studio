import { countRecentDeckExports, recordDeckExport } from "@/lib/store";

export const DECK_EXPORT_LIMIT = 10;
export const DECK_EXPORT_WINDOW_SECONDS = 3600;

export async function enforceDeckRateLimit(userId: string): Promise<{ ok: true } | { ok: false; retryAfter: number }> {
  const used = await countRecentDeckExports(userId);
  if (used >= DECK_EXPORT_LIMIT) {
    return { ok: false, retryAfter: DECK_EXPORT_WINDOW_SECONDS };
  }
  return { ok: true };
}

export async function noteDeckExport(userId: string, studyId: string, format: string): Promise<void> {
  await recordDeckExport(userId, studyId, format);
}
