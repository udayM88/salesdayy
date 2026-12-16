import { useQuery } from "@tanstack/react-query";
import { Download, FileText, LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  WORD_MIME,
  deliverResourceFile,
  formatFileSize,
  wordDocumentHtml,
} from "@/lib/campaign-resources";
import type { CampaignResource } from "@/lib/campaign-resources";

export function ResourceViewer({ resource }: { resource: CampaignResource }): React.JSX.Element {
  const file = useQuery({
    queryKey: ["campaign-resource-file", resource.file_path],
    staleTime: Infinity,
    queryFn: async () => {
      const { data: blob, error } = await supabase.storage
        .from("campaign-resources")
        .download(resource.file_path);
      if (error !== null) {
        throw error;
      }
      const html =
        resource.mime_type === WORD_MIME ? await wordDocumentHtml(await blob.arrayBuffer()) : null;
      return { blob, html };
    },
  });

  return (
    <div className="min-w-0 rounded-lg border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
        <div className="min-w-0">
          <h2 className="break-words font-semibold">{resource.title}</h2>
          <p className="mt-1 break-all text-xs text-muted-foreground">
            {resource.original_name} · {formatFileSize(resource.file_size)} · Updated{" "}
            {new Date(resource.updated_at).toLocaleString()}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={file.data === undefined}
          onClick={() => {
            if (file.data !== undefined) {
              void deliverResourceFile(file.data.blob, resource.original_name);
            }
          }}
        >
          <Download className="size-4" /> Download
        </Button>
      </div>
      {file.isPending ? (
        <div className="flex min-h-64 items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" /> Preparing document…
        </div>
      ) : file.isError ? (
        <div className="p-6">
          <p role="alert" className="text-sm text-destructive">
            This document couldn't be opened. Try selecting it again, or ask an admin to replace it.
          </p>
          <Button
            className="mt-3"
            variant="outline"
            size="sm"
            onClick={() => void file.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : file.data.html === null ? (
        <div className="flex min-h-56 flex-col items-center justify-center p-8 text-center">
          <FileText className="mb-3 size-8 text-muted-foreground" />
          <p className="text-sm font-medium">This collateral is ready to download.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Word documents open here; other file types open in their usual app after download.
          </p>
        </div>
      ) : (
        <article
          className="word-document max-h-[70dvh] overflow-y-auto p-5 sm:p-8"
          aria-label={`Contents of ${resource.title}`}
          dangerouslySetInnerHTML={{ __html: file.data.html }}
        />
      )}
    </div>
  );
}
