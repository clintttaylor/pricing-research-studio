export const BYOP_PANEL_MARKUP = 0;
export const BYOP_ROUND_TRIP_ID = "TEST_12345";
export const FREE_REAL_COMPLETE_CAP = 25;

export const BYOP_PROVIDERS = [
  "custom",
  "purespectrum",
  "cint",
  "prolific",
  "cloudresearch",
  "dynata",
  "toluna",
  "bilendi",
] as const;

export type ByopProvider = (typeof BYOP_PROVIDERS)[number];

export type ByopDisposition =
  | "completed"
  | "screenout"
  | "quality_fail"
  | "over_quota"
  | "duplicate";

export interface ByopRedirects {
  completed: string;
  screenout: string;
  qualityFail: string;
  overQuota: string;
  duplicate: string;
}

export interface ByopConfig {
  enabled: boolean;
  provider: ByopProvider;
  staging: boolean;
  respondentIdParam: string;
  extraParams: string[];
  redirects: ByopRedirects;
  autoAppendRid: boolean;
  passThroughParams: boolean;
  blockDuplicates: boolean;
  requireRespondentId: boolean;
  treatFlaggedAsQualityFail: boolean;
}

const PARAM = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;

const PLACEHOLDER_NAMES = [
  "RID",
  "id",
  "transaction_id",
  "psid",
  "gid",
  "m",
  "PROLIFIC_PID",
  "participantId",
  "PROJECT_TOKEN",
];

export const BYOP_PROVIDER_LABELS: Record<ByopProvider, string> = {
  custom: "Custom",
  purespectrum: "PureSpectrum",
  cint: "Cint Exchange / Lucid",
  prolific: "Prolific",
  cloudresearch: "CloudResearch Connect",
  dynata: "Dynata",
  toluna: "Toluna",
  bilendi: "Bilendi / Maximiles",
};

export function defaultByop(): ByopConfig {
  return {
    enabled: true,
    provider: "custom",
    staging: false,
    respondentIdParam: "rid",
    extraParams: [],
    redirects: { completed: "", screenout: "", qualityFail: "", overQuota: "", duplicate: "" },
    autoAppendRid: true,
    passThroughParams: false,
    blockDuplicates: true,
    requireRespondentId: false,
    treatFlaggedAsQualityFail: false,
  };
}

function spectrumHost(staging: boolean): string {
  return staging ? "https://staging.spectrumsurveys.com" : "https://spectrumsurveys.com";
}

function spectrumRedirects(staging: boolean): ByopRedirects {
  const host = spectrumHost(staging);
  return {
    completed: `${host}/surveydone?st=21&transaction_id={RID}`,
    screenout: `${host}/surveydone?st=18&transaction_id={RID}`,
    qualityFail: `${host}/surveydone?st=20&transaction_id={RID}`,
    overQuota: `${host}/surveydone?st=17&transaction_id={RID}`,
    duplicate: `${host}/surveydone?st=30&transaction_id={RID}`,
  };
}

export function prolificCompleteUrl(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return "";
  return `https://app.prolific.com/submissions/complete?cc=${encodeURIComponent(trimmed)}`;
}

export function prolificCodeFromUrl(url: string): string {
  try {
    return new URL(url).searchParams.get("cc") ?? "";
  } catch {
    return "";
  }
}

export function bilendiRedirects(projectToken: string): ByopRedirects {
  const token = encodeURIComponent(projectToken.trim());
  if (!token) {
    return { completed: "", screenout: "", qualityFail: "", overQuota: "", duplicate: "" };
  }
  return {
    completed: `https://survey.maximiles.com/complete?p=${token}&m={m}`,
    screenout: `https://survey.maximiles.com/screenout?p=${token}&m={m}`,
    qualityFail: `https://survey.maximiles.com/quality?p=${token}&m={m}`,
    overQuota: `https://survey.maximiles.com/quotasfull?p=${token}&m={m}`,
    duplicate: "",
  };
}

export function bilendiTokenFromUrl(url: string): string {
  try {
    return new URL(url).searchParams.get("p") ?? "";
  } catch {
    return "";
  }
}

