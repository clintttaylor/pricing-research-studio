import type { PricingBlueprint } from "@/lib/blueprints/validate";
import { defaultByop } from "@/lib/byop";
import { generateId, generateStudyCode } from "@/lib/ids";
import { defaultLadder } from "./validate";
import type { StudyRecord, SubgroupQuestion } from "./types";

export function studyFromBlueprint(input: {
  blueprint: PricingBlueprint;
  workspaceId: string;
  ownerUserId: string;
}): StudyRecord {
  const payload = input.blueprint.payload;
  const mode = payload.recommended_mode ?? "van_westendorp_nms";
  const needsGg = mode === "gabor_granger" || mode === "combined_vw_nms_gg";
  const subgroups: SubgroupQuestion[] =
    payload.subgroup_definitions && payload.subgroup_definitions.length >= 2
      ? [
          {
            id: "imported_segment",
            prompt: "Which group best describes you?",
            options: payload.subgroup_definitions.slice(0, 10).map((item) => ({
              id: item.key,
              label: item.label,
            })),
          },
        ]
      : [];
  const now = new Date().toISOString();
  return {
    id: generateId("std"),
    workspaceId: input.workspaceId,
    ownerUserId: input.ownerUserId,
    title: payload.product_concept.title,
    studyCode: generateStudyCode(),
    mode,
    status: "draft",
    productConcept: payload.product_concept,
    currency: payload.currency,
    billingCadence: payload.billing_cadence,
    priceLadder: needsGg ? payload.suggested_price_ladder ?? defaultLadder() : null,
    nmsWeights: null,
    curveConvention: "original",
    bootstrapReplicates: 1000,
    ciLevel: 0.9,
    includeOutOfOrder: false,
    excludeFlaggedOutliers: false,
    splitSample: false,
    sourceBlueprint: {
      source_app: input.blueprint.source_app,
      source_study_id: input.blueprint.source_study_id,
      exported_at: input.blueprint.exported_at,
      provenance: input.blueprint.provenance,
    },
    screenerQuestions: [],
    subgroupQuestions: subgroups,
    questionTexts: {
      conceptStatement: payload.product_concept.summary,
    },
    byop: defaultByop(),
    targetCompletes: null,
    screenerRedirectUrl: null,
    firstFieldedAt: null,
    priceMin: null,
    priceMax: null,
    createdAt: now,
    updatedAt: now,
  };
}
