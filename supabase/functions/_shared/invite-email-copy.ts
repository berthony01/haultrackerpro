// Pure invite-email copy shared by the template and behavioral tests.
// Truth rule (Dec 20, 2026 strict audit defect 1): the in-app Pending
// invitations surface lists ONLY assistant and company-team (recruiter)
// invites. Company-connection and agency-team invitees must be directed to
// the email link, never to a Pending invitations card that will not exist.
export type InviteEmailKind = 'assistant' | 'company' | 'agency' | 'recruiter'

export function inviteAcceptDirections(kind: InviteEmailKind): string {
  const base =
    'Sign in with the exact email address this invitation was sent to, then accept.'
  if (kind === 'assistant' || kind === 'recruiter') {
    return `${base} You can also accept inside HaulTrackerPro: open Choose a workspace, Dispatch, Safety, or Assistant and look for Pending invitations.`
  }
  if (kind === 'company') {
    return `${base} Use the button in this email to review the connection request.`
  }
  return `${base} Use the button in this email to review and accept the agency team invitation.`
}
