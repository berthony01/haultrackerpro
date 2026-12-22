-- Public job listings (Dec 21, 2026, Bert): Find Work list + each active
-- opportunity page are public signed-out. list_public_jobs is the list
-- twin of get_public_job: active listings only, same visibility predicate
-- as the signed-in driver list (auto-live publish, admin moderation, and
-- expiry rules unchanged), safe fields only. No contact details: no
-- phone, email, website, or recruiter account ids are selected.
-- CREATE OR REPLACE only; safe to rerun. No data rows change.

CREATE OR REPLACE FUNCTION public.list_public_jobs()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT COALESCE(jsonb_agg(job ORDER BY featured DESC, published_at DESC NULLS LAST), '[]'::jsonb)
  FROM (
    SELECT
      o.featured AS featured,
      o.published_at AS published_at,
      jsonb_build_object(
        'id',o.id,'title',o.title,'company_name',o.company_name,'description',o.description,
        'hiring_city',o.hiring_city,'hiring_state',o.hiring_state,'hiring_states',o.hiring_states,
        'route_type',o.route_type,'driver_type',o.driver_type,'trailer_type',o.trailer_type,
        'home_time',o.home_time,'benefits',o.benefits,'requirements',o.requirements,
        'required_cdl_class',o.required_cdl_class,'required_endorsements',o.required_endorsements,
        'min_years_experience',o.min_years_experience,'pay_model',o.pay_model,'cpm',o.cpm,
        'flat_weekly_pay',o.flat_weekly_pay,'percentage_pay',o.percentage_pay,
        'salary_amount',o.salary_amount,'salary_frequency',o.salary_frequency,
        'sign_on_bonus',o.sign_on_bonus,
        'estimated_weekly_gross',o.estimated_weekly_gross,'estimated_weekly_miles',o.estimated_weekly_miles,
        'detention_pay',o.detention_pay,'layover_pay',o.layover_pay,'deadhead_paid',o.deadhead_paid,
        'pets_allowed',o.pets_allowed,'riders_allowed',o.riders_allowed,'forced_dispatch',o.forced_dispatch,
        'equipment_year',o.equipment_year,'employment_model',o.employment_model,
        'team_configuration',o.team_configuration,'featured',o.featured,
        'published_at',o.published_at,'expires_at',o.expires_at,
        'verified_carrier', (rp.verification_status='approved'),
        'dot_mc_verified', (COALESCE(o.dot_mc_verification_status,rp.dot_mc_verification_status)='verified')
      ) AS job
    FROM public.opportunities o JOIN public.recruiter_profiles rp ON rp.id=o.recruiter_id
    WHERE o.status='active' AND o.admin_review_status='approved'
      AND (o.expires_at IS NULL OR o.expires_at>now())
      AND public.recruiter_profile_can_manage_opportunities(o.recruiter_id)
      AND NOT public.is_qa_fixture_root('recruiter_profile',o.recruiter_id)
    ORDER BY o.featured DESC, o.published_at DESC NULLS LAST
    LIMIT 100
  ) rows;
$$;
REVOKE ALL ON FUNCTION public.list_public_jobs() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_jobs() TO anon, authenticated;

-- Detail twin: same predicate and safe-field rule, plus the salary /
-- sign-on / employment fields the public list now carries, so list and
-- detail never disagree about pay.
CREATE OR REPLACE FUNCTION public.get_public_job(_opportunity_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT jsonb_build_object(
    'id',o.id,'title',o.title,'company_name',o.company_name,'description',o.description,
    'hiring_city',o.hiring_city,'hiring_state',o.hiring_state,'hiring_states',o.hiring_states,
    'route_type',o.route_type,'driver_type',o.driver_type,'trailer_type',o.trailer_type,
    'home_time',o.home_time,'benefits',o.benefits,'requirements',o.requirements,
    'required_cdl_class',o.required_cdl_class,'required_endorsements',o.required_endorsements,
    'min_years_experience',o.min_years_experience,'pay_model',o.pay_model,'cpm',o.cpm,
    'flat_weekly_pay',o.flat_weekly_pay,'percentage_pay',o.percentage_pay,
    'salary_amount',o.salary_amount,'salary_frequency',o.salary_frequency,
    'sign_on_bonus',o.sign_on_bonus,
    'estimated_weekly_gross',o.estimated_weekly_gross,'estimated_weekly_miles',o.estimated_weekly_miles,
    'detention_pay',o.detention_pay,'layover_pay',o.layover_pay,'deadhead_paid',o.deadhead_paid,
    'pets_allowed',o.pets_allowed,'riders_allowed',o.riders_allowed,'forced_dispatch',o.forced_dispatch,
    'equipment_year',o.equipment_year,'employment_model',o.employment_model,
    'team_configuration',o.team_configuration,'featured',o.featured,
    'published_at',o.published_at,'expires_at',o.expires_at,
    'verified_carrier', (rp.verification_status='approved'),
    'dot_mc_verified', (COALESCE(o.dot_mc_verification_status,rp.dot_mc_verification_status)='verified')
  )
  FROM public.opportunities o JOIN public.recruiter_profiles rp ON rp.id=o.recruiter_id
  WHERE o.id=_opportunity_id AND o.status='active' AND o.admin_review_status='approved'
    AND (o.expires_at IS NULL OR o.expires_at>now())
    AND public.recruiter_profile_can_manage_opportunities(o.recruiter_id)
    AND NOT public.is_qa_fixture_root('recruiter_profile',o.recruiter_id);
$$;
REVOKE ALL ON FUNCTION public.get_public_job(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_job(uuid) TO anon, authenticated;
