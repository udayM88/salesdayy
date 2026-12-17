CREATE OR REPLACE FUNCTION public.guard_profile_access() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.access_status IS DISTINCT FROM OLD.access_status OR NEW.access_changed_at IS DISTINCT FROM OLD.access_changed_at OR NEW.access_changed_by IS DISTINCT FROM OLD.access_changed_by THEN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Admin access is required'; END IF;
  IF NEW.id = auth.uid() THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = NEW.id AND r.role = 'super_admin') THEN RAISE EXCEPTION 'The designated super admin is protected'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = NEW.id AND r.role = 'admin') AND NOT public.has_role(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'Only the super admin can manage admins'; END IF;
  IF OLD.access_status = 'deleted' AND NEW.access_status IS DISTINCT FROM OLD.access_status THEN RAISE EXCEPTION 'A former user cannot be reactivated'; END IF;
  NEW.access_changed_at := now(); NEW.access_changed_by := auth.uid();
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER guard_profile_access BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile_access();

CREATE OR REPLACE FUNCTION public.dashboard_snapshot(_from timestamptz, _to timestamptz, _campaign uuid, _agent uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
WITH filtered_calls AS MATERIALIZED (
 SELECT c.* FROM public.calls c WHERE c.started_at >= _from AND c.started_at < _to AND (_campaign IS NULL OR c.campaign_id = _campaign) AND (_agent IS NULL OR c.user_id = _agent) AND (public.has_role(auth.uid(),'admin') OR c.user_id = auth.uid())
), filtered_leads AS MATERIALIZED (
 SELECT l.* FROM public.leads l WHERE l.created_at >= _from AND l.created_at < _to AND (_campaign IS NULL OR l.campaign_id = _campaign) AND (_agent IS NULL OR l.assigned_to = _agent) AND (public.has_role(auth.uid(),'admin') OR l.assigned_to = auth.uid())
), filtered_callbacks AS MATERIALIZED (
 SELECT l.* FROM public.leads l WHERE l.callback_at >= _from AND l.callback_at < _to AND (_campaign IS NULL OR l.campaign_id = _campaign) AND (_agent IS NULL OR l.assigned_to = _agent) AND (public.has_role(auth.uid(),'admin') OR l.assigned_to = auth.uid())
), filtered_quality AS MATERIALIZED (
 SELECT q.* FROM public.lead_quality_reviews q JOIN public.leads l ON l.id=q.lead_id WHERE q.created_at >= _from AND q.created_at < _to AND (_campaign IS NULL OR l.campaign_id = _campaign) AND (_agent IS NULL OR q.user_id = _agent) AND (public.has_role(auth.uid(),'admin') OR q.user_id = auth.uid())
), filtered_reviews AS MATERIALIZED (
 SELECT r.* FROM public.call_reviews r JOIN filtered_calls c ON c.id=r.call_id
), agent_rows AS (
 SELECT p.id,p.full_name,p.status,p.access_status,count(c.id) AS calls,count(c.id) FILTER(WHERE c.connected) AS connected,COALESCE(avg(c.talk_seconds) FILTER(WHERE c.connected),0) AS avg_talk,count(c.id) FILTER(WHERE c.disposition='meeting_booked') AS meetings FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id AND r.role='bdr' LEFT JOIN filtered_calls c ON c.user_id=p.id WHERE (_agent IS NULL OR p.id=_agent) AND (public.has_role(auth.uid(),'admin') OR p.id=auth.uid()) GROUP BY p.id,p.full_name,p.status,p.access_status
), campaign_rows AS (
 SELECT p.id,p.name,count(c.id) AS calls,count(c.id) FILTER(WHERE c.connected) AS connected,count(c.id) FILTER(WHERE c.disposition='meeting_booked') AS meetings FROM public.campaigns p LEFT JOIN filtered_calls c ON c.campaign_id=p.id WHERE _campaign IS NULL OR p.id=_campaign GROUP BY p.id,p.name
)
SELECT jsonb_build_object(
 'calls',(SELECT jsonb_build_object('total',count(*),'connected',count(*) FILTER(WHERE connected),'avg_talk',COALESCE(avg(talk_seconds) FILTER(WHERE connected),0),'talk_seconds',COALESCE(sum(talk_seconds),0),'meetings',count(*) FILTER(WHERE disposition='meeting_booked'),'dnc_overrides',count(*) FILTER(WHERE dnc_override)) FROM filtered_calls),
 'dispositions',COALESCE((SELECT jsonb_agg(jsonb_build_object('name',d.disposition,'value',d.total) ORDER BY d.disposition) FROM (SELECT disposition::text AS disposition,count(*) AS total FROM filtered_calls WHERE disposition IS NOT NULL GROUP BY disposition) d),'[]'::jsonb),
 'agents',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a.id,'name',a.full_name,'status',a.status,'access_status',a.access_status,'calls',a.calls,'connected',a.connected,'avg_talk',a.avg_talk,'meetings',a.meetings) ORDER BY a.full_name) FROM agent_rows a),'[]'::jsonb),
 'data',(SELECT jsonb_build_object('created',count(*),'untouched',count(*) FILTER(WHERE last_called_at IS NULL),'assigned',count(*) FILTER(WHERE assigned_to IS NOT NULL)) FROM filtered_leads),
 'callbacks',(SELECT jsonb_build_object('scheduled',count(*) FILTER(WHERE callback_state='scheduled'),'missed',count(*) FILTER(WHERE callback_state='missed'),'completed',count(*) FILTER(WHERE callback_state='completed'),'due_soon',count(*) FILTER(WHERE callback_state='scheduled' AND callback_at <= now() + interval '30 minutes')) FROM filtered_callbacks),
 'quality',(SELECT jsonb_build_object('pending',count(*) FILTER(WHERE status IN ('pending','returned')),'approved',count(*) FILTER(WHERE status='approved' OR (status='delivered' AND delivery_route='approved')),'qualified',count(*) FILTER(WHERE status='qualified' OR (status='delivered' AND delivery_route='qualified')),'disqualified',count(*) FILTER(WHERE status='disqualified'),'delivered',count(*) FILTER(WHERE status='delivered'),'human_rating',avg(human_rating)) FROM filtered_quality),
 'reviews',(SELECT jsonb_build_object('ready',count(*) FILTER(WHERE recording_status='ready'),'processing',count(*) FILTER(WHERE analysis_status='processing'),'failed_upload',count(*) FILTER(WHERE recording_status='failed'),'failed_analysis',count(*) FILTER(WHERE analysis_status='failed'),'missing',count(*) FILTER(WHERE recording_path IS NULL)) FROM filtered_reviews),
 'campaigns',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'calls',p.calls,'connected',p.connected,'meetings',p.meetings) ORDER BY p.name) FROM campaign_rows p),'[]'::jsonb)
)
$$;
REVOKE ALL ON FUNCTION public.dashboard_snapshot(timestamptz,timestamptz,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dashboard_snapshot(timestamptz,timestamptz,uuid,uuid) TO authenticated;