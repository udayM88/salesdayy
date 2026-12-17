ALTER TABLE public.profiles
  ADD COLUMN access_status text NOT NULL DEFAULT 'active',
  ADD COLUMN access_changed_at timestamptz,
  ADD COLUMN access_changed_by uuid REFERENCES public.profiles(id);
ALTER TABLE public.profiles ADD CONSTRAINT profiles_access_status_check CHECK (access_status IN ('active','suspended','deleted'));
CREATE INDEX profiles_access_status_idx ON public.profiles(access_status);

CREATE TABLE public.dashboard_layouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role,
  is_default boolean NOT NULL DEFAULT false,
  layout jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dashboard_layout_owner_check CHECK (
    (user_id IS NOT NULL AND role IS NULL AND NOT is_default)
    OR (user_id IS NULL AND is_default AND role IN ('admin','bdr'))
  ),
  CONSTRAINT dashboard_layout_array_check CHECK (jsonb_typeof(layout) = 'array')
);
CREATE UNIQUE INDEX dashboard_personal_layout_idx ON public.dashboard_layouts(user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX dashboard_default_layout_idx ON public.dashboard_layouts(role) WHERE user_id IS NULL AND is_default;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dashboard_layouts TO authenticated;
GRANT ALL ON public.dashboard_layouts TO service_role;
ALTER TABLE public.dashboard_layouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY dashboard_layout_read ON public.dashboard_layouts FOR SELECT TO authenticated USING (
  user_id = (select auth.uid())
  OR (user_id IS NULL AND is_default AND ((role = 'bdr' AND (select public.has_role((select auth.uid()),'bdr'))) OR (role = 'admin' AND (select public.has_role((select auth.uid()),'admin')))))
);
CREATE POLICY dashboard_layout_insert ON public.dashboard_layouts FOR INSERT TO authenticated WITH CHECK (
  (user_id = (select auth.uid()) AND role IS NULL AND NOT is_default)
  OR (user_id IS NULL AND is_default AND (select public.has_role((select auth.uid()),'super_admin')))
);
CREATE POLICY dashboard_layout_update ON public.dashboard_layouts FOR UPDATE TO authenticated USING (
  user_id = (select auth.uid()) OR (user_id IS NULL AND (select public.has_role((select auth.uid()),'super_admin')))
) WITH CHECK (
  (user_id = (select auth.uid()) AND role IS NULL AND NOT is_default)
  OR (user_id IS NULL AND is_default AND (select public.has_role((select auth.uid()),'super_admin')))
);
CREATE POLICY dashboard_layout_delete ON public.dashboard_layouts FOR DELETE TO authenticated USING (
  user_id = (select auth.uid()) OR (user_id IS NULL AND (select public.has_role((select auth.uid()),'super_admin')))
);
CREATE POLICY salesbridge_workspace_access ON public.dashboard_layouts AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.has_workspace_access((select auth.uid())))) WITH CHECK ((select public.has_workspace_access((select auth.uid()))));

CREATE TABLE public.agent_shift_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  workdays integer[] NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  effective_from date NOT NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shift_schedule_days_check CHECK (cardinality(workdays) > 0 AND workdays <@ ARRAY[0,1,2,3,4,5,6]::integer[]),
  UNIQUE(user_id, effective_from)
);
CREATE INDEX shift_schedule_user_date_idx ON public.agent_shift_schedules(user_id, effective_from DESC);
CREATE INDEX shift_schedule_creator_idx ON public.agent_shift_schedules(created_by);
GRANT SELECT, INSERT, UPDATE ON public.agent_shift_schedules TO authenticated;
GRANT ALL ON public.agent_shift_schedules TO service_role;
ALTER TABLE public.agent_shift_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY shift_schedule_read ON public.agent_shift_schedules FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()),'admin')));
CREATE POLICY shift_schedule_insert ON public.agent_shift_schedules FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')) AND created_by = (select auth.uid()));
CREATE POLICY shift_schedule_update ON public.agent_shift_schedules FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin'))) WITH CHECK ((select public.has_role((select auth.uid()),'admin')) AND created_by = (select auth.uid()));
CREATE POLICY salesbridge_workspace_access ON public.agent_shift_schedules AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.has_workspace_access((select auth.uid())))) WITH CHECK ((select public.has_workspace_access((select auth.uid()))));

ALTER TABLE public.lead_quality_reviews
  ADD COLUMN human_rating integer,
  ADD COLUMN delivery_route text;
