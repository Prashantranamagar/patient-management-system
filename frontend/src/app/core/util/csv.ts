// Minimal RFC 4180 CSV support for the batch import screen.

export type CsvRecord = Record<string, string | number | null>;

/** Split CSV text into rows of raw cells. Handles quotes, escaped quotes and newlines in quotes. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value.trim() !== ''));
}

const INTEGER = /^-?\d+$/;
const NUMERIC_COLUMNS = new Set(['id', 'age']);

/**
 * CSV with a header row -> one object per row, keyed by header.
 * Empty cells become null (an empty id is omitted, so that row creates a patient).
 * Whole-number id/age cells become numbers; anything else stays a string so the API can reject it.
 */
export function csvToRecords(text: string): CsvRecord[] {
  const [header, ...rows] = parseCsvRows(text);
  if (!header) {
    return [];
  }
  const columns = header.map((name) => name.trim());
  return rows.map((cells) => {
    const record: CsvRecord = {};
    columns.forEach((column, index) => {
      if (!column) {
        return;
      }
      const raw = cells[index] ?? '';
      const value = column === 'name' || column === 'notes' ? raw : raw.trim();
      if (value === '') {
        if (column !== 'id') {
          record[column] = null;
        }
      } else if (NUMERIC_COLUMNS.has(column) && INTEGER.test(value)) {
        record[column] = Number(value);
      } else {
        record[column] = value;
      }
    });
    return record;
  });
}

export type ImportParseResult =
  | { ok: true; format: 'json' | 'csv'; items: unknown[] }
  | { ok: false; error: string };

/** Accept a JSON array or CSV with a header row. */
export function parseImportText(text: string): ImportParseResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste JSON or CSV, or choose a file.' };
  }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { ok: false, error: 'Invalid JSON. Expected an array of patients.' };
    }
    if (!Array.isArray(parsed)) {
      return { ok: false, error: 'JSON must be an array of patients.' };
    }
    return { ok: true, format: 'json', items: parsed };
  }
  const records = csvToRecords(trimmed);
  const header = parseCsvRows(trimmed)[0] ?? [];
  if (!header.map((h) => h.trim()).includes('name')) {
    return { ok: false, error: 'CSV needs a header row, e.g. id,name,age,notes,check_datetime,blood_group' };
  }
  if (records.length === 0) {
    return { ok: false, error: 'CSV has a header but no data rows.' };
  }
  return { ok: true, format: 'csv', items: records };
}
