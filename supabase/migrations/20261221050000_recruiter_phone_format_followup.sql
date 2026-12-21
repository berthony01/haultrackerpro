-- HaulTrackerPro S1-S9 re-audit follow-up (Bert approved Dec 21, 2026).
--
-- Tightens public.is_valid_company_phone to mirror the client
-- isValidCompanyPhone rule exactly after the independent re-audit found
-- residual laxity: punctuation sprinkled around digits
-- ("..........7135550142", "713....555-0142") and placeholder numbers
-- ("0000000000") passed both validators. Now: no leading/trailing
-- punctuation (a balanced "(713)" area code excepted), no doubled
-- separators, no all-same-digit placeholder, US numbers may not start
-- with 0. Extension, +international 7-15 digits, and US 10 digits
-- (11 starting with 1) are unchanged. A company website stays optional;
-- nothing here reads company_website. No rows are updated. Existing
-- profiles with a now-invalid stored phone are gated from posting until
-- they correct it, same recovery path as the phone gate.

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
        AND v !~ '[().\s-]$'
        AND (
          regexp_replace(v, '^\+', '') !~ '^[.\s-]'
        )
        AND (
          CASE
            WHEN v ~ '[()]'
              THEN v ~ '^\+?[\d\s.-]*\(\d{2,4}\)[\d\s.-]*\d$'
            ELSE true
          END
        )
        AND regexp_replace(regexp_replace(v, '\s+', ' ', 'g'), '\)(?=[-. ])', ')', 'g')
            !~ '[-.\s]{2,}'
        AND d !~ '^(\d)\1+$'
        AND CASE
          WHEN v LIKE '+%' THEN
            length(d) BETWEEN 7 AND 15 AND left(d, 1) <> '0'
          WHEN length(d) = 10 THEN
            left(d, 1) <> '0'
          ELSE
            length(d) = 11 AND left(d, 1) = '1' AND substring(d, 2, 1) <> '0'
        END
      FROM digits
    )
  END;
$function$;

REVOKE ALL ON FUNCTION public.is_valid_company_phone(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_valid_company_phone(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_valid_company_phone(text)
  TO authenticated, service_role;

COMMIT;
