import { createHash } from "node:crypto";
import { databaseConfigured, sql } from "@/lib/db";
import { parseByop } from "@/lib/byop";
import { generateId } from "@/lib/ids";
import type {
  AuthSessionRecord,
  ByopEventRecord,
  RespondentSessionRecord,
  StudyRecord,
  UserRecord,
  WorkspaceRecord,
} from "@/lib/studies/types";
import { memoryState } from "./memory";

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function nowIso(): string {
  return new Date().toISOString();
}

function asJson<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function mapStudy(row: Record<string, unknown>): StudyRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    ownerUserId: String(row.owner_user_id),
    title: String(row.title),
    studyCode: String(row.study_code),
    mode: row.mode as StudyRecord["mode"],
    status: row.status as StudyRecord["status"],
    productConcept: asJson(row.product_concept, { title: "", summary: "" }),
    currency: String(row.currency),
    billingCadence: row.billing_cadence as StudyRecord["billingCadence"],
    priceLadder: asJson(row.price_ladder, null),
    nmsWeights: row.nms_weights,
    curveConvention: (row.curve_convention as StudyRecord["curveConvention"]) ?? "original",
    bootstrapReplicates: Number(row.bootstrap_replicates ?? 1000),
    ciLevel: Number(row.ci_level ?? 0.9),
    includeOutOfOrder: Boolean(row.include_out_of_order),
    excludeFlaggedOutliers: Boolean(row.exclude_flagged_outliers),
    splitSample: Boolean(row.split_sample),
    sourceBlueprint: row.source_blueprint,
    screenerQuestions: asJson(row.screener_questions, []),
    subgroupQuestions: asJson(row.subgroup_questions, []),
    questionTexts: asJson(row.question_texts, {}),
    byop: parseByop(asJson(row.byop, {})),
    targetCompletes: row.target_completes == null ? null : Number(row.target_completes),
    screenerRedirectUrl: row.screener_redirect_url == null ? null : String(row.screener_redirect_url),
    firstFieldedAt: row.first_fielded_at ? String(row.first_fielded_at) : null,
    priceMin: row.price_min == null ? null : Number(row.price_min),
    priceMax: row.price_max == null ? null : Number(row.price_max),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapSession(row: Record<string, unknown>): RespondentSessionRecord {
  return {
    id: String(row.id),
    studyId: String(row.study_id),
    respondentId: row.respondent_id == null ? null : String(row.respondent_id),
    status: row.status as RespondentSessionRecord["status"],
    disposition: row.disposition == null ? null : String(row.disposition),
    isTest: Boolean(row.is_test),
    durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
    tooCheap: row.too_cheap == null ? null : Number(row.too_cheap),
    bargain: row.bargain == null ? null : Number(row.bargain),
    expensive: row.expensive == null ? null : Number(row.expensive),
    tooExpensive: row.too_expensive == null ? null : Number(row.too_expensive),
    nmsBargainIntent: row.nms_bargain_intent == null ? null : Number(row.nms_bargain_intent),
    nmsExpensiveIntent: row.nms_expensive_intent == null ? null : Number(row.nms_expensive_intent),
    ggMaxAcceptedIndex: row.gg_max_accepted_index == null ? null : Number(row.gg_max_accepted_index),
    ggStartIndex: row.gg_start_index == null ? null : Number(row.gg_start_index),
    answers: asJson(row.answers, {}),
    entryParams: asJson(row.entry_params, {}),
    exclusionReason: row.exclusion_reason == null ? null : String(row.exclusion_reason),
    softFlags: asJson(row.soft_flags, []),
    startedAt: String(row.started_at),
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    currentStep: String(row.current_step ?? "welcome"),
    ggState: row.gg_state,
    byopOutcome: row.byop_outcome == null ? null : String(row.byop_outcome),
    byopRedirectUrl: row.byop_redirect_url == null ? null : String(row.byop_redirect_url),
    fingerprint: row.fingerprint == null ? null : String(row.fingerprint),
    sessionToken: String(row.session_token ?? ""),
    firstQuestionAt: row.first_question_at ? String(row.first_question_at) : null,
    qualityStatus: String(row.quality_status ?? "clean"),
  };
}