export function providerPreset(provider: ByopProvider, staging = false): ByopConfig {
  const base = defaultByop();
  if (provider === "purespectrum") {
    return {
      ...base,
      provider,
      staging,
      respondentIdParam: "transaction_id",
      redirects: spectrumRedirects(staging),
    };
  }
  if (provider === "cint") {
    return { ...base, provider, respondentIdParam: "rid" };
  }
  if (provider === "prolific") {
    return {
      ...base,
      provider,
      respondentIdParam: "PROLIFIC_PID",
      extraParams: ["STUDY_ID", "SESSION_ID"],
    };
  }
  if (provider === "cloudresearch") {
    return {
      ...base,
      provider,
      respondentIdParam: "participantId",
      extraParams: ["projectId", "assignmentId"],
    };
  }
  if (provider === "dynata") {
    return {
      ...base,
      provider,
      respondentIdParam: "psid",
      extraParams: ["age", "gender", "region"],
      redirects: {
        completed: "https://dkr1.ssisurveys.com/projects/end?rst=1&psid={psid}",
        screenout: "https://dkr1.ssisurveys.com/projects/end?rst=2&psid={psid}",
        qualityFail: "https://dkr1.ssisurveys.com/projects/end?rst=2&qflag=1&psid={psid}",
        overQuota: "https://dkr1.ssisurveys.com/projects/end?rst=3&psid={psid}",
        duplicate: "",
      },
    };
  }
  if (provider === "toluna") {
    return {
      ...base,
      provider,
      respondentIdParam: "gid",
      redirects: {
        completed: "https://ups.surveyrouter.com/TrafficUI/MSCUI/SOQualified.aspx?GID={gid}",
        screenout: "https://ups.surveyrouter.com/TrafficUI/MSCUI/SOTerminated.aspx?GID={gid}",
        qualityFail: "https://ups.surveyrouter.com/TrafficUI/MSCUI/SOTerminated.aspx?GID={gid}",
        overQuota: "https://ups.surveyrouter.com/TrafficUI/MSCUI/SOQuotafull.aspx?GID={gid}",
        duplicate: "",
      },
    };
  }
  if (provider === "bilendi") {
    return { ...base, provider, respondentIdParam: "m" };
  }
  return base;
}

export function redirectProblem(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "Use a full http or https URL.";
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return "Only http and https links are allowed.";
  }
  if (parsed.username || parsed.password) return "Remove credentials from the redirect URL.";
  return null;
}

function cleanParam(value: string): string | null {
  const trimmed = value.trim();
  return PARAM.test(trimmed) ? trimmed : null;
}

export function normalizeByop(input: unknown): { config: ByopConfig } | { error: string } {
  if (!input || typeof input !== "object") return { error: "BYOP settings are missing." };
  const raw = input as Partial<ByopConfig> & { redirects?: Partial<ByopRedirects> };
  const provider = BYOP_PROVIDERS.includes(raw.provider as ByopProvider)
    ? (raw.provider as ByopProvider)
    : null;
  if (!provider) return { error: "Choose a panel provider." };
  const respondentIdParam = cleanParam(String(raw.respondentIdParam ?? ""));
  if (!respondentIdParam) return { error: "Respondent ID parameter must start with a letter." };
  const extraParams: string[] = [];
  for (const name of Array.isArray(raw.extraParams) ? raw.extraParams : []) {
    const cleaned = cleanParam(String(name));
    if (!cleaned) return { error: "Extra parameter names must start with a letter." };
    if (cleaned !== respondentIdParam && !extraParams.includes(cleaned)) extraParams.push(cleaned);
  }
  const redirects: ByopRedirects = {
    completed: String(raw.redirects?.completed ?? "").trim(),
    screenout: String(raw.redirects?.screenout ?? "").trim(),
    qualityFail: String(raw.redirects?.qualityFail ?? "").trim(),
    overQuota: String(raw.redirects?.overQuota ?? "").trim(),
    duplicate: String(raw.redirects?.duplicate ?? "").trim(),
  };
  for (const url of Object.values(redirects)) {
    if (url.length > 500) return { error: "Redirect URLs can be at most 500 characters." };
    const problem = redirectProblem(url);
    if (problem) return { error: problem };
  }
  return {
    config: {
      enabled: raw.enabled !== false,
      provider,
      staging: provider === "purespectrum" && raw.staging === true,
      respondentIdParam,
      extraParams: extraParams.slice(0, 8),
      redirects,
      autoAppendRid: raw.autoAppendRid !== false,
      passThroughParams: raw.passThroughParams === true,
      blockDuplicates: raw.blockDuplicates !== false,
      requireRespondentId: raw.requireRespondentId === true,
      treatFlaggedAsQualityFail: raw.treatFlaggedAsQualityFail === true,
    },
  };
}

