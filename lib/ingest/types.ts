export interface IngestResult {
  inserted: number;
  skipped: number;
  errors: string[];
  /** Extra summary stats for the UI / upload record. */
  summary?: Record<string, number | string | null>;
}

export function emptyResult(): IngestResult {
  return { inserted: 0, skipped: 0, errors: [] };
}

/** Split an array into chunks to stay well under Postgres param limits. */
export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

export const INSERT_CHUNK = 500;
