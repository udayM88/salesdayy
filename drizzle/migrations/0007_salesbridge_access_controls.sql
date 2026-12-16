CREATE TABLE public.workspace_access_settings (id boolean PRIMARY KEY DEFAULT true CHECK (id), demo_access_enabled boolean NOT NULL DEFAULT true);
INSERT INTO public.workspace_access_settings (id, demo_access_enabled) VALUES (true,true);
GRANT SELECT ON public.workspace_access_settings TO authenticated;
GRANT ALL ON public.workspace_access_settings TO service_role;
ALTER TABLE public.workspace_access_settings ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.has_workspace_access(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM auth.users u WHERE u.id=_user_id AND u.email_confirmed_at IS NOT NULL AND (lower(split_part(u.email,'@',2))='thesalesbridge.com' OR (lower(u.email) IN ('maya.chen@pulsedial.demo','jordan.reyes@pulsedial.demo') AND EXISTS (SELECT 1 FROM public.workspace_access_settings WHERE id AND demo_access_enabled))))
$$;
REVOKE EXECUTE ON FUNCTION public.has_workspace_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_workspace_access(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.has_workspace_access(_user_id) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND (role=_role OR (_role='admin' AND role='super_admin')))
$$;
CREATE POLICY workspace_settings_read ON public.workspace_access_settings FOR SELECT TO authenticated USING (public.has_workspace_access(auth.uid()));
CREATE OR REPLACE FUNCTION public.set_demo_access(_enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.has_role(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'Super admin access is required'; END IF;
 UPDATE public.workspace_access_settings SET demo_access_enabled=_enabled WHERE id;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_demo_access(boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_demo_access(boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.grant_verified_owner() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF lower(new.email)='uday@thesalesbridge.com' AND new.email_confirmed_at IS NOT NULL THEN
 INSERT INTO public.user_roles (user_id,role) VALUES(new.id,'super_admin') ON CONFLICT (user_id,role) DO NOTHING;
 END IF;
 RETURN new;
END $$;
CREATE TRIGGER salesbridge_verified_owner AFTER INSERT OR UPDATE OF email_confirmed_at,email ON auth.users FOR EACH ROW EXECUTE FUNCTION public.grant_verified_owner();
CREATE OR REPLACE FUNCTION public.guard_super_admin_role() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF TG_OP IN ('UPDATE','DELETE') AND old.role='super_admin' THEN RAISE EXCEPTION 'The designated super admin role is protected'; END IF;
 IF TG_OP <> 'DELETE' AND new.role='super_admin' AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id=new.user_id AND lower(email)='uday@thesalesbridge.com' AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Super admin requires the verified owner mailbox'; END IF;
 IF TG_OP='DELETE' THEN RETURN old; END IF; RETURN new;
END $$;
CREATE TRIGGER protect_super_admin_role BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.guard_super_admin_role();
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['profiles','user_roles','shifts','breaks','campaigns','leads','calls','campaign_resources','call_reviews','voicemail_templates','battlecards','call_coaching','lead_quality_reviews'] LOOP
 EXECUTE format('CREATE POLICY salesbridge_workspace_access ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_workspace_access(auth.uid())) WITH CHECK (public.has_workspace_access(auth.uid()))',t);
 END LOOP; END $$;
CREATE POLICY salesbridge_private_files ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_workspace_access(auth.uid())) WITH CHECK (public.has_workspace_access(auth.uid()));
CREATE POLICY salesbridge_live_access ON realtime.messages AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_workspace_access(auth.uid())) WITH CHECK (public.has_workspace_access(auth.uid()));