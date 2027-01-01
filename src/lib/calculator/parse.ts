import { formatImportSummary, validateVwRespondents } from "@/lib/pricing/validate";
import type { VwRespondent } from "@/lib/pricing/types";

export const CALCULATOR_ROW_LIMIT = 2000;

export interface CalculatorParseResult {
  respondents: VwRespondent[];
  summary: ReturnType<typeof validateVwRespondents>;
  summaryText: string;
  hasNms: boolean;
  truncated: boolean;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === "," || char === "\t") {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

function looksLikeHeader(cells: string[]): boolean {
  const joined = cells.join(" ").toLowerCase();
  return /too.?cheap|bargain|expensive|tc|nms/.test(joined) && cells.some((cell) => Number.isNaN(Number(cell)));
}

function headerIndex(headers: string[], aliases: string[]): number {
  const lowered = headers.map((header) => header.toLowerCase().replace(/[^a-z0-9]+/g, ""));
  for (const alias of aliases) {
    const index = lowered.indexOf(alias);
    if (index >= 0) return index;
  }
  return -1;
}

function parseNumber(value: string | undefined): number | null {
  if (value == null || value.trim() === "") return null;
  const cleaned = value.replace(/[^0-9.\-]/g, "");
  if (!cleaned) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

export function parseCalculatorTable(text: string): CalculatorParseResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) {
    const summary = validateVwRespondents([]);
    return {
      respondents: [],
      summary,
      summaryText: formatImportSummary(summary),
      hasNms: false,
      truncated: false,
    };
  }
  const first = splitCsvLine(lines[0]);
  const header = looksLikeHeader(first);
  const headers = header ? first : ["tc", "ch", "ex", "te", "nmsbargain", "nmsexpensive"];
  const rows = header ? lines.slice(1) : lines;
  const truncated = rows.length > CALCULATOR_ROW_LIMIT;
  const limited = rows.slice(0, CALCULATOR_ROW_LIMIT);
  const tc = header ? headerIndex(headers, ["tc", "toocheap", "toocheapprice"]) : 0;
  const ch = header ? headerIndex(headers, ["ch", "bargain", "cheap"]) : 1;
  const ex = header ? headerIndex(headers, ["ex", "expensive", "gettingexpensive"]) : 2;
  const te = header ? headerIndex(headers, ["te", "tooexpensive"]) : 3;
  const nmsB = header ? headerIndex(headers, ["nmsbargain", "nmscheap", "nms_bargain", "intentbargain"]) : 4;
  const nmsE = header ? headerIndex(headers, ["nmsexpensive", "nmsex", "nms_expensive", "intentexpensive"]) : 5;
  const idIndex = header ? headerIndex(headers, ["id", "respondentid", "rid"]) : -1;

  const respondents: VwRespondent[] = limited.map((line, index) => {
    const cells = splitCsvLine(line);
    const nmsBargain = nmsB >= 0 ? parseNumber(cells[nmsB]) : null;
    const nmsExpensive = nmsE >= 0 ? parseNumber(cells[nmsE]) : null;
    return {
      id: idIndex >= 0 && cells[idIndex] ? cells[idIndex] : `row_${index + 1}`,
      tooCheap: parseNumber(cells[tc >= 0 ? tc : 0]),
      bargain: parseNumber(cells[ch >= 0 ? ch : 1]),
      expensive: parseNumber(cells[ex >= 0 ? ex : 2]),
      tooExpensive: parseNumber(cells[te >= 0 ? te : 3]),
      nmsBargainIntent: nmsBargain,
      nmsExpensiveIntent: nmsExpensive,
    };
  });
  const hasNms = respondents.some(
    (row) => row.nmsBargainIntent != null && row.nmsExpensiveIntent != null,
  );
  const summary = validateVwRespondents(respondents);
  return {
    respondents,
    summary,
    summaryText: formatImportSummary(summary),
    hasNms,
    truncated,
  };
}
