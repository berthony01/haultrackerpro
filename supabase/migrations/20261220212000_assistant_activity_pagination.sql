-- Assistant activity: server pagination + filters + total. Old RPCs unchanged.
CREATE OR REPLACE FUNCTION public.list_my_assistant_audit_page(_limit int DEFAULT 10,_offset int DEFAULT 0,_entity text DEFAULT NULL,_days int DEFAULT NULL,_person text DEFAULT NULL)
RETURNS TABLE(id uuid,created_at timestamptz,action text,entity_type text,entity_id uuid,driver_user_id uuid,driver_email text,metadata jsonb,total_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT al.id,al.created_at,al.action,al.entity_type,al.entity_id,al.driver_user_id,
  (SELECT lower(email) FROM auth.users u WHERE u.id=al.driver_user_id),al.metadata,
  count(*) OVER()
 FROM public.assistant_audit_log al
 WHERE al.assistant_user_id=auth.uid()
  AND (_entity IS NULL OR al.entity_type=_entity)
  AND (_days IS NULL OR al.created_at >= now()-make_interval(days=>GREATEST(1,LEAST(_days,365))))
  AND (_person IS NULL OR (SELECT lower(email) FROM auth.users u WHERE u.id=al.driver_user_id) ILIKE '%'||_person||'%')
 ORDER BY al.created_at DESC
 LIMIT GREATEST(1,LEAST(COALESCE(_limit,10),50)) OFFSET GREATEST(0,COALESCE(_offset,0));
$$;
CREATE OR REPLACE FUNCTION public.list_driver_assistant_audit_page(_limit int DEFAULT 10,_offset int DEFAULT 0,_entity text DEFAULT NULL,_days int DEFAULT NULL,_person text DEFAULT NULL)
RETURNS TABLE(id uuid,created_at timestamptz,action text,entity_type text,entity_id uuid,assistant_user_id uuid,assistant_email text,metadata jsonb,total_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT al.id,al.created_at,al.action,al.entity_type,al.entity_id,al.assistant_user_id,
  COALESCE(da.invite_email,(SELECT lower(email) FROM auth.users u WHERE u.id=al.assistant_user_id)),al.metadata,
  count(*) OVER()
 FROM public.assistant_audit_log al LEFT JOIN public.driver_assistants da ON da.id=al.delegate_id
 WHERE al.driver_user_id=auth.uid()
  AND (_entity IS NULL OR al.entity_type=_entity)
  AND (_days IS NULL OR al.created_at >= now()-make_interval(days=>GREATEST(1,LEAST(_days,365))))
  AND (_person IS NULL OR COALESCE(da.invite_email,(SELECT lower(email) FROM auth.users u WHERE u.id=al.assistant_user_id)) ILIKE '%'||_person||'%')
 ORDER BY al.created_at DESC
 LIMIT GREATEST(1,LEAST(COALESCE(_limit,10),50)) OFFSET GREATEST(0,COALESCE(_offset,0));
$$;
REVOKE ALL ON FUNCTION public.list_my_assistant_audit_page(int,int,text,int,text),public.list_driver_assistant_audit_page(int,int,text,int,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.list_my_assistant_audit_page(int,int,text,int,text),public.list_driver_assistant_audit_page(int,int,text,int,text) TO authenticated;
