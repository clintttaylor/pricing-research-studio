import type {
  AuthSessionRecord,
  ByopEventRecord,
  RespondentSessionRecord,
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
    };
  }
  return globalStore.prsMemory;
}

export function resetMemoryState(): void {
  globalStore.prsMemory = undefined;
  memoryState();
}
