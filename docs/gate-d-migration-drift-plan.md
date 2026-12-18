# Gate D item 19: migration drift reconciliation plan (Dec 17, 2026)

Measured in repo at Gate D: 272 files in supabase/migrations, 96 in
supabase/migration-candidates. Of the candidates, 31 are byte-identical to an
applied migration file of the same name, 19 share a name but diverge, and 46
are candidate only. No risky drift change was made in Gate D.

## Safe now
- The 31 byte-identical candidate leftovers listed in
  docs/gate-d-identical-candidate-manifest.txt can be archived or deleted in
  one plain git commit. They were not deleted through the snapshot-push
  connector because it cannot delete files, and 31 separate delete calls
  would each need approval. One local git rm commit is the clean path.
- Types: Gate D hand-added only the new Gate D columns to
  src/integrations/supabase/types.ts. That is not a full regeneration.

## Needs live comparison before any change
1. Export live schema_migrations and live table, function, and policy lists
   through the Lovable database tool (read only).
2. For the 19 diverged same-name files, diff candidate against applied and
   against live objects. Promote, retire, or rewrite each one explicitly.
3. For the 46 candidate-only files, mark each live, not live, or superseded.
   Six live tables and 56 functions were reported candidate-only in the
   Dec 16 RLS review, so candidate-only does not mean unused.
4. Objects applied outside Drizzle migrations so far: view_loads permission,
   accept_my_pending_assistant_invite, and Gate D pay and IFTA columns.
   If a later Lovable migration fails because an object already exists, it
   traces to one of these. Lovable support is the path, per its own warning.
5. Only after 1 to 4, regenerate types from live schema and replace types.ts
   in one reviewed commit, then run tsc and the full suite.

## Edge functions and telegram-poll truth
- All 33 functions now have explicit verify_jwt entries in supabase/config.toml.
  The six added in Gate D verify callers inside their handlers.
- telegram-poll deployment truth cannot be settled with available tools:
  no tool lists deployed edge function versions, and a Lovable frontend
  publish does not prove edge redeploy. Docs record a Nov 8, 2026 deploy
  success and later records say current poller changes are undeployed.
  Treat current telegram-poll as unverified until Lovable backend deploy,
  Lovable support, or Supabase CLI with project access confirms the version.
  The same limit applies to send-transactional-email invite templates and
  the Gate A Stripe origin changes.

## Index split and recruiter routes (item 20, plan only)
Index.tsx is a 1,487 line dashboard shell. Splitting it or making recruiter
subviews nested routes is high risk while CI is not fully green. Plan only:
first extract workspace resolution into a tested hook, then move one
subview at a time behind existing routes, with role tests after each move.
No part of that refactor was attempted in Gate D.

## Fix Batch 3 recount (Dec 18, 2026)

Recounted in repo: 283 files in supabase/migrations (was 272 at Gate D,
the locked and fix batches added theirs), 96 in migration-candidates,
50 same-name, 31 byte-identical, 19 diverged, 46 candidate-only. The
drift shape is unchanged. No candidate was promoted, deleted, or edited
in Fix Batch 3: snapshot push cannot delete files, and the diverged and
candidate-only sets still need the live comparison in steps 1 to 5 above
before any change. Repo is still not full database truth; do not treat a
clean repo checkout as proof of live schema.