ALTER TABLE public.lead_quality_reviews DROP CONSTRAINT lead_quality_reviews_status_check;
ALTER TABLE public.lead_quality_reviews ADD CONSTRAINT lead_quality_reviews_status_check CHECK (status IN ('pending','approved','returned','delivered','qualified','disqualified'));
ALTER TABLE public.lead_quality_reviews ADD CONSTRAINT lead_quality_human_rating_check CHECK (human_rating IS NULL OR human_rating BETWEEN 1 AND 5);
ALTER TABLE public.lead_quality_reviews ADD CONSTRAINT lead_quality_delivery_route_check CHECK (delivery_route IS NULL OR delivery_route IN ('approved','qualified'));
UPDATE public.lead_quality_reviews SET delivery_route = 'approved' WHERE status IN ('approved','delivered');
CREATE INDEX lead_quality_status_idx ON public.lead_quality_reviews(status, created_at DESC);

CREATE TABLE public.agent_activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id),
  event_type text NOT NULL,
  campaign_id uuid REFERENCES public.campaigns(id),
  lead_id uuid REFERENCES public.leads(id),
  call_id uuid REFERENCES public.calls(id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX activity_user_time_idx ON public.agent_activity_events(user_id, occurred_at DESC);
CREATE INDEX activity_campaign_time_idx ON public.agent_activity_events(campaign_id, occurred_at DESC);
CREATE INDEX activity_actor_idx ON public.agent_activity_events(actor_id);
CREATE INDEX activity_lead_idx ON public.agent_activity_events(lead_id);
CREATE INDEX activity_call_idx ON public.agent_activity_events(call_id);
GRANT SELECT ON public.agent_activity_events TO authenticated;
GRANT ALL ON public.agent_activity_events TO service_role;
ALTER TABLE public.agent_activity_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY activity_read ON public.agent_activity_events FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()),'admin')));
CREATE POLICY salesbridge_workspace_access ON public.agent_activity_events AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.has_workspace_access((select auth.uid())))) WITH CHECK ((select public.has_workspace_access((select auth.uid()))));

CREATE OR REPLACE FUNCTION public.guard_quality_review() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.lead_id IS DISTINCT FROM OLD.lead_id OR NEW.call_id IS DISTINCT FROM OLD.call_id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN RAISE EXCEPTION 'Review source cannot change'; END IF;
 IF NEW.status = 'delivered' AND OLD.status NOT IN ('approved','qualified') THEN RAISE EXCEPTION 'Approve or qualify the lead before marking it delivered'; END IF;
 IF NEW.status IN ('returned','qualified','disqualified') AND btrim(NEW.feedback) = '' THEN RAISE EXCEPTION 'Add quality feedback for this decision'; END IF;
 IF OLD.status IN ('delivered','disqualified') AND NEW.status IS DISTINCT FROM OLD.status THEN RAISE EXCEPTION 'This quality decision is final'; END IF;
 IF OLD.status IN ('approved','qualified') AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'delivered' THEN RAISE EXCEPTION 'Only delivery is allowed after this decision'; END IF;
 IF NEW.status = 'approved' THEN NEW.delivery_route := 'approved'; END IF;
 IF NEW.status = 'qualified' THEN NEW.delivery_route := 'qualified'; END IF;
 IF NEW.status = 'delivered' THEN NEW.delivery_route := OLD.delivery_route; END IF;
 IF NEW.status IN ('pending','returned','disqualified') AND NEW.status IS DISTINCT FROM OLD.status THEN NEW.delivery_route := NULL; END IF;
 IF NEW.status IS DISTINCT FROM OLD.status OR NEW.feedback IS DISTINCT FROM OLD.feedback OR NEW.human_rating IS DISTINCT FROM OLD.human_rating THEN NEW.reviewed_by := auth.uid(); NEW.reviewed_at := now(); END IF;
 RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.has_workspace_access(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (
   SELECT 1 FROM auth.users u
   JOIN public.profiles p ON p.id = u.id AND p.access_status = 'active'
   WHERE u.id = _user_id AND u.email_confirmed_at IS NOT NULL
   AND (lower(split_part(u.email,'@',2)) = 'thesalesbridge.com' OR (lower(u.email) IN ('maya.chen@pulsedial.demo','jordan.reyes@pulsedial.demo') AND EXISTS (SELECT 1 FROM public.workspace_access_settings WHERE id AND demo_access_enabled)))
 )
$$;
REVOKE EXECUTE ON FUNCTION public.has_workspace_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_workspace_access(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.activity_shift() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
 IF TG_OP = 'INSERT' THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type) VALUES (NEW.user_id,NEW.user_id,'clock_in');
 ELSIF NEW.clock_out IS NOT NULL AND OLD.clock_out IS NULL THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type) VALUES (NEW.user_id,NEW.user_id,'clock_out'); END IF;
 RETURN NEW; END $$;
