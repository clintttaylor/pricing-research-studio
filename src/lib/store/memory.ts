import type {
  AnalysisSnapshotRecord,
  AuthSessionRecord,
  ByopEventRecord,
  RespondentSessionRecord,
  ShareLinkRecord,
  StudyRecord,
  UserRecord,
  WorkspaceRecord,
} from "@/lib/studies/types";

export interface MemoryState {
  users: Map<string, UserRecord>;
  usersByEmail: Map<string, string>;
  workspaces: Map<string, WorkspaceRecord>;
  memberships: Map<string, { workspaceId: string; userId: string; role: string }>;
  authSessions: Map<string, AuthSessionRecord>;
  studies: Map<string, StudyRecord>;
  studiesByCode: Map<string, string>;
  sessions: Map<string, RespondentSessionRecord>;
  sessionsByToken: Map<string, string>;
  events: ByopEventRecord[];
  snapshots: Map<string, AnalysisSnapshotRecord>;
  shareLinks: Map<string, ShareLinkRecord>;
  shareLinksByHash: Map<string, string>;
  studyPurchases: Set<string>;
  deckExports: Array<{ userId: string; createdAt: number }>;
}

const globalStore = globalThis as unknown as { prsMemory?: MemoryState };

export function memoryState(): MemoryState {
  if (!globalStore.prsMemory) {
    globalStore.prsMemory = {
      users: new Map(),
      usersByEmail: new Map(),
      workspaces: new Map(),
      memberships: new Map(),
      authSessions: new Map(),
      studies: new Map(),
      studiesByCode: new Map(),
      sessions: new Map(),
      sessionsByToken: new Map(),
      events: [],
      snapshots: new Map(),
      shareLinks: new Map(),
      shareLinksByHash: new Map(),
      studyPurchases: new Set(),
      deckExports: [],
    };
  }
  return globalStore.prsMemory;
}

export function resetMemoryState(): void {
  globalStore.prsMemory = undefined;
  memoryState();
}
