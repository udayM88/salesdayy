CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.has_workspace_access(_user_id) AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=_user_id AND ((r.role=_role AND r.role<>'super_admin') OR (r.role='super_admin' AND _role IN ('admin','super_admin') AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id=_user_id AND lower(u.email)='uday@thesalesbridge.com' AND u.email_confirmed_at IS NOT NULL))))
$$;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['profiles','user_roles','shifts','breaks','campaigns','leads','calls','campaign_resources','call_reviews','voicemail_templates','battlecards','call_coaching','lead_quality_reviews'] LOOP
 EXECUTE format('ALTER POLICY salesbridge_workspace_access ON public.%I USING ((select public.has_workspace_access((select auth.uid())))) WITH CHECK ((select public.has_workspace_access((select auth.uid()))))',t);
 END LOOP; END $$;
ALTER POLICY salesbridge_private_files ON storage.objects USING ((select public.has_workspace_access((select auth.uid())))) WITH CHECK ((select public.has_workspace_access((select auth.uid()))));
ALTER POLICY salesbridge_live_access ON realtime.messages USING ((select public.has_workspace_access((select auth.uid())))) WITH CHECK ((select public.has_workspace_access((select auth.uid()))));
ALTER POLICY workspace_settings_read ON public.workspace_access_settings USING ((select public.has_workspace_access((select auth.uid()))));