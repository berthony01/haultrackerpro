import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const mig = read('supabase/migrations/20261219100000_final_audit_fixes.sql');

const fnSlice = (name: string, next?: string) => {
  const start = mig.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(start, name).toBeGreaterThanOrEqual(0);
  const end = next
    ? mig.indexOf(`CREATE OR REPLACE FUNCTION public.${next}(`, start)
    : mig.length;
  return mig.slice(start, end > start ? end : mig.length);
};

describe('final audit fix 1 — form selects meet 44px tap target', () => {
  it('the five audited SelectTriggers use min-h-[44px], not h-9', () => {
    const cases: Array<[string, number]> = [
      ['src/components/LoadForm.tsx', 1],
      ['src/components/MultiStopEditor.tsx', 1],
      ['src/components/LoadsListView.tsx', 2],
      ['src/components/CSVImport.tsx', 1],
    ];
    for (const [file, count] of cases) {
      const src = read(file);
      const triggers = src.match(/<SelectTrigger className="[^"]*"/g) ?? [];
      const audited = triggers.filter((t) => t.includes('min-h-[44px]'));
      expect(audited.length, file).toBeGreaterThanOrEqual(count);
      expect(
        triggers.filter((t) => /\bh-9\b/.test(t)),
        `${file} still has an h-9 SelectTrigger`,
      ).toEqual([]);
    }
  });
});

describe('final audit fix 4 — payout receipt confirmed by creator/referrer', () => {
  it('FAQ and Recruiter Guide name the creator/referrer, not the driver', () => {
    for (const file of ['src/pages/FAQ.tsx', 'src/pages/recruiter/RecruiterGuide.tsx']) {
      const src = read(file);
      expect(src, file).toContain(
        'creator/referrer who shared the link confirms receipt or flags it not paid');
      expect(src, file).toContain('referred driver does not confirm payout');
      expect(src, file).not.toContain('payout is confirmed by the driver');
      expect(src, file).not.toContain('The driver confirms when a bonus is received');
    }
  });
});

describe('final audit fix 3 — telegram_chat_migrate moves state when already bound', () => {
  const fn = fnSlice('telegram_chat_migrate', 'submit_verified_hire_review');

  it('no early return on already_bound; state moves run after it', () => {
    expect(fn).toContain('_already_bound := _new_binding_id IS NOT NULL');
    // The already_bound branch only retires the old binding.
    const branch = fn.slice(fn.indexOf('IF _already_bound THEN'),
      fn.indexOf('ELSE', fn.indexOf('IF _already_bound THEN')));
    expect(branch).toContain("SET status = 'revoked'");
    expect(branch).not.toContain('RETURN');
    // Every live reference moves regardless of already_bound.
    for (const table of [
      'telegram_group_load_cards',
      'telegram_load_reminders',
      'telegram_load_documents',
      'telegram_drop_load_proposals',
      'telegram_load_alerts',
    ]) {
      expect(fn, table).toContain(
        `UPDATE public.${table}`);
      expect(fn.indexOf(`UPDATE public.${table}`), table)
        .toBeGreaterThan(fn.indexOf('IF _already_bound THEN'));
    }
    expect(fn).toContain(
      "RETURN jsonb_build_object('moved', _moved, 'reason', 'already_bound')");
  });

  it('idempotent + conflict-safe: card supersede, doc/proposal dedupe, binding repoint', () => {
    // Destination card wins; old card row removed, never orphaned.
    expect(fn).toMatch(
      /IF EXISTS \(SELECT 1 FROM public\.telegram_group_load_cards[\s\S]*?DELETE FROM public\.telegram_group_load_cards\s+WHERE telegram_chat_id = _old_chat_id;/);
    // Unique-key collisions removed before the move.
    expect(fn).toMatch(
      /DELETE FROM public\.telegram_load_documents d[\s\S]*?n\.telegram_file_id = d\.telegram_file_id/);
    expect(fn).toMatch(
      /DELETE FROM public\.telegram_drop_load_proposals p[\s\S]*?n\.source_update_id = p\.source_update_id/);
    // Proposals repoint to the new active binding (confirm checks it).
    expect(fn).toContain('binding_id = COALESCE(_new_binding_id, binding_id)');
    // Only unsent reminders and group alerts move, as before.
    expect(fn).toMatch(
      /UPDATE public\.telegram_load_reminders SET telegram_chat_id = _new_chat_id\s+WHERE telegram_chat_id = _old_chat_id AND sent_at IS NULL/);
    expect(fn).toMatch(/telegram_load_alerts[\s\S]*?chat_kind = 'group'/);
    // Guards and grants preserved.
    expect(fn).toMatch(/_old_chat_id >= 0 OR _new_chat_id >= 0/);
    expect(mig).toContain(
      'REVOKE ALL ON FUNCTION public.telegram_chat_migrate(bigint,bigint) FROM PUBLIC, anon, authenticated');
    expect(mig).toContain(
      'GRANT EXECUTE ON FUNCTION public.telegram_chat_migrate(bigint,bigint) TO service_role');
  });
});

describe('final audit fix 5 — review submit never overwrites', () => {
  it('milestone submit rejects duplicates, withdrawn keeps its error', () => {
    const fn = fnSlice('submit_verified_hire_review', 'submit_recruiter_review');
    expect(fn).toContain("RAISE EXCEPTION 'review_already_submitted'");
    expect(fn).toContain("RAISE EXCEPTION 'review_withdrawn'");
    expect(fn).toContain('ON CONFLICT (application_id, milestone) DO NOTHING');
    expect(fn).not.toContain('DO UPDATE');
    // Original/moderation columns are never written by submit.
    expect(fn).not.toMatch(/original_rating\s*=/);
    expect(fn).not.toMatch(/moderation_status\s*=/);
    expect(mig).toContain(
      'GRANT EXECUTE ON FUNCTION public.submit_verified_hire_review(uuid, text, integer, text, boolean, boolean, integer, integer) TO authenticated');
  });

  it('legacy post_hire submit follows the same rule', () => {
    const fn = fnSlice('submit_recruiter_review');
    expect(fn).toContain("r.milestone = 'post_hire'");
    expect(fn).toContain("RAISE EXCEPTION 'review_already_submitted'");
    expect(fn).toContain("RAISE EXCEPTION 'review_withdrawn'");
    expect(fn).toContain('ON CONFLICT (application_id, milestone) DO NOTHING');
    expect(fn).not.toContain('DO UPDATE');
  });

  it('driver UI explains the rejection and no longer offers overwrite', () => {
    const ui = read('src/components/opportunities/DriverApplicationsPanel.tsx');
    expect(ui).toContain("message.includes('review_already_submitted')");
    expect(ui).toContain('already saved and cannot be overwritten');
    expect(ui).toContain('resolution update');
    expect(ui).not.toContain('Update milestone review');
    expect(ui).not.toContain('saved, you can update it');
    expect(ui).toContain('Milestone review saved');
  });
});
