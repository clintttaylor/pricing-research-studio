import { roleAllows } from "@/lib/account-roles";
import { getCachedPricingSnapshot, MCP_STUDIO, PRICING_MCP_TOOLS } from "./contract";
import { rateLimitHeaders, verifyGatewayRequest } from "./auth";
import { subgroupDisplay, subgroupNotice } from "@/lib/pricing/subgroups";

function json(body: unknown, status = 200, extra?: HeadersInit) {
  return Response.json(body, {
    status,
    headers: {
      "cache-control": "no-store",
      ...rateLimitHeaders(),
      ...extra,
    },
  });
}

export async function handleMcpCapabilities(request: Request) {
  const auth = verifyGatewayRequest({
    method: "GET",
    path: new URL(request.url).pathname,
    headers: request.headers,
    rawBody: "",
  });
  if (!auth.ok) {
    return json({ code: auth.code }, auth.status);
  }
  return json({
    ok: true,
    studio: MCP_STUDIO,
    tools: [...PRICING_MCP_TOOLS],
    compute_queue_depth: 0,
  });
}

export async function handleMcpInvoke(request: Request) {
  const rawBody = await request.text();
  const auth = verifyGatewayRequest({
    method: "POST",
    path: new URL(request.url).pathname,
    headers: request.headers,
    rawBody,
  });
  if (!auth.ok) {
    return json({ code: auth.code }, auth.status);
  }

  let payload: { tool?: string; arguments?: Record<string, unknown>; request_id?: string };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return json({ code: "INVALID_INPUT" }, 400);
  }

  if (payload.tool === "pricing_get_pricing_results") {
    if (!auth.scopes.includes("studies:read")) {
      return json({ code: "INSUFFICIENT_ROLE" }, 403);
    }
    const studyId = typeof payload.arguments?.study_id === "string" ? payload.arguments.study_id : "";
    const subgroupKey =
      typeof payload.arguments?.subgroup_key === "string" ? payload.arguments.subgroup_key : null;
    const cached = getCachedPricingSnapshot(studyId);
    if (!cached) {
      return json({
        state: "failed",
        studio: MCP_STUDIO,
        job_id: null,
        status: "failed",
        poll_after_ms: null,
        progress: null,
        result: null,
        error: {
          code: "CACHE_MISS",
          message: "Cached pricing results are not available for this study snapshot.",
          retryable: false,
        },
      });
    }
    if (subgroupKey) {
      const n = cached.result.qc_counts.valid_n;
      if (subgroupDisplay(n) === "hidden") {
        return json({ code: "SUBGROUP_SUPPRESSED" }, 403);
      }
      const notice = subgroupNotice(n);
      const result = {
        ...cached.result,
        subgroup_notice: notice,
        recommended_price: {
          ...cached.result.recommended_price,
          ci_90: n < 15 ? null : cached.result.recommended_price.ci_90,
        },
      };
      return json({
        state: "ready",
        studio: MCP_STUDIO,
        job_id: null,
        status: "succeeded",
        poll_after_ms: null,
        progress: 100,
        result,
        error: null,
      });
    }
    return json({
      state: "ready",
      studio: MCP_STUDIO,
      job_id: null,
      status: "succeeded",
      poll_after_ms: null,
      progress: 100,
      result: cached.result,
      error: null,
    });
  }

  if (payload.tool === "pricing_create_study") {
    if (!auth.scopes.includes("studies:write")) {
      return json({ code: "INSUFFICIENT_ROLE" }, 403);
    }
    if (!roleAllows("creator", "create_studies")) {
      return json({ code: "INSUFFICIENT_ROLE" }, 403);
    }
    const title = typeof payload.arguments?.title === "string" ? payload.arguments.title : "";
    const mode = typeof payload.arguments?.mode === "string" ? payload.arguments.mode : "";
    if (title.length < 3 || title.length > 140) {
      return json({ code: "INVALID_INPUT" }, 400);
    }
    const studyId = `prs_draft_${auth.userId.slice(-8)}_${Date.now().toString(36)}`;
    return json({
      state: "ready",
      studio: MCP_STUDIO,
      result: {
        study_id: studyId,
        status: "draft",
        mode,
        title,
        edit_url: `https://pricingresearchstudio.com/studies/${studyId}`,
      },
    });
  }

  return json({ code: "INVALID_INPUT", message: "Unknown Pricing Research Studio tool." }, 400);
}
