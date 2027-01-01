import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const seenNonces = new Map<string, number>();
const NONCE_TTL_MS = 5 * 60 * 1000;

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function gatewayCanonicalString(input: {
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  userId: string;
  scopes: string;
  rawBody: string;
}): string {
  return [
    input.method.toUpperCase(),
    input.path,
    input.timestamp,
    input.nonce,
    input.userId,
    input.scopes,
    sha256Hex(input.rawBody),
  ].join("\n");
}

export function signGatewayCanonical(secret: string, canonical: string): string {
  return createHmac("sha256", secret).update(canonical).digest("hex");
}

function pruneNonces(now: number) {
  for (const [nonce, expires] of seenNonces) {
    if (expires <= now) seenNonces.delete(nonce);
  }
}

export interface GatewayAuthSuccess {
  ok: true;
  userId: string;
  scopes: string[];
  keyId: string;
}

export interface GatewayAuthFailure {
  ok: false;
  status: number;
  code: string;
}

export function verifyGatewayRequest(input: {
  method: string;
  path: string;
  headers: Headers;
  rawBody: string;
  secret?: string;
  nowMs?: number;
}): GatewayAuthSuccess | GatewayAuthFailure {
  const secret = (input.secret ?? process.env.MRS_MCP_BACKEND_SECRET ?? "").trim();
  if (!secret) {
    return { ok: false, status: 503, code: "STUDIO_UNAVAILABLE" };
  }

  const keyId = input.headers.get("x-mrs-gateway-key-id")?.trim() ?? "";
  const timestamp = input.headers.get("x-mrs-gateway-timestamp")?.trim() ?? "";
  const nonce = input.headers.get("x-mrs-gateway-nonce")?.trim() ?? "";
  const userId = input.headers.get("x-mrs-gateway-user-id")?.trim() ?? "";
  const scopes = input.headers.get("x-mrs-gateway-scopes")?.trim() ?? "";
  const signature = input.headers.get("x-mrs-gateway-signature")?.trim() ?? "";

  if (!keyId || !timestamp || !nonce || !userId || !signature) {
    return { ok: false, status: 401, code: "INVALID_SIGNATURE" };
  }
  if (!/^usr_[0-9a-f]{18}$/.test(userId)) {
    return { ok: false, status: 401, code: "INVALID_SIGNATURE" };
  }
  if (!/^[0-9a-f]{32}$/.test(nonce)) {
    return { ok: false, status: 401, code: "INVALID_SIGNATURE" };
  }

  const nowMs = input.nowMs ?? Date.now();
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowMs / 1000 - ts) > 300) {
    return { ok: false, status: 401, code: "INVALID_SIGNATURE" };
  }

  pruneNonces(nowMs);
  if (seenNonces.has(nonce)) {
    return { ok: false, status: 401, code: "INVALID_SIGNATURE" };
  }

  const canonical = gatewayCanonicalString({
    method: input.method,
    path: input.path,
    timestamp,
    nonce,
    userId,
    scopes,
    rawBody: input.rawBody,
  });
  const expected = signGatewayCanonical(secret, canonical);
  const left = Buffer.from(signature, "hex");
  const right = Buffer.from(expected, "hex");
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return { ok: false, status: 401, code: "INVALID_SIGNATURE" };
  }

  seenNonces.set(nonce, nowMs + NONCE_TTL_MS);
  return {
    ok: true,
    userId,
    scopes: scopes.split(/\s+/).filter(Boolean),
    keyId,
  };
}

export function rateLimitHeaders(limit = 60, remaining = 59): HeadersInit {
  return {
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(remaining),
    "X-RateLimit-Reset": String(Math.floor(Date.now() / 1000) + 60),
  };
}
