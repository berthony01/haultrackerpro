-- Invite fix Dec 20, 2026: in-app pending accept for recruiter workspace
-- staff (Dispatch / Safety seats).
--
-- Root cause: recruiter team invites could only be accepted through the
-- one-time token link, and the team panel never emailed that link, so a
-- pending dispatcher/safety invitee who signed in with the exact invited
-- email saw no invitation and no Accept control anywhere in the app.
-- Assistant invites already had list/accept-by-id RPCs; recruiter staff
-- did not. This migration adds the mirror pair. Additive only: two new
-- functions, no table or data changes, existing pending invites preserved
-- and become acceptable in-app without rotating their token.
--
-- accept_my_pending_recruiter_invite mirrors accept_recruiter_member_invite
-- checks exactly (exact email, pending, unexpired, already-member, seat
-- limit re-count under the workspace lock, token cleared, audit row), but
-- looks the invite up by id for the signed-in invitee instead of by token.

BEGIN;

CREATE OR REPLACE FUNCTION public.list_my_pending_recruiter_invites()
RETURNS TABLE (
  id uuid,
  recruiter_id uuid,
  company_name text,
  invite_email text,
  role text,
  permissions jsonb,
  invited_at timestamptz,
  invite_expires_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id,
         m.recruiter_id,
         rp.company_name,
         m.invite_email::text,
         m.role::text,
         m.permissions,
         m.invited_at,
         m.invite_expires_at
    FROM public.recruiter_members m
    JOIN public.recruiter_profiles rp ON rp.id = m.recruiter_id
   WHERE m.status = 'pending'
     AND m.role <> 'recruiter_owner'
     AND m.invite_expires_at IS NOT NULL
     AND m.invite_expires_at > now()
     AND lower(m.invite_email::text) =
         (SELECT lower(btrim(u.email::text)) FROM auth.users u WHERE u.id = auth.uid())
   ORDER BY m.invited_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.accept_my_pending_recruiter_invite(_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _email text;
  _recruiter_id uuid;
  _lock_id uuid;
  _limit integer;
  _occupied integer;
  _row public.recruiter_members%ROWTYPE;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT lower(btrim(u.email::text)) INTO _email FROM auth.users u WHERE u.id = _uid;
  IF _email IS NULL OR _email = '' OR _id IS NULL THEN
    RAISE EXCEPTION 'Invalid invitation' USING ERRCODE = '22023';
  END IF;

  -- Resolve the invitation's workspace WITHOUT locking the membership row,
  -- so the workspace lock can always be taken first (same lock order as
  -- accept_recruiter_member_invite).
  SELECT m.recruiter_id INTO _recruiter_id
    FROM public.recruiter_members m
   WHERE m.id = _id
     AND m.status = 'pending'
     AND m.role <> 'recruiter_owner'
     AND m.invite_expires_at IS NOT NULL
     AND m.invite_expires_at > now()
     AND lower(m.invite_email::text) = _email;

  IF _recruiter_id IS NULL THEN
    RAISE EXCEPTION 'Invalid invitation' USING ERRCODE = '22023';
  END IF;

  SELECT rp.id INTO _lock_id
    FROM public.recruiter_profiles rp
   WHERE rp.id = _recruiter_id
   FOR UPDATE;

  IF _lock_id IS NULL THEN
    RAISE EXCEPTION 'Invalid invitation' USING ERRCODE = '22023';
  END IF;

  -- Re-validate and lock the membership row SECOND, under the workspace lock.
  SELECT * INTO _row
    FROM public.recruiter_members m
   WHERE m.id = _id
     AND m.status = 'pending'
     AND m.role <> 'recruiter_owner'
     AND m.invite_expires_at IS NOT NULL
     AND m.invite_expires_at > now()
     AND lower(m.invite_email::text) = _email
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid invitation' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.recruiter_members m2
     WHERE m2.recruiter_id = _row.recruiter_id
       AND m2.member_user_id = _uid
       AND m2.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Already a member' USING ERRCODE = '22023';
  END IF;

  -- An unexpired pending invitation already occupies its seat, so acceptance
  -- adds none. It must still fail when the workspace is currently OVER its
  -- allowed limit. Recount directly after both locks (no STABLE helper).
  SELECT 1 + count(*)::integer INTO _occupied
    FROM public.recruiter_members m
   WHERE m.recruiter_id = _row.recruiter_id
     AND m.role <> 'recruiter_owner'
     AND (
       m.status = 'active'
       OR (
         m.status = 'pending'
         AND m.invite_expires_at IS NOT NULL
         AND m.invite_expires_at > now()
       )
     );

  _limit := public.recruiter_team_seat_limit(_row.recruiter_id);

  IF _limit IS NULL OR _limit < 1 OR _occupied > _limit THEN
    RAISE EXCEPTION 'Team seat limit reached' USING ERRCODE = '22023';
  END IF;

  UPDATE public.recruiter_members m
     SET member_user_id = _uid,
         status = 'active',
         accepted_at = now(),
         invite_token_hash = NULL,
         invite_expires_at = NULL,
         updated_at = now()
   WHERE m.id = _row.id
     AND m.status = 'pending'
   RETURNING * INTO _row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid invitation' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.recruiter_member_audit_log (
    recruiter_id, member_id, actor_user_id, event_type, target_user_id, invite_email, metadata
  ) VALUES (_row.recruiter_id, _row.id, _uid, 'invite_accepted', _uid, _row.invite_email,
            jsonb_build_object('role', _row.role::text, 'via', 'in_app'));

  RETURN jsonb_build_object(
    'membership_id', _row.id,
    'recruiter_id', _row.recruiter_id,
    'role', _row.role::text,
    'status', _row.status::text,
    'accepted_at', _row.accepted_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.list_my_pending_recruiter_invites() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_my_pending_recruiter_invite(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_pending_recruiter_invites() TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_my_pending_recruiter_invite(uuid) TO authenticated;

COMMIT;
