import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeEach } from "vitest";
import { resetMemoryState } from "../store/memory";
import { createUserWithWorkspace, insertStudy, updateWorkspaceBilling } from "../store";
import { blankStudy } from "../studies/service";
import { subgroupDisplay, subgroupNotice } from "../pricing/subgroups";
import { createShareLink, resolveShareToken } from "../results/share";
import { buildStudyResults } from "../results/analyze-study";
import { buildPptxDeck } from "../decks/pptx";
import { buildPdfDeck } from "../decks/pdf";
import { containsForbiddenVendor } from "../decks/scrub";
import { applyStripeEvent, constructWebhookEvent } from "../billing/stripe";
import { PLAN_CATALOG } from "../billing/plans";
import { FAQ_ITEMS } from "../help/faq";
import { defaultByop } from "../byop";
import { neutralizeCsvCell } from "../byop-reconcile";
import { rawResponsesCsv } from "../results/csv";
import type { StudyResultsPayload } from "../results/analyze-study";
import Stripe from "stripe";

function samplePayload(): StudyResultsPayload {
  return {
    study: {
      id: "std_test",
      title: "Sample pricing study",
      mode: "combined_vw_nms_gg",
      currency: "USD",
      billingCadence: "per_month",
      subgroupQuestions: [],
    },
    settings: {
      mode: "combined_vw_nms_gg",
      convention: "original",
      crossingPick: "median",
      nmsWeights: { definitely: 0.7, probably: 0.5, might: 0.3, probablyNot: 0.1, definitelyNot: 0 },
      nmsPreset: "default",
      includeOutOfOrder: false,
      excludeFlaggedOutliers: false,
      bootstrapReplicates: 1000,
      ciLevel: 0.9,
      ggLadder: [29, 39, 49],
      ggSmooth: false,
      currency: "USD",
    },
    result: {
      mode: "combined_vw_nms_gg",
      snapshotHash: "sha256:abc",
      settingsHash: "sha256:def",
      settings: {
        mode: "combined_vw_nms_gg",
        convention: "original",
        crossingPick: "median",
        nmsWeights: { definitely: 0.7, probably: 0.5, might: 0.3, probablyNot: 0.1, definitelyNot: 0 },
        nmsPreset: "default",
        includeOutOfOrder: false,
        excludeFlaggedOutliers: false,
        bootstrapReplicates: 1000,
        ciLevel: 0.9,
        ggLadder: [29, 39, 49],
        ggSmooth: false,
        currency: "USD",
      },
      qc: {
        imported: 40,
        valid: 36,
        excludedIncomplete: 1,
        excludedInvalidValue: 1,
        excludedOutOfOrder: 2,
        excludedMissingNms: 0,
        softFlaggedSpeeders: 1,
        softFlaggedOutliers: 2,
        intentHigherAtExpensive: 0,
        softFlaggedDuplicateFingerprints: 0,
      },
      vanWestendorp: null,
      nms: null,
      gaborGranger: null,
      bootstrap: null,
      recommendedPrice: {
        value: 49,
        ruleApplied: "nms_optimal_revenue_primary",
        ci90: [44, 55],
        bootstrapReplicates: 1000,
        deterministicSeed: true,
        guardrailPmc: 32,
        guardrailPme: 59,
        ggCrosscheckPrice: 46,
        optimalTrialPrice: 39,
        idp: 47,
      },
      flags: { revenuePlateau: true, divergenceWarning: true, nmsGgDivergencePct: 12 },
      cleanVsRaw: null,
      lowSampleWarning: null,
    },
    qcDetail: {
      validN: 36,
      excludedOutOfOrder: 2,
      softFlaggedSpeeders: 1,
      softFlaggedOutliers: 2,
    },
    subgroups: [],
    cached: false,
  };
}

