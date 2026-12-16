CREATE TABLE public.campaign_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('script', 'collateral')),
  title text NOT NULL,
  file_path text NOT NULL UNIQUE,
  original_name text NOT NULL,
  mime_type text NOT NULL,
  file_size integer NOT NULL CHECK (file_size > 0 AND file_size <= 20971520),
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX campaign_resources_one_active_script
  ON public.campaign_resources (campaign_id)
  WHERE kind = 'script' AND active;
CREATE INDEX campaign_resources_campaign_list
  ON public.campaign_resources (campaign_id, kind, active, created_at DESC);
CREATE INDEX campaign_resources_created_by_idx
  ON public.campaign_resources (created_by);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaign_resources TO authenticated;
GRANT ALL ON public.campaign_resources TO service_role;
ALTER TABLE public.campaign_resources ENABLE ROW LEVEL SECURITY;

CREATE POLICY campaign_resources_read ON public.campaign_resources
  FOR SELECT TO authenticated
  USING (active OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY campaign_resources_insert ON public.campaign_resources
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    AND created_by = (SELECT auth.uid())
  );
CREATE POLICY campaign_resources_update ON public.campaign_resources
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY campaign_resources_delete ON public.campaign_resources
  FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.guard_campaign_resource()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  IF btrim(NEW.title) = '' OR btrim(NEW.original_name) = '' THEN
    RAISE EXCEPTION 'Resource title and filename are required';
  END IF;
  IF split_part(NEW.file_path, '/', 1) <> NEW.campaign_id::text THEN
    RAISE EXCEPTION 'Resource path does not match its campaign';
  END IF;
  IF NEW.kind = 'script' AND NEW.mime_type <> 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' THEN
    RAISE EXCEPTION 'Calling scripts must be Word documents';
  END IF;
  IF TG_OP = 'UPDATE' AND (
    NEW.campaign_id IS DISTINCT FROM OLD.campaign_id
    OR NEW.kind IS DISTINCT FROM OLD.kind
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Campaign resource ownership cannot change';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER campaign_resources_guard
BEFORE INSERT OR UPDATE ON public.campaign_resources
FOR EACH ROW EXECUTE FUNCTION public.guard_campaign_resource();

CREATE OR REPLACE FUNCTION public.broadcast_campaign_resource()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  changed_campaign uuid;
BEGIN
  changed_campaign := CASE WHEN TG_OP = 'DELETE' THEN OLD.campaign_id ELSE NEW.campaign_id END;
  PERFORM realtime.send(
    '{}'::jsonb,
    'campaign_resources_changed',
    'campaign-resources:' || changed_campaign::text,
    true
  );
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.broadcast_campaign_resource() FROM PUBLIC, anon;

CREATE TRIGGER campaign_resources_broadcast
AFTER INSERT OR UPDATE OR DELETE ON public.campaign_resources
FOR EACH ROW EXECUTE FUNCTION public.broadcast_campaign_resource();

CREATE POLICY campaign_resource_broadcasts ON realtime.messages
FOR SELECT TO authenticated
USING (
  realtime.topic() LIKE 'campaign-resources:%'
  AND EXISTS (
    SELECT 1 FROM public.campaigns c
    WHERE c.id::text = split_part(realtime.topic(), ':', 2)
  )
);

CREATE POLICY campaign_resource_files_read ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'campaign-resources'
  AND EXISTS (
    SELECT 1 FROM public.campaign_resources r
    WHERE r.file_path = name
  )
);
CREATE POLICY campaign_resource_files_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'campaign-resources'
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  AND EXISTS (
    SELECT 1 FROM public.campaigns c
    WHERE c.id::text = split_part(name, '/', 1)
  )
);
CREATE POLICY campaign_resource_files_delete ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'campaign-resources'
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'))
);