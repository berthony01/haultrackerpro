// Exact recipient matching for invite authorization.
// Dec 20, 2026 re-audit defect 2: PostgREST treats `*` in an ILIKE pattern
// as a wildcard (its alias for `%`), so escaping %, _, and \ was not
// enough: a recipient like *@example.com could match a pending invite sent
// to anyone at that domain. Pattern matching is therefore banned here.
// The caller fetches the owner-scoped pending rows and this helper does a
// strict lowercase equality compare; anything not exactly equal rejects.
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim().toLowerCase()
  return normalized.length ? normalized : null
}

export function isExactEmailMatch(stored: unknown, recipient: unknown): boolean {
  const a = normalizeEmail(stored)
  const b = normalizeEmail(recipient)
  return a !== null && b !== null && a === b
}

export function hasExactEmailMatch(
  rows: ReadonlyArray<Record<string, unknown>> | null | undefined,
  field: string,
  recipient: unknown,
): boolean {
  if (!rows?.length) return false
  return rows.some((row) => isExactEmailMatch(row?.[field], recipient))
}
