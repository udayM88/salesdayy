import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowUpFromLine, FileText, Plus, Radio, RotateCcw } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Empty, PageHeader } from "@/components/crm/page-bits";
import { ResourceViewer } from "@/components/crm/resource-viewer";
import { useCampaignResources } from "@/hooks/use-campaign-resources";
import { useCampaigns } from "@/hooks/use-crm-data";
import { useMe } from "@/hooks/use-auth";
import {
  COLLATERAL_ACCEPT,
  SCRIPT_ACCEPT,
  resourceFileError,
  resourceMimeType,
} from "@/lib/campaign-resources";
import type { CampaignResource, ResourceKind } from "@/lib/campaign-resources";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_app/campaign-library")({
  validateSearch: z.object({ campaign: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Campaign Library — PulseDial" },
      {
        name: "description",
        content: "Read live campaign calling scripts and download marketing collateral.",
      },
      { property: "og:title", content: "Campaign Library — PulseDial" },
      {
        property: "og:description",
        content: "Read live campaign calling scripts and download marketing collateral.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CampaignLibraryPage,
});

type Editor = { kind: ResourceKind; resource: CampaignResource | null };

function CampaignLibraryPage(): React.JSX.Element {
  const { me } = useMe();
  const isAdmin = me?.role === "admin";
  const params = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const campaigns = useCampaigns();
  const campaignList = campaigns.data ?? [];
  const campaign =
    campaignList.find((item) => item.id === params.campaign) ?? campaignList[0] ?? null;
  const resources = useCampaignResources(campaign?.id ?? null);
  const resourceList = resources.data ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    resourceList.find((item) => item.id === selectedId) ??
    resourceList.find((item) => item.kind === "script" && item.active) ??
    resourceList.find((item) => item.active) ??
    resourceList[0] ??
    null;
  const [editor, setEditor] = useState<Editor | null>(null);
  const [kind, setKind] = useState<ResourceKind>("collateral");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeScript = resourceList.find((item) => item.kind === "script" && item.active);
  const scripts = resourceList.filter((item) => item.kind === "script");
  const collateral = resourceList.filter((item) => item.kind === "collateral");

  const openEditor = (nextKind: ResourceKind, resource: CampaignResource | null): void => {
    setEditor({ kind: nextKind, resource });
    setKind(nextKind);
    setTitle(resource?.title ?? "");
    setFile(null);
    setError(null);
    if (fileRef.current !== null) {
      fileRef.current.value = "";
    }
  };

  const refresh = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ["campaign-resources", campaign?.id ?? null] });
  };

  const save = async (): Promise<void> => {
    if (campaign === null || editor === null || me === null) {
      return;
    }
    if (title.trim() === "") {
      setError("Give this resource a clear title.");
      return;
    }
    if (file === null) {
      setError("Choose a file to upload.");
      return;
    }
    const fileError = resourceFileError(file, kind);
    if (fileError !== null) {
      setError(fileError);
      return;
    }
    if (editor.resource === null && kind === "script" && activeScript !== undefined) {
      setError("This campaign already has an active script. Replace or archive it first.");
      return;
    }
    const mime = resourceMimeType(file.name);
    if (mime === null) {
      setError("This file type isn't supported.");
      return;
    }

    setBusy(true);
    setError(null);
    const extension = file.name.split(".").at(-1)?.toLowerCase() ?? "docx";
    const path = `${campaign.id}/${crypto.randomUUID()}.${extension}`;
    const oldPath = editor.resource?.file_path ?? null;
    try {
      const { error: uploadError } = await supabase.storage
        .from("campaign-resources")
        .upload(path, file, { contentType: mime });
      if (uploadError !== null) {
        throw uploadError;
      }
      if (editor.resource === null) {
        const { data: inserted, error: insertError } = await supabase
          .from("campaign_resources")
          .insert({
            campaign_id: campaign.id,
            kind,
            title: title.trim(),
            file_path: path,
            original_name: file.name,
            mime_type: mime,
            file_size: file.size,
            created_by: me.profile.id,
          })
          .select("id")
          .single();
        if (insertError !== null) {
          throw insertError;
        }
        setSelectedId(inserted.id);
      } else {
        const { error: updateError } = await supabase
          .from("campaign_resources")
          .update({
            title: title.trim(),
            file_path: path,
            original_name: file.name,
            mime_type: mime,
            file_size: file.size,
            active: true,
          })
          .eq("id", editor.resource.id);
        if (updateError !== null) {
          throw updateError;
        }
        setSelectedId(editor.resource.id);
      }
      if (oldPath !== null) {
        const { error: cleanupError } = await supabase.storage
          .from("campaign-resources")
          .remove([oldPath]);
        if (cleanupError !== null) {
          toast.warning("The resource was replaced, but its previous file couldn't be removed.");
        }
      }
      await refresh();
      setEditor(null);
      toast.success(editor.resource === null ? "Resource uploaded." : "Resource replaced.");
    } catch {
      await supabase.storage.from("campaign-resources").remove([path]);
      setError("The resource couldn't be saved. Your file and title are still selected.");
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (resource: CampaignResource): Promise<void> => {
    setBusyId(resource.id);
    const { error: updateError } = await supabase
      .from("campaign_resources")
      .update({ active: !resource.active })
      .eq("id", resource.id);
    setBusyId(null);
    if (updateError !== null) {
      toast.error("The resource status couldn't be changed.");
      return;
    }
    await refresh();
    toast.success(resource.active ? "Resource archived." : "Resource restored.");
  };

  return (
    <section>
      <PageHeader
        title="Campaign Library"
        subtitle="Select a campaign to read its calling script and access its sales materials."
        actions={
          isAdmin && campaign !== null ? (
            <Button
              onClick={() => {
                openEditor(activeScript === undefined ? "script" : "collateral", null);
              }}
            >
              <Plus className="size-4" /> Upload resource
            </Button>
          ) : undefined
        }
      />

      <div className="mb-5 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="library-campaign">Campaign</Label>
          <Select
            value={campaign?.id ?? ""}
            disabled={campaignList.length === 0}
            onValueChange={(value) => {
              setSelectedId(null);
              void navigate({ to: ".", search: { campaign: value } });
            }}
          >
            <SelectTrigger id="library-campaign" className="max-w-xl">
              <SelectValue placeholder="Select a campaign" />
            </SelectTrigger>
            <SelectContent>
              {campaignList.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {campaign === null ? null : (
            <p className="text-sm text-muted-foreground">
              {campaign.description === "" ? "No campaign description." : campaign.description}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground sm:justify-end">
          <Radio className="size-4 text-success" />
          Live updates on
        </div>
      </div>

      {campaigns.isPending ? (
        <p className="text-sm text-muted-foreground">Loading campaigns…</p>
      ) : campaign === null ? (
        <Empty>No campaigns yet. An admin needs to create one before adding resources.</Empty>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
          <div className="space-y-4">
            <ResourceGroup
              title="Calling script"
              items={scripts}
              empty="No Word calling script uploaded."
              selectedId={selected?.id ?? null}
              isAdmin={isAdmin}
              busyId={busyId}
              onSelect={setSelectedId}
              onAdd={() => {
                openEditor("script", activeScript ?? null);
              }}
              onToggle={(resource) => void toggleActive(resource)}
            />
            <ResourceGroup
              title="Marketing collateral"
              items={collateral}
              empty="No collateral uploaded for this campaign."
              selectedId={selected?.id ?? null}
              isAdmin={isAdmin}
              busyId={busyId}
              onSelect={setSelectedId}
              onAdd={() => {
                openEditor("collateral", null);
              }}
              onToggle={(resource) => void toggleActive(resource)}
            />
          </div>
          <div className="min-w-0">
            {resources.isPending ? (
              <div className="rounded-lg border bg-card p-8 text-sm text-muted-foreground">
                Loading campaign resources…
              </div>
            ) : resources.isError ? (
              <div className="rounded-lg border bg-card p-6">
                <p role="alert" className="text-sm text-destructive">
                  Campaign resources couldn't be loaded.
                </p>
                <Button
                  className="mt-3"
                  variant="outline"
                  size="sm"
                  onClick={() => void resources.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : selected === null ? (
              <Empty>No resources yet. Uploaded scripts and collateral will appear here.</Empty>
            ) : (
              <ResourceViewer key={selected.id} resource={selected} />
            )}
          </div>
        </div>
      )}

      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setEditor(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editor?.resource === null ? "Upload campaign resource" : "Replace campaign resource"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {editor?.resource === null ? (
              <div className="space-y-1.5">
                <Label htmlFor="resource-kind">Resource type</Label>
                <Select
                  value={kind}
                  onValueChange={(value) => {
                    setKind(value === "script" ? "script" : "collateral");
                    setFile(null);
                    setError(null);
                    if (fileRef.current !== null) {
                      fileRef.current.value = "";
                    }
                  }}
                >
                  <SelectTrigger id="resource-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="script" disabled={activeScript !== undefined}>
                      Calling script · Word (.docx)
                    </SelectItem>
                    <SelectItem value="collateral">Marketing collateral</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="resource-title">Title</Label>
              <Input
                id="resource-title"
                maxLength={160}
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="resource-file">
                {kind === "script" ? "Word calling script" : "Collateral file"} · up to 20 MB
              </Label>
              <Input
                id="resource-file"
                ref={fileRef}
                type="file"
                accept={kind === "script" ? SCRIPT_ACCEPT : COLLATERAL_ACCEPT}
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setError(null);
                }}
              />
              {kind === "script" ? (
                <p className="text-xs text-muted-foreground">
                  The Word document will be readable here immediately after upload.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  PDF, Word, PowerPoint, Excel, PNG, JPG or WebP.
                </p>
              )}
            </div>
            {error === null ? null : (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button disabled={busy} onClick={() => void save()}>
              <ArrowUpFromLine className="size-4" />
              {busy ? "Uploading…" : editor?.resource === null ? "Upload resource" : "Replace file"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ResourceGroup({
  title,
  items,
  empty,
  selectedId,
  isAdmin,
  busyId,
  onSelect,
  onAdd,
  onToggle,
}: {
  title: string;
  items: Array<CampaignResource>;
  empty: string;
  selectedId: string | null;
  isAdmin: boolean;
  busyId: string | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onToggle: (resource: CampaignResource) => void;
}): React.JSX.Element {
  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {isAdmin ? (
          <Button variant="ghost" size="sm" onClick={onAdd}>
            <Plus className="size-4" /> {title === "Calling script" ? "Add / replace" : "Add"}
          </Button>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.id} className="p-2">
              <div className="flex items-start gap-1">
                <button
                  type="button"
                  className={`flex min-w-0 flex-1 items-start gap-2 rounded-md p-2 text-left ${
                    selectedId === item.id ? "bg-accent text-accent-foreground" : "hover:bg-muted"
                  }`}
                  onClick={() => {
                    onSelect(item.id);
                  }}
                >
                  <FileText className="mt-0.5 size-4 shrink-0" />
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium">{item.title}</span>
                    <span className="mt-1 block break-all text-xs text-muted-foreground">
                      {item.original_name}
                    </span>
                  </span>
                </button>
                {isAdmin ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    disabled={busyId === item.id}
                    aria-label={`${item.active ? "Archive" : "Restore"} ${item.title}`}
                    title={item.active ? "Archive resource" : "Restore resource"}
                    onClick={() => {
                      onToggle(item);
                    }}
                  >
                    {item.active ? <Archive className="size-4" /> : <RotateCcw className="size-4" />}
                  </Button>
                ) : null}
              </div>
              {item.active ? null : (
                <Badge variant="secondary" className="ml-9 mt-1">
                  Archived
                </Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
