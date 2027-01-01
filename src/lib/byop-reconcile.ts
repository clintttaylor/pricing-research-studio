export interface ReconciliationSession {
  id: string;
  respondentId: string | null;
  status: string;
  byopOutcome: string | null;
  byopRedirectUrl: string | null;
  qualityStatus: string;
  softFlags: unknown;
  startedAt: string;
  submittedAt: string | null;
  durationMs: number | null;
  entryParams: Record<string, string>;
  isTest: boolean;
}

export interface ReconciliationEvent {
  id: string;
  respondentId: string | null;
  event: string;
  redirectUrl: string | null;
  occurredAt: string;
  entryParams: Record<string, string>;
}

function isNumericNegative(value: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(value);
}

export function neutralizeCsvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  if (text === "") return "";
  if (/^[=+\-@]/.test(text) && !isNumericNegative(text)) {
    return `'${text}`;
  }
  return text;
}

function escapeCsvCell(value: unknown): string {
  const text = neutralizeCsvCell(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function stamp(value: string | null | undefined): number {
  if (!value) return 0;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : 0;
}

export function buildReconciliationCsv(
  sessions: ReconciliationSession[],
  events: ReconciliationEvent[],
): string {
  const header = [
    "record_type",
    "session_or_event_id",
    "external_respondent_id",
    "session_status",
    "byop_outcome",
    "byop_redirect_url",
    "quality_status",
    "quality_flags",
    "started_at",
    "completed_at",
    "total_duration_ms",
    "entry_params",
  ];
  const rows = [
    ...sessions
      .filter((session) => session.isTest !== true)
      .map((session) => ({
        at: stamp(session.submittedAt ?? session.startedAt),
        cells: [
          "session",
          session.id,
          session.respondentId ?? "",
          session.status,
          session.byopOutcome ?? "",
          session.byopRedirectUrl ?? "",
          session.qualityStatus,
          JSON.stringify(session.softFlags ?? []),
          session.startedAt,
          session.submittedAt ?? "",
          session.durationMs == null ? "" : String(session.durationMs),
          JSON.stringify(session.entryParams ?? {}),
        ],
      })),
    ...events.map((event) => ({
      at: stamp(event.occurredAt),
      cells: [
        "byop_event",
        event.id,
        event.respondentId ?? "",
        event.event,
        event.event,
        event.redirectUrl ?? "",
        "",
        "",
        event.occurredAt,
        "",
        "",
        JSON.stringify(event.entryParams ?? {}),
      ],
    })),
  ].sort((a, b) => a.at - b.at || a.cells[1].localeCompare(b.cells[1]));

  return [header, ...rows.map((row) => row.cells)].map((cells) => cells.map(escapeCsvCell).join(",")).join("\n");
}

export function countsTowardFreeCompleteCap(session: { status: string; isTest: boolean }): boolean {
  return session.status === "completed" && session.isTest !== true;
}
