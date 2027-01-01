import { createHash } from "node:crypto";
import { describe, expect, it, beforeEach } from "vitest";
import { validateStudyBlueprint } from "../blueprints/validate";
import {
  BYOP_ROUND_TRIP_ID,
  byopAdmission,
  defaultByop,
  providerPreset,
  resolveByopRedirect,
  simulateByopRoundTrip,
} from "../byop";
import { buildReconciliationCsv, neutralizeCsvCell } from "../byop-reconcile";
import { analyzeCalculatorText } from "../calculator/analyze";
import { parseCalculatorTable } from "../calculator/parse";
import { sha256Hex } from "../calculator/sha256";
import { SURVEY_COPY } from "../copy/survey";
import { studyFromBlueprint } from "../studies/from-blueprint";
import { combinedOrder } from "../survey/flow";
import { validateVwDraft, validateVwField } from "../survey/order-validation";
import { startSurvey, advanceSurvey, completeSurvey } from "../survey/runtime";
import { resetMemoryState } from "../store/memory";
import { insertStudy } from "../store";
import { blankStudy } from "../studies/service";
import { parseStudyWrite } from "../studies/validate";

const validBlueprint = {
  schema_version: "1.0",
  exported_at: "2027-01-01T21:50:00.000Z",
  source_app: "choicebased_studio",
  target_app: "pricing_research_studio",
  source_study_id: "bp_ref_3c7e19b4d0a82f61",
  provenance: {
    source_study_title: "Q1 SaaS Packaging & Tier Conjoint",
    source_method: "cbc_hb_mnl",
    valid_n_band: "300-499",
    sanitized: true,
  },
  payload: {
    recommended_mode: "combined_vw_nms_gg",
    product_concept: {
      title: "Pro Automation Tier",
      summary: "Winning conjoint bundle combining workflow builder, SSO, and priority support.",
    },
    currency: "USD",
    billing_cadence: "per_month",
    suggested_price_ladder: [29, 39, 49, 59, 69, 79, 99],
    subgroup_definitions: [
      { key: "company_size_smb", label: "SMB (50-150 employees)" },
      { key: "company_size_midmarket", label: "Mid-Market (151-500 employees)" },
    ],
  },
};

function request(): Request {
  return new Request("https://pricingresearchstudio.com/api/survey/start", {
    headers: { "cf-connecting-ip": "203.0.113.10" },
  });
}

describe("survey order validation copy", () => {
  it("uses the locked inline messages for strict ascending prices", () => {
    const draft = { tooCheap: "45", bargain: "40", expensive: "60", tooExpensive: "80" };
    expect(validateVwField("bargain", draft, "USD")).toBe(
      SURVEY_COPY.bargainAboveTooCheap("$40.00", "$45.00"),
    );
    expect(validateVwField("tooCheap", draft, "USD")).toBeNull();
    expect(
      validateVwField("expensive", { tooCheap: "20", bargain: "40", expensive: "40", tooExpensive: "80" }, "USD"),
    ).toContain("Two prices cannot be the same.");
    expect(validateVwField("tooCheap", { ...draft, tooCheap: "" }, "USD")).toBe("Please enter a price.");
    expect(validateVwField("tooCheap", { ...draft, tooCheap: "0" }, "USD")).toBe(
      "Please enter a price greater than zero.",
    );
    expect(validateVwField("tooCheap", { ...draft, tooCheap: "abc" }, "USD")).toBe(
      "Please enter a price using numbers only.",
    );
    expect(validateVwField("tooCheap", { ...draft, tooCheap: "10.123" }, "USD")).toBe(
      "Please enter a price with no more than 2 decimal places.",
    );
    const ok = validateVwDraft(
      { tooCheap: "20", bargain: "30", expensive: "45", tooExpensive: "60" },
      "USD",
    );
    expect(Object.values(ok).every((value) => value === null)).toBe(true);
  });
});

