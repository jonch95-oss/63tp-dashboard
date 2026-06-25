/**
 * Run a server-side data fetch and degrade gracefully if the database isn't
 * configured yet (Phase 1: Neon may not be wired up on first deploy). Returns
 * a discriminated union on `ok` so callers narrow cleanly to non-null data.
 */
export type SafeResult<T> =
  | { ok: true; data: T; error: null }
  | { ok: false; data: null; error: string };

export async function safeQuery<T>(fn: () => Promise<T>): Promise<SafeResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, error: null };
  } catch (err) {
    return {
      ok: false,
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
