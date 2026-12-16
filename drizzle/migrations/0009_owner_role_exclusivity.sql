CREATE OR REPLACE FUNCTION public.grant_verified_owner() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF lower(new.email)='uday@thesalesbridge.com' AND new.email_confirmed_at IS NOT NULL THEN
 INSERT INTO public.user_roles (user_id,role) VALUES(new.id,'super_admin') ON CONFLICT (user_id,role) DO NOTHING;
 DELETE FROM public.user_roles WHERE user_id=new.id AND role IN ('admin','bdr');
 END IF;
 RETURN new;
END $$;