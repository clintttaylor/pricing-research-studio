import { createHmac, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isUnauthenticatedPublicPath } from "../auth/public-paths";
import { MrsAuthClient } from "../auth/auth-client";
import { validateStudyBlueprint } from "../blueprints/validate";
import { clientAddress } from "../client-ip";
import { gatewayCanonicalString, sha256Hex, verifyGatewayRequest } from "../mcp/auth";
import { buildLlmsText, FOOTER_ENDORSEMENT } from "../public-copy";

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
      winning_features: ["Multi-Step Workflow Builder"],
    },
    currency: "USD",
    billing_cadence: "per_month",
    suggested_price_ladder: [29, 39, 49, 59, 69, 79, 99],
    subgroup_definitions: [{ key: "company_size_smb", label: "SMB (50-150 employees)" }],
  },
};

describe("public routes and client address", () => {
  it("never treats respondent, share, calculator, or health routes as SSO redirects", () => {
    for (const path of [
      "/s/abc123",
      "/share/token",
      "/calculator",
      "/methodology",
      "/guides/panels/prolific",
      "/help/byop",
      "/pricing",
      "/llms.txt",
      "/api/survey/start",
      "/api/health",
      "/login",
      "/signup",
    ]) {
      expect(isUnauthenticatedPublicPath(path)).toBe(true);
    }
    expect(isUnauthenticatedPublicPath("/studies")).toBe(false);
    expect(isUnauthenticatedPublicPath("/api/auth/me")).toBe(false);
  });

  it("prefers cf-connecting-ip over x-forwarded-for", () => {
    const request = new Request("https://pricingresearchstudio.com/api/health", {
      headers: {
        "cf-connecting-ip": "203.0.113.10",
        "x-forwarded-for": "198.51.100.20, 192.0.2.1",
      },
    });
    expect(clientAddress(request)).toBe("203.0.113.10");
  });
});

describe("study blueprint validator", () => {
  it("accepts the frozen ChoiceBased Studio to Pricing Research Studio example", () => {
    const result = validateStudyBlueprint(validBlueprint);
    expect(result.ok).toBe(true);
  });

  it("rejects PII, unknown fields, and unsorted ladders", () => {
    expect(validateStudyBlueprint({ ...validBlueprint, email: "a@b.com" }).ok).toBe(false);
    expect(
      validateStudyBlueprint({
        ...validBlueprint,
        payload: { ...validBlueprint.payload, suggested_price_ladder: [49, 29, 39, 59, 69] },
      }).ok,
    ).toBe(false);
    expect(
      validateStudyBlueprint({
        ...validBlueprint,
        source_study_id: "study_internal_1",
      }).ok,
    ).toBe(false);
  });
});

describe("auth client and MCP signatures", () => {
  it("constructs a disabled client when the broker secret is missing", () => {
    const client = new MrsAuthClient({
      baseUrl: "https://auth.marketresearchsuite.com",
      app: "pricing_research_studio",
      secret: "",
      enabled: false,
    });
    expect(client.isEnabled()).toBe(false);
  });

  it("accepts a valid gateway HMAC and rejects a replayed nonce", () => {
    const secret = "test-mcp-secret";
    const nonce = randomBytes(16).toString("hex");
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({ tool: "pricing_get_pricing_results", arguments: { study_id: "s1" } });
    const canonical = gatewayCanonicalString({
      method: "POST",
      path: "/api/mcp-backend/invoke",
      timestamp,
      nonce,
      userId: "usr_4f8a1c9b2e7d03a512",
      scopes: "studies:read",
      rawBody: body,
    });
    const signature = createHmac("sha256", secret).update(canonical).digest("hex");
    const headers = new Headers({
      "x-mrs-gateway-key-id": "v1",
      "x-mrs-gateway-timestamp": timestamp,
      "x-mrs-gateway-nonce": nonce,
      "x-mrs-gateway-user-id": "usr_4f8a1c9b2e7d03a512",
      "x-mrs-gateway-scopes": "studies:read",
      "x-mrs-gateway-signature": signature,
    });
    const first = verifyGatewayRequest({
      method: "POST",
      path: "/api/mcp-backend/invoke",
      headers,
      rawBody: body,
      secret,
    });
    expect(first.ok).toBe(true);
    const replay = verifyGatewayRequest({
      method: "POST",
      path: "/api/mcp-backend/invoke",
      headers,
      rawBody: body,
      secret,
    });
    expect(replay.ok).toBe(false);
    expect(sha256Hex("")).toHaveLength(64);
  });
});

describe("public copy hygiene", () => {
  it("uses the suite footer endorsement and llms.txt rules", () => {
    expect(FOOTER_ENDORSEMENT).toBe("Part of Market Research Suite · MaxDiff Studio, LLC");
    const text = buildLlmsText("https://pricingresearchstudio.com");
    expect(text.startsWith("# Pricing Research Studio")).toBe(true);
    expect(text).toContain("## Part of Market Research Suite");
    expect(text).not.toMatch(/—/);
    expect(text.toLowerCase()).not.toContain("founder");
    expect(text.toLowerCase()).not.toContain(["g", "rok"].join(""));
  });
});
