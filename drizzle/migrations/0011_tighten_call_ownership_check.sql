CREATE OR REPLACE FUNCTION public.guard_call_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE l public.leads; BEGIN
PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
SELECT * INTO l FROM public.leads WHERE id=NEW.lead_id;
IF l.id IS NULL THEN RAISE EXCEPTION 'Lead not found'; END IF;
IF auth.uid() IS NOT NULL AND (NEW.user_id IS DISTINCT FROM auth.uid() OR NOT public.has_workspace_access(auth.uid()) OR (l.assigned_to IS DISTINCT FROM auth.uid() AND NOT public.has_role(auth.uid(),'admin'))) THEN RAISE EXCEPTION 'Call access denied'; END IF;
IF btrim(NEW.phone)='' THEN RAISE EXCEPTION 'A phone number is required'; END IF;
IF l.is_dnc AND NOT NEW.dnc_override THEN RAISE EXCEPTION 'This lead is on the Do Not Call list'; END IF;
IF EXISTS(SELECT 1 FROM public.calls WHERE user_id=NEW.user_id AND status IN ('active','wrap_up')) THEN RAISE EXCEPTION 'Finish your current call and log its disposition first'; END IF;
IF auth.uid() IS NOT NULL AND public.has_role(auth.uid(),'bdr') AND (NOT EXISTS(SELECT 1 FROM public.shifts WHERE user_id=auth.uid() AND clock_out IS NULL) OR EXISTS(SELECT 1 FROM public.breaks WHERE user_id=auth.uid() AND ended_at IS NULL)) THEN RAISE EXCEPTION 'Clock in and end your break before calling'; END IF;
NEW.campaign_id:=l.campaign_id; RETURN NEW; END $$;