export function parseByop(value: unknown): ByopConfig {
  const parsed = normalizeByop(value && typeof value === "object" && Object.keys(value as object).length > 0 ? value : defaultByop());
  if ("config" in parsed) return parsed.config;
  return defaultByop();
}

function placeholderFor(param: string): string {
  if (param === "transaction_id") return "[TRANSACTION_ID]";
  if (param === "rid") return "{RID}";
  if (param === "PROLIFIC_PID" || param === "STUDY_ID" || param === "SESSION_ID") return `{{%${param}%}}`;
  if (param === "participantId") return "[participantId]";
  if (param === "psid" || param === "gid" || param === "m") return `{${param}}`;
  return `{${param}}`;
}

export function byopEntryUrl(origin: string, studyCode: string, config: ByopConfig): string | null {
  const base = origin.trim().replace(/\/$/, "");
  if (!base.startsWith("http://") && !base.startsWith("https://")) return null;
  const params = [config.respondentIdParam, ...config.extraParams];
  const query = params.map((name) => `${encodeURIComponent(name)}=${placeholderFor(name)}`).join("&");
  return `${base}/s/${encodeURIComponent(studyCode)}?${query}`;
}

function tokenVariants(name: string): string[] {
  const variants = new Set<string>([name, name.toLowerCase(), name.toUpperCase()]);
  const tokens: string[] = [];
  for (const variant of variants) {
    tokens.push(`{${variant}}`, `{{${variant}}}`, `[%${variant}%]`, `{{%${variant}%}}`);
  }
  return tokens;
}

function ridTokens(param?: string): string[] {
  const names = [...PLACEHOLDER_NAMES];
  if (param && !names.includes(param)) names.push(param);
  return [...new Set(names.flatMap(tokenVariants))].sort((a, b) => b.length - a.length);
}

function applyRid(url: string, respondentId: string, param?: string): { url: string; replaced: boolean } {
  const encoded = encodeURIComponent(respondentId);
  let replaced = false;
  let next = url;
  for (const token of ridTokens(param)) {
    if (!next.includes(token)) continue;
    replaced = true;
    next = next.split(token).join(encoded);
  }
  return { url: next, replaced };
}

