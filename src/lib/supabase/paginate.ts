export const SUPABASE_PAGE_SIZE = 1000;

export interface PageQueryResult<T> {
  data: T[] | null;
  error: { message: string } | null;
}

/**
 * Fetches all rows across PostgREST 1,000-row page limits using deterministic `.range()` slices.
 * Callers MUST pass a query with a stable `.order(..., { ascending }).order("id", { ascending: true })`
 * so page boundaries never duplicate or skip rows.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageQueryResult<T>>,
  pageSize = SUPABASE_PAGE_SIZE
): Promise<{ data: T[]; error: { message: string } | null }> {
  const all: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const to = from + pageSize - 1;
    const { data, error } = await fetchPage(from, to);
    if (error) return { data: all, error };
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < pageSize) break;
  }
  return { data: all, error: null };
}