export async function createUserWithWorkspace(input: {
  email: string;
  passwordHash: string;
  displayName: string;
}): Promise<{ user: UserRecord; workspace: WorkspaceRecord }> {
  const user: UserRecord = {
    id: `usr_${generateId("local").replace("local_", "").slice(0, 18).padEnd(18, "0")}`,
    email: input.email,
    passwordHash: input.passwordHash,
    displayName: input.displayName,
  };
  // Local ids must match the suite check `usr_` + 18 hex chars.
  user.id = `usr_${createHash("sha256").update(user.email + Date.now()).digest("hex").slice(0, 18)}`;
  const workspace: WorkspaceRecord = {
    id: generateId("wsp"),
    name: `${input.displayName || "My"} workspace`,
    plan: "free",
  };
  if (!databaseConfigured()) {
    const mem = memoryState();
    mem.users.set(user.id, user);
    mem.usersByEmail.set(user.email, user.id);
    mem.workspaces.set(workspace.id, workspace);
    mem.memberships.set(`${workspace.id}:${user.id}`, {
      workspaceId: workspace.id,
      userId: user.id,
      role: "owner",
    });
    return { user, workspace };
  }
  await sql(
    `insert into users (id, mrs_user_id, email, password_hash, display_name)
     values ($1,$1,$2,$3,$4)`,
    [user.id, user.email, user.passwordHash, user.displayName],
  );
  await sql(`insert into workspaces (id, name, plan) values ($1,$2,'free')`, [workspace.id, workspace.name]);
  await sql(
    `insert into workspace_members (workspace_id, user_id, email, display_name, role)
     values ($1,$2,$3,$4,'owner')`,
    [workspace.id, user.id, user.email, user.displayName],
  );
  return { user, workspace };
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  if (!databaseConfigured()) {
    const mem = memoryState();
    const id = mem.usersByEmail.get(email);
    return id ? mem.users.get(id) ?? null : null;
  }
  const rows = await sql<Record<string, unknown>>(`select * from users where email = $1`, [email]);
  const row = rows[0];
  if (!row) return null;
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    displayName: String(row.display_name ?? ""),
  };
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  if (!databaseConfigured()) return memoryState().users.get(id) ?? null;
  const rows = await sql<Record<string, unknown>>(`select * from users where id = $1`, [id]);
  const row = rows[0];
  if (!row) return null;
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    displayName: String(row.display_name ?? ""),
  };
}

export async function createAuthSession(userId: string, token: string, expiresAt: Date): Promise<void> {
  const record: AuthSessionRecord = {
    tokenHash: tokenHash(token),
    userId,
    expiresAt: expiresAt.toISOString(),
  };
  if (!databaseConfigured()) {
    memoryState().authSessions.set(record.tokenHash, record);
    return;
  }
  await sql(`insert into sessions (token_hash, user_id, expires_at) values ($1,$2,$3)`, [
    record.tokenHash,
    userId,
    record.expiresAt,
  ]);
}

export async function findAuthSession(token: string): Promise<AuthSessionRecord | null> {
  const hash = tokenHash(token);
  if (!databaseConfigured()) {
    const record = memoryState().authSessions.get(hash);
    if (!record) return null;
    if (Date.parse(record.expiresAt) < Date.now()) return null;
    return record;
  }
  const rows = await sql<Record<string, unknown>>(
    `select * from sessions where token_hash = $1 and expires_at > now()`,
    [hash],
  );
  const row = rows[0];
  if (!row) return null;
  return { tokenHash: String(row.token_hash), userId: String(row.user_id), expiresAt: String(row.expires_at) };
}

export async function deleteAuthSession(token: string): Promise<void> {
  const hash = tokenHash(token);
  if (!databaseConfigured()) {
    memoryState().authSessions.delete(hash);
    return;
  }
  await sql(`delete from sessions where token_hash = $1`, [hash]);
}

export async function workspaceForUser(userId: string): Promise<WorkspaceRecord | null> {
  if (!databaseConfigured()) {
    const mem = memoryState();
    for (const membership of mem.memberships.values()) {
      if (membership.userId === userId) return mem.workspaces.get(membership.workspaceId) ?? null;
    }
    return null;
  }
  const rows = await sql<Record<string, unknown>>(
    `select w.* from workspaces w
     join workspace_members m on m.workspace_id = w.id
     where m.user_id = $1
     order by w.created_at asc
     limit 1`,
    [userId],
  );
  const row = rows[0];
  if (!row) return null;
  return { id: String(row.id), name: String(row.name), plan: row.plan as WorkspaceRecord["plan"] };
}

export async function insertStudy(study: StudyRecord): Promise<void> {
  if (!databaseConfigured()) {
    const mem = memoryState();
    mem.studies.set(study.id, study);
    mem.studiesByCode.set(study.studyCode, study.id);
    return;
  }
  await sql(
    `insert into studies (
      id, workspace_id, owner_user_id, title, study_code, mode, status, product_concept,
      currency, billing_cadence, price_ladder, source_blueprint, screener_questions,
      subgroup_questions, question_texts, byop, target_completes, screener_redirect_url,
      price_min, price_max
    ) values (
      $1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,$17,$18,$19,$20
    )`,
    [
      study.id,
      study.workspaceId,
      study.ownerUserId,
      study.title,
      study.studyCode,
      study.mode,
      study.status,
      JSON.stringify(study.productConcept),
      study.currency,
      study.billingCadence,
      JSON.stringify(study.priceLadder),
      JSON.stringify(study.sourceBlueprint),
      JSON.stringify(study.screenerQuestions),
      JSON.stringify(study.subgroupQuestions),
      JSON.stringify(study.questionTexts),
      JSON.stringify(study.byop),
      study.targetCompletes,
      study.screenerRedirectUrl,
      study.priceMin,
      study.priceMax,
    ],
  );
}

