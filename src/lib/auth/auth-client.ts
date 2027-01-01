import { createHash, createHmac, randomBytes } from "node:crypto";
import { AUTH_BROKER_ORIGIN, PRS_ACCOUNT_COOKIE, PRS_SESSION_COOKIE } from "./public-paths";

export type StudioAppId =
  | "maxdiff_studio"
  | "choicebased_studio"
  | "pricing_research_studio";

export interface BrokerIdentity {
  id: string;
  email: string;
  displayName: string;
  emailVerifiedAt: string | null;
  passwordHash?: string;
  createdAt: string;
}

export type AuthBrokerResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; unreachable?: boolean };

export interface AuthClientConfig {
  baseUrl: string;
  app: StudioAppId;
  secret: string;
  keyId?: string;
  timeoutMs?: number;
  enabled?: boolean;
}

export const PRS_AUTH_APP = "pricing_research_studio" as const;
export { AUTH_BROKER_ORIGIN, PRS_ACCOUNT_COOKIE, PRS_SESSION_COOKIE };

export function prsCookieOptions(secure: boolean) {
  return {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    maxAge: 1209600,
  };
}

export function requestIsHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded) return forwarded === "https";
  const visitor = request.headers.get("cf-visitor");
  if (visitor?.includes("https")) return true;
  return new URL(request.url).protocol === "https:";
}

export class MrsAuthClient {
  private readonly baseUrl: string;
  private readonly app: StudioAppId;
  private readonly secret: string;
  private readonly keyId: string;
  private readonly timeoutMs: number;
  private readonly enabled: boolean;

  constructor(config: AuthClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.app = config.app;
    this.secret = config.secret;
    this.keyId = config.keyId ?? "v1";
    this.timeoutMs = config.timeoutMs ?? 2500;
    this.enabled = config.enabled ?? Boolean(config.baseUrl && config.secret);
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private sign(method: string, path: string, timestamp: string, nonce: string, body: string): string {
    const bodyHash = createHash("sha256").update(body).digest("hex");
    const canonical = [method.toUpperCase(), path, this.app, timestamp, nonce, bodyHash].join("\n");
    return createHmac("sha256", this.secret).update(canonical).digest("hex");
  }

  private async request<T>(method: "GET" | "POST", path: string, payload?: unknown): Promise<AuthBrokerResult<T>> {
    if (!this.enabled) {
      return { ok: false, status: 503, code: "BROKER_DISABLED", unreachable: true };
    }
    const body = payload === undefined ? "" : JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString("hex");
    const signature = this.sign(method, path, timestamp, nonce, body);

    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          "content-type": "application/json",
          "x-mrs-app": this.app,
          "x-mrs-key-id": this.keyId,
          "x-mrs-timestamp": timestamp,
          "x-mrs-nonce": nonce,
          "x-mrs-signature": signature,
        },
        body: method === "GET" ? undefined : body,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          code: typeof json.code === "string" ? json.code : "BROKER_ERROR",
          unreachable: res.status >= 502,
        };
      }
      return { ok: true, data: json as T };
    } catch {
      return { ok: false, status: 503, code: "BROKER_UNREACHABLE", unreachable: true };
    }
  }

  signup(input: {
    email: string;
    password: string;
    displayName: string;
    emailVerified?: boolean;
    clientIpHash?: string;
  }) {
    return this.request<{ user: BrokerIdentity; crossover: boolean; originApp: StudioAppId }>(
      "POST",
      "/v1/identities/signup",
      input,
    );
  }

  verifyPassword(input: { email: string; password: string; clientIpHash?: string }) {
    return this.request<{ valid: true; crossover: boolean; user: BrokerIdentity }>(
      "POST",
      "/v1/identities/verify-password",
      input,
    );
  }

  syncShadow(input: {
    id: string;
    email: string;
    passwordHash: string;
    displayName: string;
    emailVerifiedAt: string | null;
    createdAt: string;
  }) {
    return this.request<{ synced: boolean; user: BrokerIdentity }>(
      "POST",
      "/v1/identities/sync-shadow",
      input,
    );
  }

  markVerified(input: { userId: string; verifiedAt: string }) {
    return this.request<{ ok: true; emailVerifiedAt: string }>(
      "POST",
      "/v1/identities/mark-verified",
      input,
    );
  }

  updatePassword(input: { userId: string; passwordHash: string }) {
    return this.request<{ ok: true; passwordUpdatedAt: string }>(
      "POST",
      "/v1/identities/update-password",
      input,
    );
  }

  lookup(input: { userId?: string; email?: string }) {
    return this.request<{ user: BrokerIdentity & { apps: StudioAppId[] } }>(
      "POST",
      "/v1/identities/lookup",
      input,
    );
  }
}

export function getPrsAuthClient(overrides?: Partial<AuthClientConfig>): MrsAuthClient {
  const baseUrl = (overrides?.baseUrl ?? process.env.MRS_AUTH_BROKER_URL ?? AUTH_BROKER_ORIGIN).trim();
  const secret = (overrides?.secret ?? process.env.MRS_AUTH_BROKER_SECRET ?? "").trim();
  return new MrsAuthClient({
    baseUrl,
    app: "pricing_research_studio",
    secret,
    keyId: overrides?.keyId ?? process.env.MRS_AUTH_BROKER_KEY_ID ?? "v1",
    timeoutMs: overrides?.timeoutMs ?? 2500,
    enabled: overrides?.enabled ?? Boolean(baseUrl && secret),
  });
}