CREATE TRIGGER activity_shift AFTER INSERT OR UPDATE OF clock_out ON public.shifts FOR EACH ROW EXECUTE FUNCTION public.activity_shift();

CREATE OR REPLACE FUNCTION public.activity_break() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
 IF TG_OP = 'INSERT' THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,metadata) VALUES (NEW.user_id,NEW.user_id,'break_started',jsonb_build_object('kind',NEW.kind));
 ELSIF NEW.ended_at IS NOT NULL AND OLD.ended_at IS NULL THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,metadata) VALUES (NEW.user_id,NEW.user_id,'break_ended',jsonb_build_object('kind',NEW.kind)); END IF;
 RETURN NEW; END $$;
CREATE TRIGGER activity_break AFTER INSERT OR UPDATE OF ended_at ON public.breaks FOR EACH ROW EXECUTE FUNCTION public.activity_break();

CREATE OR REPLACE FUNCTION public.activity_lead() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
 IF TG_OP = 'INSERT' THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,campaign_id,lead_id) VALUES (COALESCE(NEW.assigned_to,auth.uid()),auth.uid(),'contact_created',NEW.campaign_id,NEW.id);
 ELSE
  IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NEW.assigned_to IS NOT NULL THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,campaign_id,lead_id) VALUES (NEW.assigned_to,auth.uid(),'contact_assigned',NEW.campaign_id,NEW.id); END IF;
  IF NEW.callback_at IS DISTINCT FROM OLD.callback_at OR NEW.callback_state IS DISTINCT FROM OLD.callback_state THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,campaign_id,lead_id,metadata) VALUES (COALESCE(NEW.assigned_to,OLD.assigned_to,auth.uid()),auth.uid(),'callback_' || NEW.callback_state,NEW.campaign_id,NEW.id,jsonb_build_object('callback_at',NEW.callback_at,'reason',NEW.callback_reason)); END IF;
 END IF;
 RETURN NEW; END $$;
CREATE TRIGGER activity_lead AFTER INSERT OR UPDATE OF assigned_to,callback_at,callback_state ON public.leads FOR EACH ROW EXECUTE FUNCTION public.activity_lead();

CREATE OR REPLACE FUNCTION public.activity_call() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
 IF TG_OP = 'INSERT' THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,campaign_id,lead_id,call_id) VALUES (NEW.user_id,NEW.user_id,'call_started',NEW.campaign_id,NEW.lead_id,NEW.id);
 ELSIF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM NEW.status THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,campaign_id,lead_id,call_id,metadata) VALUES (NEW.user_id,NEW.user_id,'call_completed',NEW.campaign_id,NEW.lead_id,NEW.id,jsonb_build_object('disposition',NEW.disposition,'connected',NEW.connected,'dnc_override',NEW.dnc_override)); END IF;
 RETURN NEW; END $$;
CREATE TRIGGER activity_call AFTER INSERT OR UPDATE OF status ON public.calls FOR EACH ROW EXECUTE FUNCTION public.activity_call();

CREATE OR REPLACE FUNCTION public.activity_quality() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status OR NEW.human_rating IS DISTINCT FROM OLD.human_rating THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,lead_id,call_id,metadata) VALUES (NEW.user_id,COALESCE(NEW.reviewed_by,auth.uid()),'quality_' || NEW.status,NEW.lead_id,NEW.call_id,jsonb_build_object('human_rating',NEW.human_rating)); END IF;
 RETURN NEW; END $$;
CREATE TRIGGER activity_quality AFTER UPDATE OF status,human_rating ON public.lead_quality_reviews FOR EACH ROW EXECUTE FUNCTION public.activity_quality();

CREATE OR REPLACE FUNCTION public.activity_review() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ DECLARE owner_id uuid; lead_key uuid; campaign_key uuid; BEGIN
 SELECT c.user_id,c.lead_id,c.campaign_id INTO owner_id,lead_key,campaign_key FROM public.calls c WHERE c.id=NEW.call_id;
 IF NEW.recording_status IS DISTINCT FROM OLD.recording_status THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,campaign_id,lead_id,call_id) VALUES (owner_id,owner_id,'recording_' || NEW.recording_status,campaign_key,lead_key,NEW.call_id); END IF;
 IF NEW.analysis_status IS DISTINCT FROM OLD.analysis_status THEN INSERT INTO public.agent_activity_events(user_id,actor_id,event_type,campaign_id,lead_id,call_id) VALUES (owner_id,owner_id,'analysis_' || NEW.analysis_status,campaign_key,lead_key,NEW.call_id); END IF;
 RETURN NEW; END $$;
CREATE TRIGGER activity_review AFTER UPDATE OF recording_status,analysis_status ON public.call_reviews FOR EACH ROW EXECUTE FUNCTION public.activity_review();