export function unfilledByopPlaceholders(url: string): string[] {
  const found = new Set<string>();
  for (const token of ridTokens()) {
    if (url.includes(token)) found.add(token);
  }
  if (/\{PROJECT_TOKEN\}/i.test(url) || /[?&]p=(?:\{|%7B)/i.test(url)) found.add("{PROJECT_TOKEN}");
  if (/[?&]cc=(?:&|$)/i.test(url)) found.add("completion code");
  return [...found];
}

export function resolveByopRedirect(
  config: ByopConfig,
  disposition: ByopDisposition,
  input: {
    respondentId: string | null;
    entryParams?: Record<string, string>;
    simulated?: boolean;
    screenerRedirectUrl?: string | null;
  },
): string | null {
  if (!config.enabled || input.simulated) return null;
  const key =
    disposition === "completed"
      ? "completed"
      : disposition === "screenout"
        ? "screenout"
        : disposition === "quality_fail"
          ? "qualityFail"
          : disposition === "over_quota"
            ? "overQuota"
            : "duplicate";
  let template = config.redirects[key].trim();
  if (!template && disposition === "duplicate") template = config.redirects.screenout.trim();
  if (!template && disposition === "screenout") template = (input.screenerRedirectUrl ?? "").trim();
  if (!template) return null;
  const respondentId = (input.respondentId ?? "").trim();
  const applied = respondentId
    ? applyRid(template, respondentId, config.respondentIdParam)
    : { url: template, replaced: false };
  let parsed: URL;
  try {
    parsed = new URL(applied.url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (config.autoAppendRid && respondentId && !applied.replaced && !parsed.searchParams.has(config.respondentIdParam)) {
    parsed.searchParams.set(config.respondentIdParam, respondentId);
  }
  if (config.passThroughParams && input.entryParams) {
    for (const [name, value] of Object.entries(input.entryParams)) {
      if (!PARAM.test(name) || name === config.respondentIdParam) continue;
      if (!parsed.searchParams.has(name)) parsed.searchParams.set(name, value.slice(0, 200));
    }
  }
  return parsed.toString();
}

export function simulateByopRoundTrip(
  config: ByopConfig,
  respondentId: string,
): {
  redirects: Record<ByopDisposition, string | null>;
  warnings: string[];
} {
  const sample = { ...config, enabled: true };
  const entryParams = Object.fromEntries(config.extraParams.map((name) => [name, `sample_${name}`]));
  const dispositions: ByopDisposition[] = [
    "completed",
    "screenout",
    "quality_fail",
    "over_quota",
    "duplicate",
  ];
  const redirects = Object.fromEntries(
    dispositions.map((disposition) => [
      disposition,
      resolveByopRedirect(sample, disposition, {
        respondentId: respondentId.trim() || BYOP_ROUND_TRIP_ID,
        entryParams,
      }),
    ]),
  ) as Record<ByopDisposition, string | null>;
  const warnings = byopSetupWarnings(config);
  for (const [disposition, url] of Object.entries(redirects)) {
    if (!url) continue;
    const leftover = unfilledByopPlaceholders(url);
    if (leftover.length > 0) {
      warnings.push(`${disposition} still contains ${leftover.join(", ")}.`);
    }
  }
  if (config.treatFlaggedAsQualityFail) {
    warnings.push("Quality-flagged completes use the Quality Fail redirect.");
  }
  return { redirects, warnings: [...new Set(warnings)] };
}

export function byopSetupWarnings(config: ByopConfig): string[] {
  const warnings: string[] = [];
  const required: Array<[keyof ByopRedirects, string]> = [
    ["completed", "Complete"],
    ["screenout", "Screenout"],
    ["qualityFail", "Quality fail"],
    ["overQuota", "Over quota"],
  ];
  for (const [key, label] of required) {
    if (!config.redirects[key].trim()) warnings.push(`${label} exit URL is missing.`);
  }
  if (config.provider === "prolific") {
    for (const [key, label] of [
      ["completed", "Complete"],
      ["screenout", "Screenout"],
      ["qualityFail", "Failed attention check"],
    ] as const) {
      const url = config.redirects[key].trim();
      if (url && !prolificCodeFromUrl(url)) warnings.push(`${label} Prolific completion code is missing.`);
    }
  }
  if (config.provider === "bilendi") {
    const token = bilendiTokenFromUrl(config.redirects.completed);
    if (!token || token.includes("{") || token.includes("PROJECT_TOKEN")) {
      warnings.push("Bilendi project token (p) is missing.");
    }
  }
  return warnings;
}

export function byopAdmission(input: {
  config: ByopConfig;
  respondentId: string | null;
  alreadyTerminated: boolean;
  simulated?: boolean;
}): { allow: true } | { allow: false; disposition: "duplicate" | "missing_id" } {
  if (input.simulated) return { allow: true };
  const respondentId = input.respondentId?.trim() ?? "";
  if (input.config.requireRespondentId && !respondentId) {
    return { allow: false, disposition: "missing_id" };
  }
  if (input.config.blockDuplicates && respondentId && input.alreadyTerminated) {
    return { allow: false, disposition: "duplicate" };
  }
  return { allow: true };
}

function firstPresent(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const trimmed = value?.trim() ?? "";
    if (trimmed) return trimmed.slice(0, 200);
  }
  return null;
}

export function entryParamsFromSearch(
  search: URLSearchParams,
  config: ByopConfig,
): { respondentId: string | null; entryParams: Record<string, string> } {
  const respondentId = firstPresent(
    search.get(config.respondentIdParam),
    search.get("rid"),
    search.get("transaction_id"),
  );
  const entryParams: Record<string, string> = {};
  for (const [name, value] of search.entries()) {
    if (!PARAM.test(name) || name === config.respondentIdParam) continue;
    if (Object.keys(entryParams).length >= 20) break;
    entryParams[name] = value.slice(0, 200);
  }
  return { respondentId, entryParams };
}

export function completeDisposition(
  qualityStatus: string,
  treatFlaggedAsQualityFail: boolean,
): Extract<ByopDisposition, "completed" | "quality_fail"> {
  if (qualityStatus === "rejected") return "quality_fail";
  if (treatFlaggedAsQualityFail && qualityStatus === "flagged") return "quality_fail";
  return "completed";
}

export function realCompleteAllowed(realCompletes: number, paid: boolean): boolean {
  if (paid) return true;
  return realCompletes < FREE_REAL_COMPLETE_CAP;
}

const TERMINATED = new Set(["completed", "screenout", "quality_fail", "over_quota", "duplicate"]);

export function isTerminatedStatus(status: string): boolean {
  return TERMINATED.has(status);
}
