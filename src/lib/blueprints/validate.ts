const SOURCE_APPS = new Set(["maxdiff_studio", "choicebased_studio"]);
const CADENCES = new Set(["per_month", "per_seat_month", "per_year", "one_time"]);
const MODES = new Set([
  "van_westendorp",
  "van_westendorp_nms",
  "gabor_granger",
  "combined_vw_nms_gg",
]);
const N_BANDS = new Set(["<100", "100-299", "300-499", "500-999", "1000+"]);
const METHODS = new Set(["maxdiff_hb", "maxdiff_anchored_hb", "cbc_hb_mnl"]);
const DENYLIST_KEYS = [
  "email",
  "ip",
  "token",
  "secret",
  "password",
  "stripe_",
  "account_id",
  "user_id",
  "respondent",
  "completion_code",
  "redirect_url",
];
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const SECRET_RE = /(usr_[0-9a-f]{18}|mrs_sk_|sk_live_|cs_live_)/;
const SOURCE_STUDY_RE = /^bp_ref_[0-9a-f]{16}$/;
const MAX_BYTES = 256 * 1024;

export interface BlueprintValidationSuccess {
  ok: true;
  blueprint: PricingBlueprint;
}

export interface BlueprintValidationFailure {
  ok: false;
  errors: string[];
}

export type BlueprintValidationResult = BlueprintValidationSuccess | BlueprintValidationFailure;

export interface PricingBlueprint {
  schema_version: "1.0";
  exported_at: string;
  source_app: "maxdiff_studio" | "choicebased_studio";
  target_app: "pricing_research_studio";
  source_study_id: string;
  provenance: {
    source_study_title: string;
    source_method: "maxdiff_hb" | "maxdiff_anchored_hb" | "cbc_hb_mnl";
    valid_n_band: "<100" | "100-299" | "300-499" | "500-999" | "1000+";
    sanitized?: true;
  };
  payload: {
    recommended_mode?: "van_westendorp" | "van_westendorp_nms" | "gabor_granger" | "combined_vw_nms_gg";
    product_concept: {
      title: string;
      summary: string;
      winning_features?: string[];
      tier_description?: string;
    };
    currency: string;
    billing_cadence: "per_month" | "per_seat_month" | "per_year" | "one_time";
    suggested_price_ladder?: number[];
    subgroup_definitions?: Array<{ key: string; label: string; description?: string }>;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function collectKeys(value: unknown, keys: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys);
    return keys;
  }
  if (isRecord(value)) {
    for (const [key, nested] of Object.entries(value)) {
      keys.push(key);
      collectKeys(nested, keys);
    }
  }
  return keys;
}

function collectStrings(value: unknown, strings: string[] = []): string[] {
  if (typeof value === "string") strings.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collectStrings(item, strings));
  else if (isRecord(value)) Object.values(value).forEach((item) => collectStrings(item, strings));
  return strings;
}

function extraKeys(value: Record<string, unknown>, allowed: string[]): string[] {
  return Object.keys(value).filter((key) => !allowed.includes(key));
}

