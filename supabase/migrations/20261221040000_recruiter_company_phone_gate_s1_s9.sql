-- HaulTrackerPro S1-S9 builder fix (Bert approved Dec 21, 2026).
--
-- S1: a valid company phone is mandatory before a recruiter can post.
-- Existing phoneless profiles are blocked at Post/Publish (client readiness
-- dialog collects the phone) and at the server: both readiness functions,
-- profile persistence, setup-state, and posting-terms acceptance now
-- require public.is_valid_company_phone(company_phone). A company website
-- stays optional everywhere; nothing here reads company_website.
--
-- S8: phone format mirrors the client isValidCompanyPhone rule exactly:
-- optional trailing extension (x9 / ext. 123 / extension 45), then either
-- +international with 7-15 digits, or US-style 10 digits (11 starting
-- with 1). Bare 7-digit numbers and punctuation-only strings are rejected.
--
-- S4: CPM recruiter-provided weekly gross is bounded by CPM x total
-- weekly miles (+10%) when loaded miles are blank, so an inflated gross
-- cannot publish unchecked. Mirrors validateOpportunityReadiness.
--
-- Patch-in-place against live function bodies so unrelated live behavior
-- is preserved byte-for-byte. Idempotent: already-patched functions are
-- skipped; a missing anchor raises instead of silently doing nothing.
-- No pricing, payment, domain, DNS, or data change. No rows are updated:
-- phoneless recruiters keep their profiles and listings; they add a phone
-- through the readiness dialog / profile form to post again.

BEGIN;

