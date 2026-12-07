CREATE TABLE public.call_reviews (
 call_id uuid PRIMARY KEY REFERENCES public.calls(id) ON DELETE CASCADE,
 recording_path text,
 transcript text NOT NULL DEFAULT '',
 segments jsonb NOT NULL DEFAULT '[]',
 audit jsonb,
 analysis_status text NOT NULL DEFAULT 'idle' CHECK (analysis_status IN ('idle','processing','completed','failed')),
 analysis_error text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.call_reviews TO authenticated;
GRANT ALL ON public.call_reviews TO service_role;
ALTER TABLE public.call_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY review_read ON public.call_reviews FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.calls c WHERE c.id=call_id AND (c.user_id=auth.uid() OR public.has_role(auth.uid(),'admin'))));
CREATE POLICY review_insert ON public.call_reviews FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.calls c WHERE c.id=call_id AND c.status='completed' AND (c.user_id=auth.uid() OR public.has_role(auth.uid(),'admin'))));
CREATE POLICY review_update ON public.call_reviews FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.calls c WHERE c.id=call_id AND (c.user_id=auth.uid() OR public.has_role(auth.uid(),'admin')))) WITH CHECK (EXISTS (SELECT 1 FROM public.calls c WHERE c.id=call_id AND (c.user_id=auth.uid() OR public.has_role(auth.uid(),'admin'))));
CREATE FUNCTION public.guard_call_review() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF current_user NOT IN ('postgres','service_role') AND coalesce(auth.role(),'') <> 'service_role' THEN
 IF TG_OP='INSERT' AND (NEW.transcript<>'' OR NEW.audit IS NOT NULL OR NEW.analysis_status<>'idle' OR NEW.segments<>'[]'::jsonb) THEN RAISE EXCEPTION 'AI results are service managed'; END IF;
 IF TG_OP='UPDATE' AND (OLD.analysis_status='processing' OR NEW.transcript IS DISTINCT FROM OLD.transcript OR NEW.audit IS DISTINCT FROM OLD.audit OR NEW.segments IS DISTINCT FROM OLD.segments OR NEW.analysis_status IS DISTINCT FROM OLD.analysis_status) THEN RAISE EXCEPTION 'AI results are service managed'; END IF;
 END IF;
 IF NEW.recording_path IS NOT NULL AND NEW.recording_path NOT LIKE NEW.call_id::text || '/%' THEN RAISE EXCEPTION 'Invalid recording path'; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER guard_call_review BEFORE INSERT OR UPDATE ON public.call_reviews FOR EACH ROW EXECUTE FUNCTION public.guard_call_review();
CREATE POLICY call_recording_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id='call-recordings' AND EXISTS (SELECT 1 FROM public.calls c WHERE c.id::text=split_part(name,'/',1) AND (c.user_id=auth.uid() OR public.has_role(auth.uid(),'admin'))));
CREATE POLICY call_recording_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='call-recordings' AND EXISTS (SELECT 1 FROM public.calls c WHERE c.id::text=split_part(name,'/',1) AND c.status='completed' AND (c.user_id=auth.uid() OR public.has_role(auth.uid(),'admin'))));