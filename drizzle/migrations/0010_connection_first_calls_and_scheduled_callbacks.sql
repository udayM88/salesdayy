ALTER TABLE public.call_reviews ADD COLUMN recording_status text NOT NULL DEFAULT 'unavailable' CHECK (recording_status IN ('unavailable','recording','uploading','ready','failed')), ADD COLUMN recording_source text NOT NULL DEFAULT 'simulation' CHECK (recording_source IN ('simulation','sip','legacy')), ADD COLUMN recording_error text;
UPDATE public.call_reviews SET recording_status='ready',recording_source='legacy' WHERE recording_path IS NOT NULL;
ALTER TABLE public.leads ADD COLUMN callback_state text NOT NULL DEFAULT 'none' CHECK (callback_state IN ('none','scheduled','claimed','missed','completed','cancelled')), ADD COLUMN callback_reason text NOT NULL DEFAULT '', ADD COLUMN callback_claimed_at timestamptz;
UPDATE public.leads SET callback_state='scheduled' WHERE callback_at IS NOT NULL;
CREATE INDEX leads_callback_schedule_idx ON public.leads(assigned_to,callback_at) WHERE callback_state IN ('scheduled','claimed','missed');
CREATE OR REPLACE FUNCTION public.guard_call_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE l public.leads; BEGIN
PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
SELECT * INTO l FROM public.leads WHERE id=NEW.lead_id;
IF l.id IS NULL THEN RAISE EXCEPTION 'Lead not found'; END IF;
IF auth.uid() IS NOT NULL AND (NEW.user_id<>auth.uid() OR NOT public.has_workspace_access(auth.uid()) OR (l.assigned_to<>auth.uid() AND NOT public.has_role(auth.uid(),'admin'))) THEN RAISE EXCEPTION 'Call access denied'; END IF;
IF btrim(NEW.phone)='' THEN RAISE EXCEPTION 'A phone number is required'; END IF;
IF l.is_dnc AND NOT NEW.dnc_override THEN RAISE EXCEPTION 'This lead is on the Do Not Call list'; END IF;
IF EXISTS(SELECT 1 FROM public.calls WHERE user_id=NEW.user_id AND status IN ('active','wrap_up')) THEN RAISE EXCEPTION 'Finish your current call and log its disposition first'; END IF;
IF auth.uid() IS NOT NULL AND public.has_role(auth.uid(),'bdr') AND (NOT EXISTS(SELECT 1 FROM public.shifts WHERE user_id=auth.uid() AND clock_out IS NULL) OR EXISTS(SELECT 1 FROM public.breaks WHERE user_id=auth.uid() AND ended_at IS NULL)) THEN RAISE EXCEPTION 'Clock in and end your break before calling'; END IF;
NEW.campaign_id:=l.campaign_id; RETURN NEW; END $$;
CREATE FUNCTION public.guard_call_completion() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE l public.leads; BEGIN
IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.lead_id IS DISTINCT FROM OLD.lead_id OR NEW.campaign_id IS DISTINCT FROM OLD.campaign_id OR NEW.phone IS DISTINCT FROM OLD.phone THEN RAISE EXCEPTION 'Call identity cannot change'; END IF;
IF NEW.status='completed' AND OLD.status<>'completed' THEN
SELECT * INTO l FROM public.leads WHERE id=NEW.lead_id;
IF NEW.ended_at IS NULL OR NEW.disposition IS NULL OR length(btrim(NEW.notes))<3 THEN RAISE EXCEPTION 'Disconnect and add an outcome and notes first'; END IF;
IF btrim(l.first_name)='' OR btrim(l.last_name)='' OR btrim(l.job_title)='' OR btrim(l.company)='' OR l.linkedin_url !~* '^(https?://)?([a-z]{2,3}\.)?linkedin\.com/(in|pub)/[^[:space:]/]+/?$' THEN RAISE EXCEPTION 'Complete all five prospect details before finishing'; END IF;
IF EXISTS(SELECT 1 FROM public.call_reviews WHERE call_id=NEW.id AND recording_source='sip' AND recording_status IN ('recording','uploading','failed')) THEN RAISE EXCEPTION 'Save the automatic recording before finishing'; END IF;
END IF; RETURN NEW; END $$;
CREATE TRIGGER calls_completion_guard BEFORE UPDATE ON public.calls FOR EACH ROW EXECUTE FUNCTION public.guard_call_completion();
ALTER POLICY review_insert ON public.call_reviews WITH CHECK (EXISTS(SELECT 1 FROM public.calls c WHERE c.id=call_id AND (c.user_id=auth.uid() OR public.has_role(auth.uid(),'admin'))));
ALTER POLICY call_recording_insert ON storage.objects WITH CHECK (bucket_id='call-recordings' AND EXISTS(SELECT 1 FROM public.calls c WHERE c.id::text=split_part(storage.objects.name,'/',1) AND c.user_id=auth.uid()));
CREATE FUNCTION public.claim_callback(_lead_id uuid,_expected_at timestamptz) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NOT public.has_workspace_access(auth.uid()) THEN RETURN false; END IF;
UPDATE public.leads SET callback_state='claimed',callback_claimed_at=now(),callback_reason='' WHERE id=_lead_id AND assigned_to=auth.uid() AND callback_state='scheduled' AND callback_at=_expected_at AND NOT is_dnc;
RETURN FOUND; END $$;
REVOKE ALL ON FUNCTION public.claim_callback(uuid,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_callback(uuid,timestamptz) TO authenticated;
CREATE FUNCTION public.shift_call_metrics(_from timestamptz,_to timestamptz) RETURNS TABLE(calls bigint,connected bigint,avg_talk numeric) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT count(*),count(*) FILTER(WHERE connected),coalesce(avg(talk_seconds) FILTER(WHERE connected),0) FROM public.calls WHERE user_id=auth.uid() AND started_at>=_from AND started_at<=_to $$;
REVOKE ALL ON FUNCTION public.shift_call_metrics(timestamptz,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.shift_call_metrics(timestamptz,timestamptz) TO authenticated;
ALTER PUBLICATION supabase_realtime ADD TABLE public.leads;