# CI quarantine list (Locked Batch C, Dec 18, 2026)

Rule: a quarantined test still runs and reports. It does not block merge.
No silent skips. Every entry names the test, reason and owner. Remove an
entry only when the test passes on main.

| Test / job | Reason | Owner |
|---|---|---|
| phase1nF2C5FeedbackContactPath (local copies without git metadata) | Shells out to git history; fails in snapshot working copies with no .git. Passes where full history exists. | Flex |
| full-app-regression known pre-existing failures (see strict re-audit) | Broad suite carries pre-existing env-caused failures (Supabase URL fixture, shallow clone). Targeted suites per batch are the merge evidence until this is green. | Flex |
| recruiter atomicity verify job | Pre-existing failure pattern on Gate PRs, exact step unreadable from annotations. Needs Actions log review. | Flex |

Batch C merge evidence: lockedBatchC + locked A/B1/B2 targeted suites,
pricing truth, opportunity card, assistant integrity, tsc, production build.

Fix Batch 3 (Dec 18, 2026): phaseDA1 Monthly Summary failure fixed at the
root. It was a stale test, not a product bug: Locked Batch C and pricing
truth make CSV export of your own data free on every plan and PDF Pro, and
MonthlySummary already implements exactly that. The test now asserts CSV
enabled and PDF disabled for a non-Pro managed driver, while the
canExport=false test still asserts both disabled.

Workflow trigger gap, honest status: the launch-candidate workflow still
triggers only on src, supabase, tests and its own file, so a public,
vite, scripts or package.json only change can merge without CI. Fix
Batch 3 prepared the exact workflow change (add public/**, vite/**,
scripts/**, package.json and the two drift docs to the pull_request
paths, and add a bun run seo:audit step before the suite) but the GitHub
connector integration cannot write .github/workflows files: the push was
rejected 403 Resource not accessible by integration, and the rest of the
batch pushed without it. Bert or a repo admin with workflows permission
must apply that small workflow edit, or grant the integration workflows
permission and let Flex re-push it. Until then run bun run seo:audit
locally on any SEO-surface change, as Fix Batch 3 did.

CI required gate, honest status: CI is still NOT a required gate on main.
No tool available to Flex can set branch protection (the GitHub connector
has no branch-protection operation), so this cannot be flipped from here.
Bert or a repo admin action, exact steps: GitHub repo berthony01/
haultrackerpro, Settings, Branches, Add branch ruleset (or classic rule)
for main, require status checks to pass, select the
full-app-regression check from the launch-candidate workflow, require a
pull request before merging. Do this only after one green
full-app-regression run on a pull request, or every remaining failure is
listed above with a reason. Until then targeted suites per batch are the
merge evidence and a red full suite must be read, not ignored.
