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
CI is not yet a required gate on main. Making it required is a branch
protection change for Bert to approve after full-app-regression is green
or every remaining failure is listed above with a reason.
