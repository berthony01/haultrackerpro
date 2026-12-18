/**
 * Final audit fix (Dec 18, 2026): full data export with pagination and
 * honest scope. No silent truncation: every table is read in pages until
 * a short page returns, and any query error fails the whole export.
 * Scope: rows this account owns or is the subject of. Other people's
 * private data, derived analytics (recomputed from raw rows), admin and
 * system tables, and document file bytes are excluded and named in the
 * export itself. Document records (rate cons) are included as metadata.
 */
export const EXPORT_PAGE_SIZE = 1000;

export interface ExportTableSpec {
  key: string;
  table: string;
  ownerColumn: string;
  /** Deterministic total order for range pagination (re-audit fix).
   * Without it, concurrent writes can shift pages and duplicate or skip
   * rows on a large account. Every table orders by its unique id, except
   * professional_profiles whose key is user_id. */
  orderColumn: string;
}

export const EXPORT_TABLES: ExportTableSpec[] = [
  { key: 'loads', table: 'loads', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'load_stops', table: 'load_stops', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'expenses', table: 'expenses', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'fuel_logs', table: 'fuel_logs', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'brokers', table: 'brokers', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'recurring_expense_templates', table: 'recurring_expense_templates', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'weekly_snapshots', table: 'weekly_snapshots', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'feedback_responses', table: 'feedback_responses', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'subscriptions', table: 'subscriptions', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'parse_usage', table: 'parse_usage', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'user_alerts', table: 'user_alerts', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'expense_automation_logs', table: 'expense_automation_logs', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'ai_insights', table: 'ai_insights', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'driver_settlements', table: 'driver_settlements', ownerColumn: 'driver_user_id', orderColumn: 'id' },
  { key: 'document_records_ratecons', table: 'load_ratecons', ownerColumn: 'driver_user_id', orderColumn: 'id' },
  { key: 'private_parking_spots', table: 'parking_locations', ownerColumn: 'created_by', orderColumn: 'id' },
  { key: 'saved_opportunities', table: 'saved_opportunities', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'opportunity_applications', table: 'opportunity_applications', ownerColumn: 'driver_user_id', orderColumn: 'id' },
  { key: 'driver_referrals_made', table: 'driver_referrals', ownerColumn: 'referring_driver_id', orderColumn: 'id' },
  { key: 'notifications', table: 'notifications', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'cost_profile', table: 'cost_profile', ownerColumn: 'user_id', orderColumn: 'id' },
  { key: 'professional_profiles', table: 'professional_profiles', ownerColumn: 'user_id', orderColumn: 'user_id' },
];

export const EXPORT_SCOPE_NOTE =
  'Every table below was read in full with pagination; row counts are in _counts. ' +
  'Excluded on purpose: derived analytics (lane_stats, broker_stats, operating_metrics) ' +
  'because they recompute from your raw rows; other people\'s private data; admin/system ' +
  'tables; and document file bytes (document records are included as metadata so you can ' +
  'see exactly which files exist). Nothing was silently truncated: if any table failed, ' +
  'the export would have failed instead of downloading a partial file.';

type QueryResult = { data: unknown[] | null; error: { message: string } | null };
export type PageFetcher = (from: number, to: number) => Promise<QueryResult>;

/** Read every row through a range fetcher. Throws on any page error. */
export async function fetchAllRows(
  fetchPage: PageFetcher,
  pageSize = EXPORT_PAGE_SIZE,
  idOf?: (row: unknown) => string | null,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  const seen = new Set<string>();
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    if (idOf) {
      for (const row of page) {
        const id = idOf(row);
        if (id !== null) {
          // A repeated id means pages shifted under concurrent writes.
          // Fail loudly instead of downloading a duplicated export.
          if (seen.has(id)) throw new Error('Export pages shifted while reading. Please retry the export.');
          seen.add(id);
        }
      }
    }
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

/** Row identity for the duplicate-page guard, keyed by the order column. */
export function exportRowId(orderColumn: string): (row: unknown) => string | null {
  return (row) => {
    const value = (row as Record<string, unknown> | null)?.[orderColumn];
    return value === null || value === undefined ? null : String(value);
  };
}

/** Chunked IN-list fetch (settlement items for the driver's settlements). */
export async function fetchAllByIds(
  ids: string[],
  fetchChunk: (chunk: string[], from: number, to: number) => Promise<QueryResult>,
  chunkSize = 200,
  idOf?: (row: unknown) => string | null,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    rows.push(...(await fetchAllRows((from, to) => fetchChunk(chunk, from, to), EXPORT_PAGE_SIZE, idOf)));
  }
  return rows;
}