export async function updateStudy(study: StudyRecord): Promise<void> {
  study.updatedAt = nowIso();
  if (!databaseConfigured()) {
    memoryState().studies.set(study.id, study);
    memoryState().studiesByCode.set(study.studyCode, study.id);
    return;
  }
  await sql(
    `update studies set
      title=$2, mode=$3, status=$4, product_concept=$5::jsonb, currency=$6, billing_cadence=$7,
      price_ladder=$8::jsonb, screener_questions=$9::jsonb, subgroup_questions=$10::jsonb,
      question_texts=$11::jsonb, byop=$12::jsonb, target_completes=$13, screener_redirect_url=$14,
      first_fielded_at=$15, price_min=$16, price_max=$17, updated_at=now()
     where id=$1`,
    [
      study.id,
      study.title,
      study.mode,
      study.status,
      JSON.stringify(study.productConcept),
      study.currency,
      study.billingCadence,
      JSON.stringify(study.priceLadder),
      JSON.stringify(study.screenerQuestions),
      JSON.stringify(study.subgroupQuestions),
      JSON.stringify(study.questionTexts),
      JSON.stringify(study.byop),
      study.targetCompletes,
      study.screenerRedirectUrl,
      study.firstFieldedAt,
      study.priceMin,
      study.priceMax,
    ],
  );
}

export async function deleteStudy(id: string): Promise<void> {
  if (!databaseConfigured()) {
    const mem = memoryState();
    const study = mem.studies.get(id);
    if (study) mem.studiesByCode.delete(study.studyCode);
    mem.studies.delete(id);
    for (const session of [...mem.sessions.values()]) {
      if (session.studyId === id) {
        mem.sessions.delete(session.id);
        mem.sessionsByToken.delete(session.sessionToken);
      }
    }
    return;
  }
  await sql(`delete from studies where id = $1`, [id]);
}

export async function getStudy(id: string): Promise<StudyRecord | null> {
  if (!databaseConfigured()) return memoryState().studies.get(id) ?? null;
  const rows = await sql<Record<string, unknown>>(`select * from studies where id = $1`, [id]);
  return rows[0] ? mapStudy(rows[0]) : null;
}

export async function getStudyByCode(code: string): Promise<StudyRecord | null> {
  if (!databaseConfigured()) {
    const id = memoryState().studiesByCode.get(code);
    return id ? memoryState().studies.get(id) ?? null : null;
  }
  const rows = await sql<Record<string, unknown>>(`select * from studies where study_code = $1`, [code]);
  return rows[0] ? mapStudy(rows[0]) : null;
}

