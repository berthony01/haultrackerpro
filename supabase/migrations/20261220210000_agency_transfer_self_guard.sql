-- Workspace tabs safety: server rejects agency self-transfer.
CREATE OR REPLACE FUNCTION public.agency_lifecycle_action(
  _agency_id uuid, _action text, _new_owner_user_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid; v_is_member boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE='42501'; END IF;
  SELECT owner_user_id INTO v_owner FROM public.agency_profiles WHERE id = _agency_id;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'agency not found' USING ERRCODE='42501'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.agency_members
                  WHERE agency_id = _agency_id AND member_user_id = auth.uid()
                    AND status = 'active') INTO v_is_member;
  IF _action = 'archive' THEN
    IF v_owner <> auth.uid() THEN RAISE EXCEPTION 'only the owner can archive' USING ERRCODE='42501'; END IF;
    UPDATE public.agency_profiles
       SET lifecycle_status = 'archived', lifecycle_changed_at = now(), updated_at = now()
     WHERE id = _agency_id;
  ELSIF _action = 'transfer' THEN
    IF v_owner <> auth.uid() THEN RAISE EXCEPTION 'only the owner can transfer' USING ERRCODE='42501'; END IF;
    IF _new_owner_user_id = v_owner THEN RAISE EXCEPTION 'cannot transfer agency to yourself' USING ERRCODE='22023'; END IF;
    IF _new_owner_user_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.agency_members
       WHERE agency_id = _agency_id AND member_user_id = _new_owner_user_id AND status = 'active') THEN
      RAISE EXCEPTION 'new owner must be an active member' USING ERRCODE='22023';
    END IF;
    UPDATE public.agency_members SET role = 'agency_member', updated_at = now()
     WHERE agency_id = _agency_id AND member_user_id = v_owner;
    UPDATE public.agency_members SET role = 'agency_owner', updated_at = now()
     WHERE agency_id = _agency_id AND member_user_id = _new_owner_user_id;
    UPDATE public.agency_profiles
       SET owner_user_id = _new_owner_user_id, lifecycle_status = 'transferred',
           lifecycle_changed_at = now(), updated_at = now()
     WHERE id = _agency_id;
    PERFORM public.b2_notify(_new_owner_user_id, 'agency_transferred',
      'Agency ownership transferred', 'You are now the owner of this agency workspace.',
      jsonb_build_object('agency_id', _agency_id),
      'agency_transferred:' || _agency_id || ':' || _new_owner_user_id);
  ELSIF _action = 'leave' THEN
    IF v_owner = auth.uid() THEN
      RAISE EXCEPTION 'owners archive or transfer instead of leaving' USING ERRCODE='42501';
    END IF;
    IF NOT v_is_member THEN RAISE EXCEPTION 'not an active member' USING ERRCODE='42501'; END IF;
    UPDATE public.agency_members
       SET status = 'revoked', revoked_at = now(), updated_at = now()
     WHERE agency_id = _agency_id AND member_user_id = auth.uid();
  ELSE
    RAISE EXCEPTION 'unknown action' USING ERRCODE='22023';
  END IF;
  RETURN jsonb_build_object('agency_id', _agency_id, 'action', _action, 'ok', true);
END $$;
REVOKE ALL ON FUNCTION public.agency_lifecycle_action(uuid,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agency_lifecycle_action(uuid,text,uuid) TO authenticated;
