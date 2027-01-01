import { defaultByop } from "@/lib/byop";
import { generateId, generateStudyCode } from "@/lib/ids";
import { deleteStudy, getStudy, insertStudy, listStudies, updateStudy } from "@/lib/store";
import type { StudyRecord } from "./types";
import { nextStatus, parseStudyWrite, type StudyWriteInput } from "./validate";
import type { StatusAction } from "./types";

export function blankStudy(input: {
  workspaceId: string;
  ownerUserId: string;
  write: StudyWriteInput;
  sourceBlueprint?: unknown;
}): StudyRecord {
  const now = new Date().toISOString();
  return {
    id: generateId("std"),
    workspaceId: input.workspaceId,
    ownerUserId: input.ownerUserId,
    title: input.write.title,
    studyCode: generateStudyCode(),
    mode: input.write.mode,
    status: "draft",
    productConcept: input.write.productConcept,
    currency: input.write.currency,
    billingCadence: input.write.billingCadence,
    priceLadder: input.write.priceLadder,
    nmsWeights: null,
    curveConvention: "original",
    bootstrapReplicates: 1000,
    ciLevel: 0.9,
    includeOutOfOrder: false,
    excludeFlaggedOutliers: false,
    splitSample: false,
    sourceBlueprint: input.sourceBlueprint ?? null,
    screenerQuestions: input.write.screenerQuestions,
    subgroupQuestions: input.write.subgroupQuestions,
    questionTexts: input.write.questionTexts,
    byop: input.write.byop ?? defaultByop(),
    targetCompletes: input.write.targetCompletes,
    screenerRedirectUrl: input.write.screenerRedirectUrl,
    firstFieldedAt: null,
    priceMin: input.write.priceMin,
    priceMax: input.write.priceMax,
    createdAt: now,
    updatedAt: now,
  };
}

export async function createStudy(workspaceId: string, ownerUserId: string, body: unknown) {
  const parsed = parseStudyWrite(body);
  if (!parsed.ok) return parsed;
  const study = blankStudy({ workspaceId, ownerUserId, write: parsed.value });
  await insertStudy(study);
  return { ok: true as const, study };
}

export async function patchStudy(study: StudyRecord, body: unknown) {
  if (study.status === "fielding" || study.status === "closed") {
    return { ok: false as const, errors: ["Pause the study before editing fielding settings."] };
  }
  const parsed = parseStudyWrite({
    title: study.title,
    mode: study.mode,
    productConcept: study.productConcept,
    currency: study.currency,
    billingCadence: study.billingCadence,
    priceLadder: study.priceLadder,
    screenerQuestions: study.screenerQuestions,
    subgroupQuestions: study.subgroupQuestions,
    questionTexts: study.questionTexts,
    byop: study.byop,
    targetCompletes: study.targetCompletes,
    screenerRedirectUrl: study.screenerRedirectUrl,
    ...(body && typeof body === "object" ? body : {}),
  });
  if (!parsed.ok) return parsed;
  if (study.firstFieldedAt && parsed.value.priceLadder && study.priceLadder) {
    const same =
      parsed.value.priceLadder.length === study.priceLadder.length &&
      parsed.value.priceLadder.every((price, index) => price === study.priceLadder?.[index]);
    if (!same) {
      return { ok: false as const, errors: ["The Gabor-Granger ladder is locked after fielding starts."] };
    }
  }
  const updated: StudyRecord = {
    ...study,
    ...parsed.value,
    productConcept: parsed.value.productConcept,
  };
  await updateStudy(updated);
  return { ok: true as const, study: updated };
}

export async function changeStudyStatus(study: StudyRecord, action: StatusAction) {
  const next = nextStatus(study.status, action);
  if (!next) return { ok: false as const, error: "That status change is not available." };
  const updated = {
    ...study,
    status: next,
    firstFieldedAt: next === "fielding" ? study.firstFieldedAt ?? new Date().toISOString() : study.firstFieldedAt,
  };
  await updateStudy(updated);
  return { ok: true as const, study: updated };
}

export { deleteStudy, getStudy, listStudies };