describe("PR3 results, decks, share links, billing, and public copy", () => {
  beforeEach(() => {
    resetMemoryState();
  });

  it("applies subgroup display thresholds", () => {
    expect(subgroupDisplay(30)).toBe("normal");
    expect(subgroupDisplay(29)).toBe("caution");
    expect(subgroupNotice(20)).toBe("Small group (N = 20): interpret with care.");
    expect(subgroupDisplay(14)).toBe("suppress_ci");
    expect(subgroupNotice(10)).toBe("Too few respondents for reliable estimates (N = 10)");
    expect(subgroupDisplay(4)).toBe("hidden");
  });

  it("isolates share tokens to one study and honors revocation", async () => {
    const { user, workspace } = await createUserWithWorkspace({
      email: "owner@example.com",
      passwordHash: "x",
      displayName: "Owner",
    });
    await updateWorkspaceBilling(workspace.id, { plan: "team" });
    const studyA = blankStudy({
      workspaceId: workspace.id,
      ownerUserId: user.id,
      write: {
        title: "Study A title",
        mode: "van_westendorp",
        productConcept: { title: "A", summary: "Concept A" },
        currency: "USD",
        billingCadence: "per_month",
        priceLadder: null,
        screenerQuestions: [],
        subgroupQuestions: [],
        questionTexts: {},
        byop: defaultByop(),
        targetCompletes: null,
        screenerRedirectUrl: null,
        priceMin: null,
        priceMax: null,
      },
    });
    const studyB = { ...studyA, id: "std_other", studyCode: "othercode1", title: "Study B title" };
    await insertStudy(studyA);
    await insertStudy(studyB);
    const share = await createShareLink(studyA.id, user.id);
    const resolved = await resolveShareToken(share.token);
    expect(resolved?.id).toBe(studyA.id);
    expect(resolved?.id).not.toBe(studyB.id);
    expect(await resolveShareToken("not-a-real-token-value")).toBeNull();
  });

  it("builds PPTX and PDF decks without vendor metadata", async () => {
    const payload = samplePayload();
    const pptx = await buildPptxDeck(payload, "2027-01-01");
    const pdf = await buildPdfDeck(payload, "2027-01-01");
    expect(pptx.subarray(0, 2).toString()).toBe("PK");
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    expect(containsForbiddenVendor(pptx.toString("utf8"))).toBe(false);
    expect(containsForbiddenVendor(pdf.toString("latin1"))).toBe(false);
    expect(pptx.toString("utf8")).not.toMatch(/grok/i);
    expect(pdf.toString("latin1")).not.toMatch(/grok/i);
  });

  it("rejects Stripe webhooks with a bad signature and accepts a signed payload", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_placeholder";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret";
    const payload = JSON.stringify({
      id: "evt_test",
      object: "event",
      type: "checkout.session.completed",
      data: { object: { id: "cs_test", metadata: {} } },
    });
    expect(() => constructWebhookEvent(payload, "bad")).toThrow();
    const header = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: "whsec_test_secret",
    });
    const event = constructWebhookEvent(payload, header);
    expect(event.type).toBe("checkout.session.completed");
    await applyStripeEvent(event);
  });

  it("keeps locked pricing copy and FAQ answers", () => {
    expect(PLAN_CATALOG.per_study.priceLabel).toBe("$149 per study");
    expect(PLAN_CATALOG.team_month.priceLabel).toBe("$199/mo");
    expect(PLAN_CATALOG.agency_year.priceLabel).toBe("$4,490/yr");
    expect(FAQ_ITEMS.length).toBeGreaterThan(3);
    const methodology = readFileSync(path.join(process.cwd(), "src/app/methodology/page.tsx"), "utf8");
    const pricing = readFileSync(path.join(process.cwd(), "src/app/pricing/page.tsx"), "utf8");
    const faq = readFileSync(path.join(process.cwd(), "src/app/help/faq/page.tsx"), "utf8");
    expect(methodology).toContain("0.70");
    expect(methodology).toContain("Python/NumPy");
    expect(methodology).not.toMatch(/grok/i);
    expect(pricing).toContain("$99 Q1 2027 introductory rate");
    expect(pricing).toContain("$1,490/yr");
    expect(pricing).not.toMatch(/Founder/);
    expect(pricing).not.toMatch(/—/);
    expect(faq).toContain("FAQPage");
  });

  it("neutralizes CSV formulas while preserving numeric negatives", () => {
    expect(neutralizeCsvCell("=1+1")).toBe("'=1+1");
    expect(neutralizeCsvCell("-12.5")).toBe("-12.5");
    const csv = rawResponsesCsv([
      {
        id: "ses_1",
        studyId: "std",
        respondentId: "=CMD",
        status: "completed",
        disposition: "completed",
        isTest: false,
        durationMs: 1000,
        tooCheap: 10,
        bargain: 20,
        expensive: 30,
        tooExpensive: 40,
        nmsBargainIntent: 1,
        nmsExpensiveIntent: 2,
        ggMaxAcceptedIndex: 1,
        ggStartIndex: 1,
        answers: {},
        entryParams: {},
        exclusionReason: null,
        softFlags: [],
        startedAt: "2027-01-01T00:00:00.000Z",
        submittedAt: "2027-01-01T00:01:00.000Z",
        currentStep: "complete",
        ggState: null,
        byopOutcome: null,
        byopRedirectUrl: null,
        fingerprint: null,
        sessionToken: "tok",
        firstQuestionAt: null,
        qualityStatus: "clean",
      },
    ]);
    expect(csv).toContain("'=CMD");
  });

  it("builds empty study results without throwing", async () => {
    const { user, workspace } = await createUserWithWorkspace({
      email: "analyst@example.com",
      passwordHash: "x",
      displayName: "Analyst",
    });
    const study = blankStudy({
      workspaceId: workspace.id,
      ownerUserId: user.id,
      write: {
        title: "Empty study title",
        mode: "van_westendorp_nms",
        productConcept: { title: "P", summary: "S" },
        currency: "USD",
        billingCadence: "per_month",
        priceLadder: null,
        screenerQuestions: [],
        subgroupQuestions: [],
        questionTexts: {},
        byop: defaultByop(),
        targetCompletes: null,
        screenerRedirectUrl: null,
        priceMin: null,
        priceMax: null,
      },
    });
    await insertStudy(study);
    const payload = await buildStudyResults(study);
    expect(payload.result.qc.valid).toBe(0);
  });
});