export function validateStudyBlueprint(input: unknown): BlueprintValidationResult {
  const errors: string[] = [];
  const serialized = JSON.stringify(input ?? null);
  if (serialized.length > MAX_BYTES) {
    errors.push("Blueprint payload exceeds 256 KB.");
  }
  if (!isRecord(input)) {
    return { ok: false, errors: ["Blueprint must be a JSON object."] };
  }

  const topAllowed = [
    "schema_version",
    "exported_at",
    "source_app",
    "target_app",
    "source_study_id",
    "provenance",
    "intake_metadata",
    "payload",
  ];
  for (const key of extraKeys(input, topAllowed)) {
    errors.push(`Unknown field: ${key}`);
  }

  if (input.schema_version !== "1.0") {
    errors.push('schema_version must be "1.0".');
  }
  if (typeof input.exported_at !== "string" || Number.isNaN(Date.parse(input.exported_at))) {
    errors.push("exported_at must be an ISO-8601 date-time.");
  }
  if (typeof input.source_app !== "string" || !SOURCE_APPS.has(input.source_app)) {
    errors.push("source_app must be maxdiff_studio or choicebased_studio.");
  }
  if (input.target_app !== "pricing_research_studio") {
    errors.push("target_app must be pricing_research_studio for this importer.");
  }
  if (typeof input.source_study_id !== "string" || !SOURCE_STUDY_RE.test(input.source_study_id)) {
    errors.push("source_study_id must match bp_ref_ followed by 16 lowercase hex characters.");
  }

  if (!isRecord(input.provenance)) {
    errors.push("provenance is required.");
  } else {
    for (const key of extraKeys(input.provenance, [
      "source_study_title",
      "source_method",
      "valid_n_band",
      "sanitized",
    ])) {
      errors.push(`Unknown provenance field: ${key}`);
    }
    if (
      typeof input.provenance.source_study_title !== "string" ||
      input.provenance.source_study_title.length < 1 ||
      input.provenance.source_study_title.length > 140
    ) {
      errors.push("provenance.source_study_title must be 1 to 140 characters.");
    }
    if (typeof input.provenance.source_method !== "string" || !METHODS.has(input.provenance.source_method)) {
      errors.push("provenance.source_method is invalid.");
    }
    if (typeof input.provenance.valid_n_band !== "string" || !N_BANDS.has(input.provenance.valid_n_band)) {
      errors.push("provenance.valid_n_band is invalid.");
    }
    if (input.provenance.sanitized !== undefined && input.provenance.sanitized !== true) {
      errors.push("provenance.sanitized must be true when present.");
    }
  }

  if (input.intake_metadata !== undefined) {
    if (!isRecord(input.intake_metadata)) {
      errors.push("intake_metadata must be an object.");
    } else {
      for (const key of extraKeys(input.intake_metadata, [
        "targetAudience",
        "secondarySegments",
        "geography",
        "sampleNotes",
      ])) {
        errors.push(`Unknown intake_metadata field: ${key}`);
      }
    }
  }

  if (!isRecord(input.payload)) {
    errors.push("payload is required.");
  } else {
    const payload = input.payload;
    for (const key of extraKeys(payload, [
      "recommended_mode",
      "product_concept",
      "currency",
      "billing_cadence",
      "suggested_price_ladder",
      "subgroup_definitions",
    ])) {
      errors.push(`Unknown payload field: ${key}`);
    }
    if (payload.recommended_mode !== undefined) {
      if (typeof payload.recommended_mode !== "string" || !MODES.has(payload.recommended_mode)) {
        errors.push("payload.recommended_mode is invalid.");
      }
    }
    if (!isRecord(payload.product_concept)) {
      errors.push("payload.product_concept is required.");
    } else {
      const concept = payload.product_concept;
      for (const key of extraKeys(concept, ["title", "summary", "winning_features", "tier_description"])) {
        errors.push(`Unknown product_concept field: ${key}`);
      }
      if (typeof concept.title !== "string" || concept.title.length < 3 || concept.title.length > 160) {
        errors.push("product_concept.title must be 3 to 160 characters.");
      }
      if (typeof concept.summary !== "string" || concept.summary.length < 10 || concept.summary.length > 2000) {
        errors.push("product_concept.summary must be 10 to 2000 characters.");
      }
    }
    if (typeof payload.currency !== "string" || !/^[A-Z]{3}$/.test(payload.currency)) {
      errors.push("currency must be an ISO-4217 uppercase code.");
    }
    if (typeof payload.billing_cadence !== "string" || !CADENCES.has(payload.billing_cadence)) {
      errors.push("billing_cadence is invalid.");
    }
    if (payload.suggested_price_ladder !== undefined) {
      const ladder = payload.suggested_price_ladder;
      if (!Array.isArray(ladder) || ladder.length < 5 || ladder.length > 9) {
        errors.push("suggested_price_ladder must contain 5 to 9 prices.");
      } else {
        for (let i = 0; i < ladder.length; i += 1) {
          if (typeof ladder[i] !== "number" || !(ladder[i] > 0)) {
            errors.push("suggested_price_ladder prices must be positive numbers.");
            break;
          }
          if (i > 0 && !(ladder[i] > (ladder[i - 1] as number))) {
            errors.push("suggested_price_ladder must be strictly ascending.");
            break;
          }
        }
      }
    }
    if (payload.subgroup_definitions !== undefined) {
      if (!Array.isArray(payload.subgroup_definitions) || payload.subgroup_definitions.length > 10) {
        errors.push("subgroup_definitions must be an array of at most 10 items.");
      } else {
        for (const item of payload.subgroup_definitions) {
          if (!isRecord(item)) {
            errors.push("Each subgroup definition must be an object.");
            break;
          }
          for (const key of extraKeys(item, ["key", "label", "description"])) {
            errors.push(`Unknown subgroup field: ${key}`);
          }
          if (typeof item.key !== "string" || !/^[a-z0-9_]{2,40}$/.test(item.key)) {
            errors.push("subgroup key must match ^[a-z0-9_]{2,40}$.");
          }
          if (typeof item.label !== "string" || item.label.length < 1 || item.label.length > 80) {
            errors.push("subgroup label must be 1 to 80 characters.");
          }
        }
      }
    }
  }

  for (const key of collectKeys(input)) {
    const lowered = key.toLowerCase();
    if (DENYLIST_KEYS.some((denied) => lowered === denied || lowered.includes(denied))) {
      errors.push(`Prohibited field present: ${key}`);
    }
  }
  for (const text of collectStrings(input)) {
    if (EMAIL_RE.test(text) || SECRET_RE.test(text)) {
      errors.push("Blueprint contains a prohibited email, user id, or secret pattern.");
      break;
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, blueprint: input as unknown as PricingBlueprint };
}
