export const CLOSED_ARCHIVE_PAGE_SIZE = 10;

export interface PageResult<T> {
  pageItems: T[];
  page: number;
  pageCount: number;
  start: number;
  end: number;
  total: number;
}

export function paginateList<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize = CLOSED_ARCHIVE_PAGE_SIZE,
): PageResult<T> {
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requestedPage || 1), pageCount);
  const offset = (page - 1) * pageSize;
  const pageItems = items.slice(offset, offset + pageSize);
  return {
    pageItems,
    page,
    pageCount,
    start: total === 0 ? 0 : offset + 1,
    end: offset + pageItems.length,
    total,
  };
}

export function statusBreakdown<T extends { status?: string | null }>(
  items: readonly T[],
  labels: Record<string, string>,
): { status: string; label: string; count: number }[] {
  const counts = new Map<string, number>();
  items.forEach((item) => {
    const status = item.status ?? 'unknown';
    counts.set(status, (counts.get(status) ?? 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([status, count]) => ({ status, label: labels[status] ?? status, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function newestFirst<T extends { updated_at?: string | null; created_at?: string | null }>(
  items: readonly T[],
): T[] {
  return [...items].sort((a, b) => {
    const at = Date.parse(a.updated_at ?? a.created_at ?? '') || 0;
    const bt = Date.parse(b.updated_at ?? b.created_at ?? '') || 0;
    return bt - at;
  });
}
