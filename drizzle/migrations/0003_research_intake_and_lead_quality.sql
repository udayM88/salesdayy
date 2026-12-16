CREATE POLICY "bdr researched lead insert" ON public.leads FOR INSERT TO authenticated WITH CHECK (assigned_to = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'bdr')) AND status = 'new' AND NOT is_dnc AND EXISTS (SELECT 1 FROM public.campaigns c WHERE c.id = campaign_id AND c.status = 'active'));
CREATE TABLE public.lead_quality_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 lead_id uuid NOT NULL REFERENCES public.leads(id),
 call_id uuid NOT NULL UNIQUE REFERENCES public.calls(id),
 user_id uuid NOT NULL REFERENCES public.profiles(id),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','returned','delivered')),
 feedback text NOT NULL DEFAULT '',
 reviewed_by uuid REFERENCES public.profiles(id),
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lead_quality_lead_idx ON public.lead_quality_reviews(lead_id);
CREATE INDEX lead_quality_user_idx ON public.lead_quality_reviews(user_id, created_at desc);
CREATE INDEX lead_quality_reviewer_idx ON public.lead_quality_reviews(reviewed_by);
GRANT SELECT, UPDATE ON public.lead_quality_reviews TO authenticated;
GRANT ALL ON public.lead_quality_reviews TO service_role;
ALTER TABLE public.lead_quality_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY quality_read ON public.lead_quality_reviews FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY quality_admin_update ON public.lead_quality_reviews FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE FUNCTION public.capture_converted_call() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.status = 'completed' AND NEW.disposition = 'meeting_booked' AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.disposition IS DISTINCT FROM NEW.disposition) THEN
 INSERT INTO public.lead_quality_reviews(lead_id, call_id, user_id) VALUES (NEW.lead_id, NEW.id, NEW.user_id) ON CONFLICT (call_id) DO NOTHING;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER capture_converted_call AFTER UPDATE ON public.calls FOR EACH ROW EXECUTE FUNCTION public.capture_converted_call();
CREATE FUNCTION public.guard_quality_review() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.lead_id IS DISTINCT FROM OLD.lead_id OR NEW.call_id IS DISTINCT FROM OLD.call_id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN RAISE EXCEPTION 'Review source cannot change'; END IF;
 IF NEW.status = 'delivered' AND OLD.status <> 'approved' THEN RAISE EXCEPTION 'Approve the lead before marking it delivered'; END IF;
 IF NEW.status = 'returned' AND btrim(NEW.feedback) = '' THEN RAISE EXCEPTION 'Add quality feedback before returning a lead'; END IF;
 IF NEW.status IS DISTINCT FROM OLD.status OR NEW.feedback IS DISTINCT FROM OLD.feedback THEN NEW.reviewed_by := auth.uid(); NEW.reviewed_at := now(); END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER guard_quality_review BEFORE UPDATE ON public.lead_quality_reviews FOR EACH ROW EXECUTE FUNCTION public.guard_quality_review();
INSERT INTO public.lead_quality_reviews(lead_id, call_id, user_id) SELECT lead_id, id, user_id FROM public.calls WHERE status = 'completed' AND disposition = 'meeting_booked';