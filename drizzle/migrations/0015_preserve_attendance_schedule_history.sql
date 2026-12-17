CREATE OR REPLACE FUNCTION public.guard_shift_schedule() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.effective_from < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'A shift schedule cannot be backdated'; END IF;
 IF TG_OP = 'UPDATE' AND OLD.effective_from < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'Historical shift schedules are read-only'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER guard_shift_schedule BEFORE INSERT OR UPDATE ON public.agent_shift_schedules FOR EACH ROW EXECUTE FUNCTION public.guard_shift_schedule();