CREATE OR REPLACE FUNCTION public.dashboard_snapshot_filtered(_from timestamptz, _to timestamptz, _campaign text, _agent text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT public.dashboard_snapshot(_from,_to,NULLIF(_campaign,'')::uuid,NULLIF(_agent,'')::uuid)
$$;
REVOKE ALL ON FUNCTION public.dashboard_snapshot_filtered(timestamptz,timestamptz,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dashboard_snapshot_filtered(timestamptz,timestamptz,text,text) TO authenticated;