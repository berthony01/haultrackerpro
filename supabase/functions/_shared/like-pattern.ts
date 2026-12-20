// Escape a literal string for use as a Postgres LIKE/ILIKE pattern.
// Without this, % and _ in an email address act as wildcards, so a
// recipient like victim_@example.com would match a pending invite sent to
// victimA@example.com (Dec 20, 2026 strict audit defect 2). Backslash is
// the default LIKE escape character in Postgres.
export function escapeLikePattern(literal: string): string {
  return literal.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}