describe("BYOP redirects and duplicates", () => {
  it("falls blank Duplicate back to Screenout and isolates simulated sessions", () => {
    const config = {
      ...providerPreset("dynata"),
      enabled: true,
      redirects: { ...providerPreset("dynata").redirects, duplicate: "" },
    };
    expect(resolveByopRedirect(config, "duplicate", { respondentId: "psid-1" })).toBe(
      "https://dkr1.ssisurveys.com/projects/end?rst=2&psid=psid-1",
    );
    expect(resolveByopRedirect(config, "completed", { respondentId: "psid-1", simulated: true })).toBeNull();
    const bothBlank = {
      ...defaultByop(),
      redirects: { ...defaultByop().redirects, duplicate: "", screenout: "" },
    };
    expect(resolveByopRedirect(bothBlank, "duplicate", { respondentId: "abc" })).toBeNull();
  });

  it("resumes in-progress ids and blocks terminated duplicates by default", () => {
    const config = defaultByop();
    expect(config.blockDuplicates).toBe(true);
    expect(config.requireRespondentId).toBe(false);
    expect(config.autoAppendRid).toBe(true);
    expect(config.treatFlaggedAsQualityFail).toBe(false);
    expect(byopAdmission({ config, respondentId: "abc", alreadyTerminated: true })).toEqual({
      allow: false,
      disposition: "duplicate",
    });
    expect(
      byopAdmission({ config, respondentId: "abc", alreadyTerminated: true, simulated: true }),
    ).toEqual({ allow: true });
  });

  it("previews all five exits with TEST_12345", () => {
    const preview = simulateByopRoundTrip(providerPreset("purespectrum"), BYOP_ROUND_TRIP_ID);
    expect(preview.redirects.completed).toContain("st=21");
    expect(preview.redirects.completed).toContain("TEST_12345");
    expect(preview.redirects.duplicate).toContain("st=30");
  });

  it("neutralizes spreadsheet formulas while preserving numeric negatives", () => {
    expect(neutralizeCsvCell("=1+1")).toBe("'=1+1");
    expect(neutralizeCsvCell("-12.5")).toBe("-12.5");
    expect(neutralizeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    const csv = buildReconciliationCsv(
      [
        {
          id: "ses_1",
          respondentId: "rid-1",
          status: "completed",
          byopOutcome: "completed",
          byopRedirectUrl: "https://example.com/done",
          qualityStatus: "clean",
          softFlags: [],
          startedAt: "2027-01-01T00:00:00.000Z",
          submittedAt: "2027-01-01T00:01:00.000Z",
          durationMs: 12000,
          entryParams: { rid: "rid-1" },
          isTest: false,
        },
        {
          id: "ses_test",
          respondentId: "TEST_12345",
          status: "completed",
          byopOutcome: "completed",
          byopRedirectUrl: null,
          qualityStatus: "clean",
          softFlags: [],
          startedAt: "2027-01-01T00:00:00.000Z",
          submittedAt: "2027-01-01T00:01:00.000Z",
          durationMs: 1000,
          entryParams: {},
          isTest: true,
        },
      ],
      [],
    );
    expect(csv).toContain("rid-1");
    expect(csv).not.toContain("TEST_12345");
  });
});

describe("blueprint import", () => {
  it("creates a combined study from a validated ChoiceBased Studio blueprint", () => {
    const validated = validateStudyBlueprint(validBlueprint);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    const study = studyFromBlueprint({
      blueprint: validated.blueprint,
      workspaceId: "wsp_1",
      ownerUserId: "usr_aaaaaaaaaaaaaaaaaa",
    });
    expect(study.mode).toBe("combined_vw_nms_gg");
    expect(study.priceLadder).toEqual([29, 39, 49, 59, 69, 79, 99]);
    expect(study.subgroupQuestions[0]?.options).toHaveLength(2);
    expect(validateStudyBlueprint({ ...validBlueprint, email: "a@b.com" }).ok).toBe(false);
  });
});

describe("calculator logic", () => {
  it("reports exact import counts and original VW points", () => {
    const text = [
      "too_cheap,bargain,expensive,too_expensive,nms_bargain,nms_expensive",
      "20,30,45,60,1,2",
      "18,28,42,58,2,3",
      "22,33,48,70,1,3",
      "10,10,20,30,1,2",
      "5,,20,30,1,2",
      "-1,10,20,30,1,2",
    ].join("\n");
    const parsed = parseCalculatorTable(text);
    expect(parsed.summaryText).toBe(
      "Imported 6 rows. Valid: 3. Excluded: 3 (incomplete 1, invalid value 1, out of order 1).",
    );
    const result = analyzeCalculatorText(text);
    expect(result.vanWestendorp?.n).toBe(3);
    expect(result.nms?.n).toBe(3);
    expect(result.bootstrap).toBeNull();
  });

  it("matches Node SHA-256 for calculator seeds", () => {
    expect(sha256Hex("pricing")).toBe(createHash("sha256").update("pricing").digest("hex"));
  });
});

describe("survey runtime", () => {
  beforeEach(() => {
    resetMemoryState();
  });

  async function seedStudy(mode: "combined_vw_nms_gg" | "van_westendorp_nms" = "combined_vw_nms_gg") {
    const parsed = parseStudyWrite({
      title: "Price study",
      mode,
      productConcept: { title: "Pro Tier", summary: "A workflow product for operations teams." },
      currency: "USD",
      billingCadence: "per_month",
      priceLadder: [20, 30, 40, 50, 60, 70, 80],
      byop: {
        ...defaultByop(),
        redirects: {
          completed: "https://panel.example/done",
          screenout: "https://panel.example/screen",
          qualityFail: "https://panel.example/quality",
          overQuota: "https://panel.example/quota",
          duplicate: "",
        },
      },
    });
    if (!parsed.ok) throw new Error(parsed.errors.join(" "));
    const study = blankStudy({
      workspaceId: "wsp_1",
      ownerUserId: "usr_aaaaaaaaaaaaaaaaaa",
      write: parsed.value,
    });
    study.status = "fielding";
    await insertStudy(study);
    return study;
  }

  it("runs combined studies in VW then NMS then GG order and blocks illogical prices", async () => {
    const study = await seedStudy();
    expect(combinedOrder(study)).toEqual([
      "welcome",
      "vw",
      "nms_bargain",
      "nms_expensive",
      "gg_transition",
      "gg",
      "complete",
    ]);
    const started = await startSurvey({
      studyCode: study.studyCode,
      search: "?rid=resp-1",
      request: request(),
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const token = started.session.sessionToken;
    await advanceSurvey({ token, action: "begin" });
    const bad = await advanceSurvey({
      token,
      action: "vw",
      payload: { tooCheap: "40", bargain: "30", expensive: "50", tooExpensive: "70" },
    });
    expect(bad.ok).toBe(false);
    const vw = await advanceSurvey({
      token,
      action: "vw",
      payload: { tooCheap: "20", bargain: "30", expensive: "45", tooExpensive: "70" },
    });
    expect(vw.ok && vw.session.currentStep).toBe("nms_bargain");
    await advanceSurvey({ token, action: "nms", payload: { which: "bargain", intent: 1 } });
    const nms = await advanceSurvey({ token, action: "nms", payload: { which: "expensive", intent: 3 } });
    expect(nms.ok && nms.session.currentStep).toBe("gg_transition");
    const gg = await advanceSurvey({ token, action: "gg_continue" });
    expect(gg.ok && gg.session.currentStep).toBe("gg");
    if (!gg.ok) return;
    const startIndex = (gg.session.ggState as { startIndex: number }).startIndex;
    expect([3, 4, 5]).toContain(startIndex);
  });

  it("resumes in-progress respondent ids and treats a finished id as Duplicate", async () => {
    const study = await seedStudy("van_westendorp_nms");
    const first = await startSurvey({
      studyCode: study.studyCode,
      search: "?rid=resp-dup",
      request: request(),
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const resumed = await startSurvey({
      studyCode: study.studyCode,
      search: "?rid=resp-dup",
      request: request(),
    });
    expect(resumed.ok && resumed.session.id).toBe(first.session.id);
    const token = first.session.sessionToken;
    await advanceSurvey({ token, action: "begin" });
    await advanceSurvey({
      token,
      action: "vw",
      payload: { tooCheap: "20", bargain: "30", expensive: "45", tooExpensive: "70" },
    });
    await advanceSurvey({ token, action: "nms", payload: { which: "bargain", intent: 2 } });
    await advanceSurvey({ token, action: "nms", payload: { which: "expensive", intent: 3 } });
    const done = await completeSurvey(token);
    expect(done.ok && done.session.status).toBe("completed");
    expect(done.ok && done.session.byopRedirectUrl).toContain("https://panel.example/done");
    const duplicate = await startSurvey({
      studyCode: study.studyCode,
      search: "?rid=resp-dup",
      request: request(),
    });
    expect(duplicate.ok).toBe(false);
    if (duplicate.ok) return;
    expect(duplicate.disposition).toBe("duplicate");
    expect(duplicate.redirectUrl).toContain("https://panel.example/screen");
  });

  it("keeps test sessions out of real completes and live redirects", async () => {
    const study = await seedStudy("van_westendorp_nms");
    const started = await startSurvey({
      studyCode: study.studyCode,
      search: "?rid=TEST_12345",
      test: true,
      request: request(),
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const token = started.session.sessionToken;
    await advanceSurvey({ token, action: "begin" });
    await advanceSurvey({
      token,
      action: "vw",
      payload: { tooCheap: "20", bargain: "30", expensive: "45", tooExpensive: "70" },
    });
    await advanceSurvey({ token, action: "nms", payload: { which: "bargain", intent: 2 } });
    await advanceSurvey({ token, action: "nms", payload: { which: "expensive", intent: 3 } });
    const done = await completeSurvey(token);
    expect(done.ok && done.session.isTest).toBe(true);
    expect(done.ok && done.session.byopRedirectUrl).toBeNull();
    expect(done.ok && done.session.answers.previewRedirectUrl).toContain("https://panel.example/done");
  });
});
