import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  pendingInviteDoorLabel,
  grantedStaffPermissionLabels,
} from '@/lib/pendingInvites';

const read = (path: string) => readFileSync(path, 'utf8');

/**
 * Dec 20, 2026 invite fix regression tests.
 * Root cause: recruiter team (Dispatch/Safety) invites never emailed the
 * recipient and had no in-app pending accept, so a pending invitee signed
 * in with the exact invited email saw nothing. Assistant invites already
 * emailed and had in-app accept; both are pinned here so they cannot
 * silently regress.
 */
describe('invite email + in-app pending accept (Dec 20, 2026)', () => {
  it('recruiter team invite sends email on create and refresh with honest copy', () => {
    const panel = read('src/components/recruiter/RecruiterTeamPanel.tsx');
    expect(panel).toContain("sendInviteEmail");
    expect(panel).toContain("kind: 'recruiter'");
    expect(panel).toContain('Invite email sent');
    expect(panel).toContain('Email could not be sent');
    expect(panel).toContain('Pending invitations');
    // Refresh rotates the token, so its email must not dedupe against create.
    expect(panel).toContain('expiresAt');
  });

  it('invite email helper maps recruiter kind to its template', () => {
    const helper = read('src/lib/inviteEmail.ts');
    expect(helper).toContain("recruiter: 'recruiter-team-invite'");
  });

  it('edge function verifies a pending recruiter invite before emailing', () => {
    const fn = read('supabase/functions/send-transactional-email/index.ts');
    expect(fn).toContain("'recruiter-team-invite': { pathPrefix: '/recruiter/invite/' }");
    expect(fn).toContain("from('recruiter_members')");
    expect(fn).toContain("eq('invited_by_user_id', authedUserId)");
    expect(fn).toContain("gt('invite_expires_at'");
    const registry = read('supabase/functions/_shared/transactional-email-templates/registry.ts');
    expect(registry).toContain("'recruiter-team-invite': recruiterInviteTemplate");
    const invite = read('supabase/functions/_shared/transactional-email-templates/invite.tsx');
    expect(invite).toContain('inviteAcceptDirections(kind)');
    // Per-kind sentence truth is covered behaviorally in
    // inviteAuditDefects20261220.test.tsx (audit defect 1).
  });

  it('migration adds list + accept-by-id RPCs mirroring token accept checks', () => {
    const migration = read(
      'supabase/migrations/20261220010000_pending_recruiter_invite_in_app_accept.sql',
    );
    expect(migration).toContain('list_my_pending_recruiter_invites');
    expect(migration).toContain('accept_my_pending_recruiter_invite');
    // Exact-email, pending, unexpired, seat limit, token cleared, audit.
    expect(migration).toContain("lower(m.invite_email::text)");
    expect(migration).toContain("m.status = 'pending'");
    expect(migration).toContain('invite_expires_at > now()');
    expect(migration).toContain('recruiter_team_seat_limit');
    expect(migration).toContain('invite_token_hash = NULL');
    expect(migration).toContain("'invite_accepted'");
    expect(migration).toContain("REVOKE ALL ON FUNCTION public.accept_my_pending_recruiter_invite(uuid) FROM PUBLIC, anon");
    // Additive only: existing pending invites are preserved, never rewritten.
    expect(migration).not.toMatch(/DELETE FROM|DROP TABLE|TRUNCATE/i);
  });

  it('pending invitations surface is mounted where invitees land', () => {
    for (const page of [
      'src/pages/CapabilityLauncher.tsx',
      'src/pages/DispatchDashboard.tsx',
      'src/pages/SafetyDashboard.tsx',
      'src/pages/AssistantDashboard.tsx',
    ]) {
      expect(read(page), page).toContain('PendingInvitations');
    }
    const component = read('src/components/invites/PendingInvitations.tsx');
    expect(component).toContain('list_my_pending_recruiter_invites');
    expect(component).toContain('accept_my_pending_recruiter_invite');
    expect(component).toContain('acceptPendingAssistantInvite');
    expect(component).toContain('Nothing is shared until you tap Accept');
  });

  it('door label names Dispatch vs Safety from granted permissions only', () => {
    expect(
      pendingInviteDoorLabel({ loads_view: true, loads_dispatch: true, loads_update_status: true }),
    ).toBe('Dispatch seat');
    expect(pendingInviteDoorLabel({ loads_view: true, loads_update_status: true })).toBe(
      'Safety seat',
    );
    expect(pendingInviteDoorLabel({})).toBe('Company workspace seat');
    expect(pendingInviteDoorLabel(null)).toBe('Company workspace seat');
  });

  it('permission labels list only granted permissions (safety has no pay)', () => {
    const labels = grantedStaffPermissionLabels({ loads_view: true, loads_update_status: true });
    expect(labels).toEqual(['View driver loads', 'Update driver load status']);
    expect(labels.join(' ')).not.toMatch(/settlement|pay/i);
  });

  it('guide explains email plus in-app pending accept and expiry', () => {
    const docs = read('src/lib/docs/docsArticles.ts');
    expect(docs).toContain('Company team invites: Dispatch and Safety seats');
    expect(docs).toContain('Pending invitations inside HaulTrackerPro');
    expect(docs).toContain('expire 7 days');
  });
});
