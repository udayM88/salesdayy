DROP POLICY campaign_resource_files_insert ON storage.objects;
CREATE POLICY campaign_resource_files_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'campaign-resources'
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  AND EXISTS (
    SELECT 1 FROM public.campaigns c
    WHERE c.id::text = split_part(storage.objects.name, '/', 1)
  )
);