CREATE OR REPLACE FUNCTION public.is_valid_company_phone(_phone text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $function$
  SELECT CASE
    WHEN _phone IS NULL OR btrim(_phone) = '' THEN false
    ELSE (
      WITH main AS (
        SELECT btrim(
          regexp_replace(
            btrim(_phone),
            '[\s,;]*(x|ext\.?|extension)\s*\d{1,6}\s*$',
            '',
            'i'
          )
        ) AS v
      ),
      digits AS (
        SELECT v, regexp_replace(v, '\D', '', 'g') AS d FROM main
      )
      SELECT
        v <> ''
        AND v ~ '^\+?[0-9().\s-]+$'
        AND CASE
          WHEN v LIKE '+%' THEN
            length(d) BETWEEN 7 AND 15 AND left(d, 1) <> '0'
          ELSE
            length(d) = 10
            OR (length(d) = 11 AND left(d, 1) = '1')
        END
      FROM digits
    )
  END;
$function$;

REVOKE ALL ON FUNCTION public.is_valid_company_phone(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_valid_company_phone(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_valid_company_phone(text)
  TO authenticated, service_role;

DO $phone_gate$
DECLARE
  _fn text;
  _def text;
  _anchor text;
  _replacement text;
BEGIN
  -- 1+2. Both server readiness functions gain the phone requirement.
  FOREACH _fn IN ARRAY ARRAY[
    'recruiter_profile_can_manage_opportunities',
    'current_user_can_manage_recruiter_opportunities'
  ]
  LOOP
    SELECT pg_get_functiondef(p.oid) INTO _def
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = _fn;
    IF _def IS NULL THEN
      RAISE EXCEPTION 'function % not found', _fn;
    END IF;
    IF position('is_valid_company_phone' in _def) > 0 THEN
      CONTINUE;
    END IF;
    _anchor := '      AND (' || chr(10)
      || '        rp.posting_terms_accepted_at IS NOT NULL';
    IF position(_anchor in _def) = 0 THEN
      RAISE EXCEPTION 'anchor not found in %', _fn;
    END IF;
    _replacement := '      AND public.is_valid_company_phone(rp.company_phone)'
      || chr(10) || _anchor;
    EXECUTE replace(_def, _anchor, _replacement);
  END LOOP;

  -- 3. Profile persistence refuses to save without a valid company phone,
  --    so no client path can store a phoneless profile again. The website
  --    argument is untouched: blank/null website still saves.
  SELECT pg_get_functiondef(p.oid) INTO _def
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'persist_my_recruiter_profile';
  IF _def IS NULL THEN
    RAISE EXCEPTION 'function persist_my_recruiter_profile not found';
  END IF;
  IF position('is_valid_company_phone' in _def) = 0 THEN
    _anchor := '  IF _profile_id IS NULL THEN' || chr(10)
      || '    INSERT INTO public.recruiter_profiles (';
    IF position(_anchor in _def) = 0 THEN
      RAISE EXCEPTION 'anchor not found in persist_my_recruiter_profile';
    END IF;
    _replacement :=
      '  IF NOT public.is_valid_company_phone(_company_phone) THEN' || chr(10)
      || '    RAISE EXCEPTION ''Company phone is required. Drivers need a phone number to reach your company; a company website is optional.''' || chr(10)
      || '      USING ERRCODE = ''22023'',' || chr(10)
      || '            DETAIL = ''missing_requirements=company_phone'';' || chr(10)
      || '  END IF;' || chr(10) || chr(10)
      || _anchor;
    EXECUTE replace(_def, _anchor, _replacement);
  END IF;

  -- 4. Setup state reports the company_phone missing token.
  SELECT pg_get_functiondef(p.oid) INTO _def
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'ensure_my_recruiter_setup_state';
  IF _def IS NULL THEN
    RAISE EXCEPTION 'function ensure_my_recruiter_setup_state not found';
  END IF;
  IF position('is_valid_company_phone' in _def) = 0 THEN
    _anchor := '  IF _rp.posting_terms_accepted_at IS NULL';
    IF position(_anchor in _def) = 0 THEN
      RAISE EXCEPTION 'anchor not found in ensure_my_recruiter_setup_state';
    END IF;
    _replacement :=
      '  IF NOT public.is_valid_company_phone(_rp.company_phone) THEN' || chr(10)
      || '    _missing := array_append(_missing, ''company_phone'');' || chr(10)
      || '  END IF;' || chr(10)
      || _anchor;
    EXECUTE replace(_def, _anchor, _replacement);
  END IF;

  -- 5. Posting terms cannot be stamped for a phoneless profile.
  SELECT pg_get_functiondef(p.oid) INTO _def
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'accept_recruiter_posting_terms';
  IF _def IS NULL THEN
    RAISE EXCEPTION 'function accept_recruiter_posting_terms not found';
  END IF;
  IF position('is_valid_company_phone' in _def) = 0 THEN
    _anchor := '  IF array_length(_missing, 1) IS NOT NULL THEN';
    IF position(_anchor in _def) = 0 THEN
      RAISE EXCEPTION 'anchor not found in accept_recruiter_posting_terms';
    END IF;
    _replacement :=
      '  IF NOT public.is_valid_company_phone(_rp.company_phone) THEN' || chr(10)
      || '    _missing := array_append(_missing, ''company_phone'');' || chr(10)
      || '  END IF;' || chr(10) || chr(10)
      || _anchor;
    EXECUTE replace(_def, _anchor, _replacement);
  END IF;

  -- 6. S4 server mirror: bound CPM recruiter gross by CPM x total miles.
  SELECT pg_get_functiondef(p.oid) INTO _def
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'opportunity_publication_blockers';
  IF _def IS NULL THEN
    RAISE EXCEPTION 'function opportunity_publication_blockers not found';
  END IF;
  IF position('S4 total-miles ceiling' in _def) = 0 THEN
    _anchor := '  ------------------------------------------------------------------'
      || chr(10) || '  -- Return unique, alphabetically sorted set.';
    IF position(_anchor in _def) = 0 THEN
      RAISE EXCEPTION 'anchor not found in opportunity_publication_blockers';
    END IF;
    _replacement :=
      '  -- S4 total-miles ceiling: with loaded miles blank there is no' || chr(10)
      || '  -- derived gross, so bound the recruiter-provided gross by' || chr(10)
      || '  -- CPM x total weekly miles (+10%). Under-claims stay allowed' || chr(10)
      || '  -- because unpaid deadhead legitimately lowers gross.' || chr(10)
      || '  IF o.pay_model = ''cpm''' || chr(10)
      || '     AND o.cpm IS NOT NULL AND public._opportunity_numeric_is_finite(o.cpm)' || chr(10)
      || '     AND o.cpm > 0 AND o.cpm <= 5' || chr(10)
      || '     AND o.estimated_weekly_miles IS NOT NULL' || chr(10)
      || '     AND public._opportunity_numeric_is_finite(o.estimated_weekly_miles)' || chr(10)
      || '     AND o.estimated_weekly_miles > 0' || chr(10)
      || '     AND o.estimated_weekly_gross IS NOT NULL' || chr(10)
      || '     AND public._opportunity_numeric_is_finite(o.estimated_weekly_gross)' || chr(10)
      || '     AND o.estimated_weekly_gross > o.cpm * o.estimated_weekly_miles * 1.1' || chr(10)
      || '  THEN' || chr(10)
      || '    _b := array_append(_b, ''Recruiter-provided weekly gross differs from derived gross by more than 10%. Resolve the conflict before publishing.'');' || chr(10)
      || '  END IF;' || chr(10) || chr(10)
      || _anchor;
    EXECUTE replace(_def, _anchor, _replacement);
  END IF;
END
$phone_gate$;

COMMIT;
