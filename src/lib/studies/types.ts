import type { StudyMode } from "@/lib/pricing/types";
import type { ByopConfig } from "@/lib/byop";

export type StudyStatus = "draft" | "fielding" | "paused" | "closed";
export type BillingCadence = "per_month" | "per_seat_month" | "per_year" | "one_time";
export type StatusAction = "live" | "pause" | "close" | "resume";

export interface ProductConcept {
  title: string;
  summary: string;
  winning_features?: string[];
  tier_description?: string;
}

export interface ScreenerQuestion {
  id: string;
  prompt: string;
  options: Array<{ id: string; label: string; disqualify?: boolean }>;
}

export interface SubgroupQuestion {
  id: string;
  prompt: string;
  options: Array<{ id: string; label: string }>;
}

export interface QuestionTexts {
  conceptStatement?: string;
  tooCheap?: string;
  bargain?: string;
  expensive?: string;
  tooExpensive?: string;
}

export interface StudyRecord {
  id: string;
  workspaceId: string;
  ownerUserId: string;
  title: string;
  studyCode: string;
  mode: StudyMode;
  status: StudyStatus;
  productConcept: ProductConcept;
  currency: string;
  billingCadence: BillingCadence;
  priceLadder: number[] | null;
  nmsWeights: unknown;
  curveConvention: "original" | "narrower";
  bootstrapReplicates: number;
  ciLevel: number;
  includeOutOfOrder: boolean;
  excludeFlaggedOutliers: boolean;
  splitSample: boolean;
  sourceBlueprint: unknown;
  screenerQuestions: ScreenerQuestion[];
  subgroupQuestions: SubgroupQuestion[];
  questionTexts: QuestionTexts;
  byop: ByopConfig;
  targetCompletes: number | null;
  screenerRedirectUrl: string | null;
  firstFieldedAt: string | null;
  priceMin: number | null;
  priceMax: number | null;
  createdAt: string;
  updatedAt: string;
}

export type SessionStatus =
  | "in_progress"
  | "completed"
  | "screenout"
  | "quality_fail"
  | "over_quota"
  | "duplicate";

export interface RespondentSessionRecord {
  id: string;
  studyId: string;
  respondentId: string | null;
  status: SessionStatus;
  disposition: string | null;
  isTest: boolean;
  durationMs: number | null;
  tooCheap: number | null;
  bargain: number | null;
  expensive: number | null;
  tooExpensive: number | null;
  nmsBargainIntent: number | null;
  nmsExpensiveIntent: number | null;
  ggMaxAcceptedIndex: number | null;
  ggStartIndex: number | null;
  answers: Record<string, unknown>;
  entryParams: Record<string, string>;
  exclusionReason: string | null;
  softFlags: string[];
  startedAt: string;
  submittedAt: string | null;
  currentStep: string;
  ggState: unknown;
  byopOutcome: string | null;
  byopRedirectUrl: string | null;
  fingerprint: string | null;
  sessionToken: string;
  firstQuestionAt: string | null;
  qualityStatus: string;
}

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  plan: "free" | "per_study" | "team" | "agency";
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  billingInterval?: "month" | "year" | null;
  subscriptionStatus?: string;
  seatLimit?: number;
}

export interface ShareLinkRecord {
  id: string;
  studyId: string;
  tokenHash: string;
  createdBy: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface AnalysisSnapshotRecord {
  id: string;
  studyId: string;
  snapshotHash: string;
  settingsHash: string;
  mode: string;
  result: unknown;
  createdAt: string;
}

export interface AuthSessionRecord {
  tokenHash: string;
  userId: string;
  expiresAt: string;
}

export interface ByopEventRecord {
  id: string;
  studyId: string;
  sessionId: string | null;
  respondentId: string | null;
  entryParams: Record<string, string>;
  event: string;
  redirectUrl: string | null;
  occurredAt: string;
}