export async function listStudies(workspaceId: string): Promise<StudyRecord[]> {
  if (!databaseConfigured()) {
    return [...memoryState().studies.values()]
      .filter((study) => study.workspaceId === workspaceId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  const rows = await sql<Record<string, unknown>>(
    `select * from studies where workspace_id = $1 order by updated_at desc`,
    [workspaceId],
  );
  return rows.map(mapStudy);
}

export async function insertRespondentSession(session: RespondentSessionRecord): Promise<void> {
  if (!databaseConfigured()) {
    memoryState().sessions.set(session.id, session);
    memoryState().sessionsByToken.set(session.sessionToken, session.id);
    return;
  }
  await sql(
    `insert into respondent_sessions (
      id, study_id, respondent_id, status, disposition, is_test, answers, entry_params,
      current_step, session_token, fingerprint, started_at, quality_status
    ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11,$12,$13)`,
    [
      session.id,
      session.studyId,
      session.respondentId,
      session.status,
      session.disposition,
      session.isTest,
      JSON.stringify(session.answers),
      JSON.stringify(session.entryParams),
      session.currentStep,
      session.sessionToken,
      session.fingerprint,
      session.startedAt,
      session.qualityStatus,
    ],
  );
}

export async function updateRespondentSession(session: RespondentSessionRecord): Promise<void> {
  if (!databaseConfigured()) {
    memoryState().sessions.set(session.id, session);
    memoryState().sessionsByToken.set(session.sessionToken, session.id);
    return;
  }
  await sql(
    `update respondent_sessions set
      respondent_id=$2, status=$3, disposition=$4, duration_ms=$5, too_cheap=$6, bargain=$7,
      expensive=$8, too_expensive=$9, nms_bargain_intent=$10, nms_expensive_intent=$11,
      gg_max_accepted_index=$12, gg_start_index=$13, answers=$14::jsonb, entry_params=$15::jsonb,
      exclusion_reason=$16, soft_flags=$17::jsonb, submitted_at=$18, current_step=$19, gg_state=$20::jsonb,
      byop_outcome=$21, byop_redirect_url=$22, first_question_at=$23, quality_status=$24
     where id=$1`,
    [
      session.id,
      session.respondentId,
      session.status,
      session.disposition,
      session.durationMs,
      session.tooCheap,
      session.bargain,
      session.expensive,
      session.tooExpensive,
      session.nmsBargainIntent,
      session.nmsExpensiveIntent,
      session.ggMaxAcceptedIndex,
      session.ggStartIndex,
      JSON.stringify(session.answers),
      JSON.stringify(session.entryParams),
      session.exclusionReason,
      JSON.stringify(session.softFlags),
      session.submittedAt,
      session.currentStep,
      JSON.stringify(session.ggState),
      session.byopOutcome,
      session.byopRedirectUrl,
      session.firstQuestionAt,
      session.qualityStatus,
    ],
  );
}

export async function getRespondentSessionByToken(token: string): Promise<RespondentSessionRecord | null> {
  if (!databaseConfigured()) {
    const id = memoryState().sessionsByToken.get(token);
    return id ? memoryState().sessions.get(id) ?? null : null;
  }
  const rows = await sql<Record<string, unknown>>(
    `select * from respondent_sessions where session_token = $1`,
    [token],
  );
  return rows[0] ? mapSession(rows[0]) : null;
}

export async function listRespondentSessions(studyId: string): Promise<RespondentSessionRecord[]> {
  if (!databaseConfigured()) {
    return [...memoryState().sessions.values()].filter((session) => session.studyId === studyId);
  }
  const rows = await sql<Record<string, unknown>>(
    `select * from respondent_sessions where study_id = $1 order by started_at asc`,
    [studyId],
  );
  return rows.map(mapSession);
}

export async function findOpenSession(
  studyId: string,
  respondentId: string,
  isTest: boolean,
): Promise<RespondentSessionRecord | null> {
  const sessions = await listRespondentSessions(studyId);
  return (
    sessions.find(
      (session) =>
        session.respondentId === respondentId &&
        session.status === "in_progress" &&
        session.isTest === isTest,
    ) ?? null
  );
}

export async function findTerminatedSession(
  studyId: string,
  respondentId: string,
): Promise<RespondentSessionRecord | null> {
  const sessions = await listRespondentSessions(studyId);
  return (
    sessions.find(
      (session) =>
        session.respondentId === respondentId &&
        session.isTest !== true &&
        session.status !== "in_progress",
    ) ?? null
  );
}

export async function countRealCompletes(studyId: string): Promise<number> {
  const sessions = await listRespondentSessions(studyId);
  return sessions.filter((session) => session.status === "completed" && session.isTest !== true).length;
}

export async function insertByopEvent(event: ByopEventRecord): Promise<void> {
  if (!databaseConfigured()) {
    memoryState().events.push(event);
    return;
  }
  await sql(
    `insert into byop_events (id, study_id, session_id, external_respondent_id, entry_params, event, redirect_url, occurred_at)
     values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)`,
    [
      event.id,
      event.studyId,
      event.sessionId,
      event.respondentId,
      JSON.stringify(event.entryParams),
      event.event,
      event.redirectUrl,
      event.occurredAt,
    ],
  );
}

export async function listByopEvents(studyId: string): Promise<ByopEventRecord[]> {
  if (!databaseConfigured()) {
    return memoryState().events.filter((event) => event.studyId === studyId);
  }
  const rows = await sql<Record<string, unknown>>(
    `select * from byop_events where study_id = $1 order by occurred_at asc`,
    [studyId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    studyId: String(row.study_id),
    sessionId: row.session_id == null ? null : String(row.session_id),
    respondentId: row.external_respondent_id == null ? null : String(row.external_respondent_id),
    entryParams: asJson(row.entry_params, {}),
    event: String(row.event),
    redirectUrl: row.redirect_url == null ? null : String(row.redirect_url),
    occurredAt: String(row.occurred_at),
  }));
}

export async function getWorkspace(id: string): Promise<WorkspaceRecord | null> {
  if (!databaseConfigured()) return memoryState().workspaces.get(id) ?? null;
  const rows = await sql<Record<string, unknown>>(`select * from workspaces where id = $1`, [id]);
  const row = rows[0];
  if (!row) return null;
  return { id: String(row.id), name: String(row.name), plan: row.plan as WorkspaceRecord["plan"] };
}
