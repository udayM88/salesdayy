import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-auth";
import { useBattlecards, useVoicemails } from "@/hooks/use-calling-tools";
import type { Battlecard, VoicemailTemplate } from "@/hooks/use-calling-tools";
import { battlecardSchema } from "@/lib/calling-tools";
import { saveDownload } from "@/lib/call-review-export";
import { VoicemailPlayer } from "@/components/crm/voicemail-player";
import { PageHeader } from "@/components/crm/page-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_app/playbooks")({
  head: () => ({
    meta: [
      { title: "Calling Playbooks — PulseDial" },
      {
        name: "description",
        content: "Manage voicemail recordings and team objection battlecards in PulseDial.",
      },
      { property: "og:title", content: "Calling Playbooks — PulseDial" },
      {
        property: "og:description",
        content: "Shared objection responses and private voicemail audio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PlaybooksPage,
});
const EMPTY_CARD = { title: "", objection: "", response: "", question: "", active: true };

function PlaybooksPage(): React.JSX.Element {
  const { me } = useMe();
  const isAdmin = me?.role === "admin";
  const userId = me?.profile.id ?? "";
  const voicemails = useVoicemails();
  const cards = useBattlecards();
  const qc = useQueryClient();
  const [tab, setTab] = useState("voicemails");
  const [vmOpen, setVmOpen] = useState(false);
  const [vmEdit, setVmEdit] = useState<VoicemailTemplate | null>(null);
  const [vmTitle, setVmTitle] = useState("");
  const [script, setScript] = useState("");
  const [shared, setShared] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [cardOpen, setCardOpen] = useState(false);
  const [cardEdit, setCardEdit] = useState<Battlecard | null>(null);
  const [draft, setDraft] = useState(EMPTY_CARD);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{
    id: string;
    title: string;
    kind: "voicemail" | "card";
    path: string | null;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const openVm = (item: VoicemailTemplate | null): void => {
    setVmEdit(item);
    setVmTitle(item?.title ?? "");
    setScript(item?.script ?? "");
    setShared(item?.shared ?? false);
    setFile(null);
    setError(null);
    setVmOpen(true);
  };
  const openCard = (item: Battlecard | null): void => {
    setCardEdit(item);
    setDraft(
      item === null
        ? EMPTY_CARD
        : {
            title: item.title,
            objection: item.objection,
            response: item.response,
            question: item.question,
            active: item.active,
          },
    );
    setError(null);
    setCardOpen(true);
  };
  const refresh = async (): Promise<void> => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["voicemail-templates"] }),
      qc.invalidateQueries({ queryKey: ["battlecards"] }),
    ]);
  };
  const saveVm = async (): Promise<void> => {
    if (vmTitle.trim() === "" || (vmEdit === null && file === null)) {
      setError("Add a title and an audio recording.");
      return;
    }
    if (
      file !== null &&
      (file.size === 0 ||
        file.size > 10 * 1024 * 1024 ||
        !/\.(mp3|wav|m4a|webm|ogg|mp4|flac)$/iu.test(file.name))
    ) {
      setError("Choose a non-empty audio file up to 10 MB.");
      return;
    }
    setBusy(true);
    setError(null);
    let uploadedPath: string | null = null;
    try {
      if (vmEdit === null && file !== null) {
        uploadedPath = `${userId}/${crypto.randomUUID()}.${file.name.split(".").at(-1)?.toLowerCase() ?? "wav"}`;
        const { error: uploadError } = await supabase.storage
          .from("voicemail-library")
          .upload(uploadedPath, file, {
            contentType: file.type.startsWith("audio/") ? file.type : "audio/mp4",
          });
        if (uploadError !== null) {
          throw uploadError;
        }
        const { error: saveError } = await supabase.from("voicemail_templates").insert({
          user_id: userId,
          title: vmTitle.trim(),
          script: script.trim(),
          shared,
          recording_path: uploadedPath,
        });
        if (saveError !== null) {
          throw saveError;
        }
      } else if (vmEdit !== null) {
        const { error: saveError } = await supabase
          .from("voicemail_templates")
          .update({ title: vmTitle.trim(), script: script.trim(), shared })
          .eq("id", vmEdit.id);
        if (saveError !== null) {
          throw saveError;
        }
      }
      await refresh();
      setVmOpen(false);
      toast.success("Voicemail saved.");
    } catch {
      if (uploadedPath !== null) {
        await supabase.storage.from("voicemail-library").remove([uploadedPath]);
      }
      setError("Couldn't save voicemail. Your details are preserved.");
    } finally {
      setBusy(false);
    }
  };
  const saveCard = async (): Promise<void> => {
    const parsed = battlecardSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the battlecard fields.");
      return;
    }
    setBusy(true);
    setError(null);
    const result =
      cardEdit === null
        ? await supabase.from("battlecards").insert(parsed.data)
        : await supabase.from("battlecards").update(parsed.data).eq("id", cardEdit.id);
    setBusy(false);
    if (result.error !== null) {
      setError("Couldn't save this battlecard.");
      return;
    }
    await refresh();
    setCardOpen(false);
    toast.success("Battlecard saved.");
  };
  const remove = async (): Promise<void> => {
    if (removing === null) {
      return;
    }
    setBusy(true);
    setError(null);
    const result =
      removing.kind === "card"
        ? await supabase.from("battlecards").delete().eq("id", removing.id)
        : await supabase.from("voicemail_templates").delete().eq("id", removing.id);
    if (result.error !== null) {
      setBusy(false);
      setError("Couldn't delete this item.");
      return;
    }
    if (removing.path !== null) {
      const { error: cleanupError } = await supabase.storage
        .from("voicemail-library")
        .remove([removing.path]);
      if (cleanupError !== null) {
        toast.warning("Voicemail removed, but its audio file could not be cleaned up.");
      }
    }
    setBusy(false);
    setRemoving(null);
    await refresh();
    toast.success("Item deleted.");
  };

  return (
    <section>
      <PageHeader
        title="Calling Playbooks"
        subtitle="Team-approved responses and voicemail recordings."
        actions={
          tab === "voicemails" ? (
            <Button
              onClick={() => {
                openVm(null);
              }}
            >
              <Upload className="size-4" />
              Add voicemail
            </Button>
          ) : isAdmin ? (
            <Button
              onClick={() => {
                openCard(null);
              }}
            >
              <Plus className="size-4" />
              Add battlecard
            </Button>
          ) : undefined
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="voicemails">Voicemail library</TabsTrigger>
          <TabsTrigger value="cards">Objection battlecards</TabsTrigger>
        </TabsList>
        <TabsContent value="voicemails">
          <p className="mb-4 mt-2 text-xs text-muted-foreground">
            Private playback · live voicemail delivery is not connected
          </p>
          {voicemails.isPending ? (
            <p>Loading voicemail library…</p>
          ) : voicemails.isError ? (
            <p role="alert" className="text-destructive">
              Couldn't load voicemail recordings.
            </p>
          ) : (voicemails.data ?? []).length === 0 ? (
            <div className="border-y py-10 text-center">
              <h2 className="font-medium">No voicemail recordings yet</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Your recordings and team-shared messages appear here.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {(voicemails.data ?? []).map((item) => (
                <article key={item.id} className="min-w-0 rounded-lg border bg-card p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words font-semibold">{item.title}</h2>
                      <Badge variant="secondary" className="mt-1">
                        {item.shared
                          ? "Team shared"
                          : item.user_id === userId
                            ? "My recording"
                            : "Private agent recording"}
                      </Badge>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Download voicemail"
                        aria-label={`Download ${item.title}`}
                        onClick={() => {
                          void download(item);
                        }}
                      >
                        <Download className="size-4" />
                      </Button>
                      {isAdmin || item.user_id === userId ? (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Edit voicemail"
                            aria-label={`Edit ${item.title}`}
                            onClick={() => {
                              openVm(item);
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Delete voicemail"
                            aria-label={`Delete ${item.title}`}
                            onClick={() => {
                              setError(null);
                              setRemoving({
                                id: item.id,
                                title: item.title,
                                kind: "voicemail",
                                path: item.recording_path,
                              });
                            }}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <VoicemailPlayer path={item.recording_path} />
                  {item.script === "" ? null : (
                    <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                      {item.script}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="cards">
          {cards.isPending ? (
            <p>Loading battlecards…</p>
          ) : cards.isError ? (
            <p role="alert" className="text-destructive">
              Couldn't load battlecards.
            </p>
          ) : (cards.data ?? []).length === 0 ? (
            <p className="py-8 text-muted-foreground">No battlecards published.</p>
          ) : (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {(cards.data ?? []).map((item) => (
                <article key={item.id} className="min-w-0 rounded-lg border bg-card p-4">
                  <div className="flex justify-between gap-3">
                    <h2 className="font-semibold">{item.title}</h2>
                    {isAdmin ? (
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Edit battlecard"
                          aria-label={`Edit ${item.title}`}
                          onClick={() => {
                            openCard(item);
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Delete battlecard"
                          aria-label={`Delete ${item.title}`}
                          onClick={() => {
                            setError(null);
                            setRemoving({
                              id: item.id,
                              title: item.title,
                              kind: "card",
                              path: null,
                            });
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  {item.active ? null : <Badge variant="secondary">Unpublished</Badge>}
                  <p className="my-3 text-sm italic text-muted-foreground">“{item.objection}”</p>
                  <p className="whitespace-pre-wrap text-sm">{item.response}</p>
                  {item.question === "" ? null : (
                    <p className="mt-3 text-sm font-medium">{item.question}</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
      <Dialog
        open={vmOpen}
        onOpenChange={(open) => {
          if (!busy) {
            setVmOpen(open);
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {vmEdit === null ? "Add voicemail recording" : "Edit voicemail"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="vm-title">Title</Label>
            <Input
              id="vm-title"
              maxLength={120}
              value={vmTitle}
              onChange={(event) => {
                setVmTitle(event.target.value);
              }}
            />
            <Label htmlFor="vm-script">Message script (optional)</Label>
            <Textarea
              id="vm-script"
              maxLength={3000}
              value={script}
              onChange={(event) => {
                setScript(event.target.value);
              }}
            />
            {vmEdit === null ? (
              <>
                <Label htmlFor="vm-file">Audio recording · up to 10 MB</Label>
                <Input
                  id="vm-file"
                  ref={fileRef}
                  type="file"
                  accept=".mp3,.wav,.m4a,.webm,.ogg,.mp4,.flac"
                  onChange={(event) => {
                    setFile(event.target.files?.[0] ?? null);
                  }}
                />
              </>
            ) : null}
            {isAdmin ? (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="vm-shared"
                  checked={shared}
                  onCheckedChange={(value) => {
                    setShared(value === true);
                  }}
                />
                <Label htmlFor="vm-shared">Share with the team</Label>
              </div>
            ) : null}
            {error === null ? null : (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              disabled={busy}
              onClick={() => {
                void saveVm();
              }}
            >
              {busy ? "Saving…" : "Save voicemail"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={cardOpen}
        onOpenChange={(open) => {
          if (!busy) {
            setCardOpen(open);
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{cardEdit === null ? "Add battlecard" : "Edit battlecard"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {[
              { key: "title", label: "Title" },
              { key: "objection", label: "Prospect objection" },
              { key: "response", label: "Approved response" },
              { key: "question", label: "Follow-up question (optional)" },
            ].map((field) => (
              <div key={field.key}>
                <Label htmlFor={`card-${field.key}`}>{field.label}</Label>
                <Textarea
                  id={`card-${field.key}`}
                  value={
                    field.key === "title"
                      ? draft.title
                      : field.key === "objection"
                        ? draft.objection
                        : field.key === "response"
                          ? draft.response
                          : draft.question
                  }
                  onChange={(event) => {
                    setDraft((value) => ({ ...value, [field.key]: event.target.value }));
                  }}
                  rows={field.key === "response" ? 3 : 2}
                />
              </div>
            ))}
            <div className="flex items-center gap-2">
              <Checkbox
                id="card-active"
                checked={draft.active}
                onCheckedChange={(value) => {
                  setDraft((current) => ({ ...current, active: value === true }));
                }}
              />
              <Label htmlFor="card-active">Published to agents</Label>
            </div>
            {error === null ? null : (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              disabled={busy}
              onClick={() => {
                void saveCard();
              }}
            >
              {busy ? "Saving…" : "Save battlecard"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setRemoving(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {removing?.title}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This removes the item from the calling library.
          </p>
          {error === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setRemoving(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                void remove();
              }}
            >
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

async function download(item: VoicemailTemplate): Promise<void> {
  const { data, error: downloadError } = await supabase.storage
    .from("voicemail-library")
    .download(item.recording_path);
  if (downloadError !== null || data === null) {
    toast.error("Couldn't download audio.");
    return;
  }
  saveDownload(
    data,
    `${item.title.replaceAll(/[^\w-]/gu, "_")}.${item.recording_path.split(".").at(-1) ?? "wav"}`,
  );
}
