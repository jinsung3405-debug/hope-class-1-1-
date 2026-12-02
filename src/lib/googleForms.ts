import type { RelationType } from '../types/counsel';

export function getCurrentMonthKey(): string {
  const now = new Date();
  const koreaTime = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return koreaTime.toISOString().slice(0, 7);
}

export function isValidMonthKey(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value.trim());
}

export function formatMonthLabel(monthKey: string): string {
  if (!isValidMonthKey(monthKey)) return monthKey;
  const [year, month] = monthKey.split('-');
  return `${year}년 ${Number(month)}월`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  if (!isValidMonthKey(monthKey)) return getCurrentMonthKey();
  const [yearStr, monthStr] = monthKey.split('-');
  const date = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1 + deltaMonths, 1));
  return date.toISOString().slice(0, 7);
}

export function validateAndNormalizeGoogleFormUrl(raw: string):
  | { valid: true; url: string; embedUrl: string | null }
  | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: '구글 폼즈 링크(URL)를 입력해 주세요.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: '올바른 URL 형식이 아닙니다. (예: https://docs.google.com/forms/...)',
    };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'https:// 로 시작하는 안전한 구글 폼즈 링크만 등록할 수 있습니다.' };
  }

  const host = parsed.hostname.toLowerCase();
  const isDocsForm = host === 'docs.google.com' && parsed.pathname.startsWith('/forms/');
  const isShortForm = host === 'forms.gle' && parsed.pathname.length > 1;

  if (!isDocsForm && !isShortForm) {
    return {
      valid: false,
      error: 'Google Forms 공식 링크(docs.google.com/forms/... 또는 forms.gle/...)만 등록할 수 있습니다.',
    };
  }

  let embedUrl: string | null = null;
  if (isDocsForm) {
    const embedParsed = new URL(parsed.toString());
    if (embedParsed.pathname.endsWith('/edit')) {
      embedParsed.pathname = embedParsed.pathname.replace(/\/edit$/, '/viewform');
    }
    embedParsed.searchParams.set('embedded', 'true');
    embedUrl = embedParsed.toString();
  }

  return {
    valid: true,
    url: parsed.toString(),
    embedUrl,
  };
}

function parseDelimitedText(text: string, delimiter: ',' | '\t'): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const cleaned = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        currentField += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === delimiter && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
      continue;
    }

    if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') {
        i += 1;
      }
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
      continue;
    }

    currentField += ch;
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

export function parseGoogleFormResponseTable(rawText: string): {
  headers: string[];
  rows: string[][];
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { headers: [], rows: [] };

  const firstLine = trimmed.split(/\r?\n/, 1)[0] || '';
  const delimiter: ',' | '\t' =
    (firstLine.match(/\t/g)?.length || 0) >= (firstLine.match(/,/g)?.length || 0) &&
    firstLine.includes('\t')
      ? '\t'
      : ',';

  const matrix = parseDelimitedText(trimmed, delimiter);
  if (matrix.length === 0) return { headers: [], rows: [] };

  const headers = matrix[0].map((h, idx) => h || `열 ${idx + 1}`);
  const rows = matrix.slice(1);
  return { headers, rows };
}

export interface FormColumnMapping {
  sourceIdx: number;
  closeIdx: number;
  hangoutIdx: number;
  wishIdx: number;
  cautionIdx: number;
  noteIdx: number;
}

export function autoDetectFormColumns(headers: string[]): FormColumnMapping {
  const findCol = (patterns: RegExp[], excludeIndices: number[] = []): number => {
    return headers.findIndex((h, idx) => {
      if (excludeIndices.includes(idx)) return false;
      const lower = h.toLowerCase();
      return patterns.some((p) => p.test(lower));
    });
  };

  const sourceIdx = findCol([/내\s*이름|본인|학번|번호.*이름|이름.*번호|응답자|작성자|student/]);
  const used: number[] = sourceIdx >= 0 ? [sourceIdx] : [];

  const closeIdx = findCol([/단짝|가장\s*친한|친한\s*친구|친밀|짝꿍|베프|close/], used);
  if (closeIdx >= 0) used.push(closeIdx);

  const hangoutIdx = findCol([/어울리|모둠|같이\s*노는|함께|쉬는\s*시간|hangout/], used);
  if (hangoutIdx >= 0) used.push(hangoutIdx);

  const wishIdx = findCol([/친해지고|가까워지|앉고\s*싶|원하는|wish/], used);
  if (wishIdx >= 0) used.push(wishIdx);

  const cautionIdx = findCol([/어색|갈등|힘든|불편|관심\s*필요|피하고|다툼|caution/], used);
  if (cautionIdx >= 0) used.push(cautionIdx);

  const noteIdx = findCol([/메모|이유|선생님|하고\s*싶은\s*말|쪽지|고민|의견|note/], used);

  return {
    sourceIdx: sourceIdx >= 0 ? sourceIdx : headers.length > 1 ? 1 : 0,
    closeIdx,
    hangoutIdx,
    wishIdx,
    cautionIdx,
    noteIdx,
  };
}

export interface ParsedFormEdgeCandidate {
  source_student: string;
  target_student: string;
  relation_type: RelationType;
  note: string;
}

function splitTargetNames(rawCell: string): string[] {
  if (!rawCell) return [];
  const cleaned = rawCell.trim();
  if (/^(없음|없어요|없습니다|해당\s*없음|-|\.|none|x)$/i.test(cleaned)) {
    return [];
  }
  return cleaned
    .split(/[,/\n;·]+/)
    .map((part) => part.trim().slice(0, 24))
    .filter((part) => part.length > 0 && !/^(없음|없어요|-)$/i.test(part));
}

export function buildNetworkLinksFromFormRows(
  rows: string[][],
  mapping: FormColumnMapping
): ParsedFormEdgeCandidate[] {
  const candidates: ParsedFormEdgeCandidate[] = [];
  const dedupe = new Set<string>();

  const pushTargets = (
    source: string,
    cellValue: string | undefined,
    relationType: RelationType,
    note: string
  ) => {
    if (!cellValue) return;
    for (const target of splitTargetNames(cellValue)) {
      if (target === source) continue;
      const key = `${source}|||${target}|||${relationType}`;
      if (dedupe.has(key)) continue;
      dedupe.add(key);
      candidates.push({
        source_student: source,
        target_student: target,
        relation_type: relationType,
        note,
      });
    }
  };

  for (const row of rows) {
    const sourceRaw = (row[mapping.sourceIdx] || '').trim().slice(0, 24);
    if (!sourceRaw) continue;
    const note = mapping.noteIdx >= 0 ? (row[mapping.noteIdx] || '').trim().slice(0, 100) : '';

    if (mapping.closeIdx >= 0) {
      pushTargets(sourceRaw, row[mapping.closeIdx], 'close', note);
    }
    if (mapping.hangoutIdx >= 0) {
      pushTargets(sourceRaw, row[mapping.hangoutIdx], 'hangout', note);
    }
    if (mapping.wishIdx >= 0) {
      pushTargets(sourceRaw, row[mapping.wishIdx], 'wish', note);
    }
    if (mapping.cautionIdx >= 0) {
      pushTargets(sourceRaw, row[mapping.cautionIdx], 'caution', note);
    }
  }

  return candidates;
}
