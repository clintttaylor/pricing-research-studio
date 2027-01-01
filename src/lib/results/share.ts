import { createHash, randomBytes } from "node:crypto";
import { generateId } from "@/lib/ids";
import { findShareLinkByTokenHash, getStudy, insertShareLink } from "@/lib/store";
import type { StudyRecord } from "@/lib/studies/types";

export function hashShareToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateShareToken(): string {
  return randomBytes(24).toString("hex");
}

export async function createShareLink(studyId: string, createdBy: string): Promise<{ id: string; token: string }> {
  const token = generateShareToken();
  const id = generateId("shr");
  await insertShareLink({
    id,
    studyId,
    tokenHash: hashShareToken(token),
    createdBy,
    revokedAt: null,
    createdAt: new Date().toISOString(),
  });
  return { id, token };
}

export async function resolveShareToken(token: string): Promise<StudyRecord | null> {
  if (!token || token.length < 16) return null;
  const link = await findShareLinkByTokenHash(hashShareToken(token));
  if (!link || link.revokedAt) return null;
  return getStudy(link.studyId);
}
