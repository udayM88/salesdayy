import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileText, LoaderCircle, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { analyzeCall } from "@/lib/call-review.functions";
import { auditSchema, auditScore, segmentSchema, transcriptText } from "@/lib/call-review";
import { reportPdf, saveDownload, transcriptWord } from "@/lib/call-review-export";
import { formatDuration } from "@/lib/crm";

export function CallReview({
  callId,
  title,
  onClose,
}: {
  callId: string;
  title: string;
  onClose: () => void;
}): React.JSX.Element {
  const qc = useQueryClient();
  const analyze = useServerFn(analyzeCall);
  const fileInput = useRef<HTMLInputElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const review = useQuery({
    queryKey: ["call-review", callId],
    refetchInterval: (query) =>
      busy || query.state.data?.analysis_status === "processing" ? 3000 : false,
    queryFn: async () => {
      const { data, error: readError } = await supabase
        .from("call_reviews")
        .select("*")
        .eq("call_id", callId)
        .maybeSingle();
      if (readError !== null) {
        throw readError;
      }
      return data;
    },
  });
  const path = review.data?.recording_path ?? null;
  const playback = useQuery({
    queryKey: ["call-recording", path],
    enabled: path !== null,
    staleTime: 240_000,
    refetchInterval: 240_000,
    queryFn: async () => {
      if (path === null) {
        return null;
      }
      const { data, error: urlError } = await supabase.storage
        .from("call-recordings")
        .createSignedUrl(path, 600);
      if (urlError !== null) {
        throw urlError;
      }
      return data.signedUrl;
    },
  });
  const parsedAudit = auditSchema.safeParse(review.data?.audit);
  const audit = parsedAudit.success ? parsedAudit.data : null;
  const parsedSegments = segmentSchema.array().safeParse(review.data?.segments);
  const segments = parsedSegments.success ? parsedSegments.data : [];
  const text = review.data?.transcript ?? "";
  const processing = busy || review.data?.analysis_status === "processing";
  const filename = `${callId}_call`;

  const upload = async (file: File): Promise<void> => {
    if (
      file.size > 25 * 1024 * 1024 ||
      file.size === 0 ||
      !/\.(mp3|wav|m4a|webm|ogg|mp4|flac)$/iu.test(file.name)
    ) {
      setError("Choose a non-empty MP3, WAV, M4A, WebM, OGG, MP4 or FLAC recording up to 25 MB.");
      return;
    }
    setBusy(true);
    setError(null);
    setProgress("Saving recording…");
    try {
      const recordingPath = `${callId}/${crypto.randomUUID()}.${file.name.split(".").at(-1)?.toLowerCase() ?? "wav"}`;
      const { error: uploadError } = await supabase.storage
        .from("call-recordings")
        .upload(recordingPath, file, {
          contentType: file.type.startsWith("audio/") ? file.type : "audio/mp4",
        });
      if (uploadError !== null) {
        throw uploadError;
      }
      const saveReview =
        review.data === null || review.data === undefined
          ? supabase.from("call_reviews").insert({ call_id: callId, recording_path: recordingPath })
          : supabase
              .from("call_reviews")
              .update({ recording_path: recordingPath })
              .eq("call_id", callId);
      const { error: saveError } = await saveReview.select("call_id").single();
      if (saveError !== null) {
        throw saveError;
      }
      await qc.invalidateQueries({ queryKey: ["call-review", callId] });
      await qc.invalidateQueries({ queryKey: ["call-reviews"] });
      toast.success("Recording saved privately.");
    } catch {
      setError("Couldn't save the recording. Refresh and try again.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const run = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      if (text === "") {
        setProgress("Transcribing conversation…");
        const result = await analyze({ data: { callId, stage: "transcribe" } });
        await qc.invalidateQueries({ queryKey: ["call-review", callId] });
        if (result.error !== null) {
          setError(result.error);
          return;
        }
      }
      setProgress("Auditing conversation…");
      const result = await analyze({ data: { callId, stage: "audit" } });
      if (result.error === null) {
        toast.success("Transcript and AI audit saved.");
      } else {
        setError(result.error);
      }
    } catch {
      setError(
        "Couldn't confirm the analysis result. Refresh before making a new attempt; the current analysis may still finish.",
      );
    } finally {
      setBusy(false);
      setProgress("");
      await qc.invalidateQueries({ queryKey: ["call-review", callId] });
      await qc.invalidateQueries({ queryKey: ["call-reviews"] });
    }
  };
  const downloadAudio = async (): Promise<void> => {
    if (path === null) {
      return;
    }
    const { data, error: downloadError } = await supabase.storage
      .from("call-recordings")
      .download(path);
    if (downloadError !== null || data === null) {
      toast.error("Couldn't download recording.");
      return;
    }
    saveDownload(data, `${filename}.${path.split(".").at(-1) ?? "wav"}`);
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose();
        }
      }}
    >
      <DialogContent className="flex max-h-[90dvh] max-w-4xl flex-col overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Call review · {title}</DialogTitle>
        </DialogHeader>
        {review.isPending ? (
          <p>Loading call review…</p>
        ) : review.isError ? (
          <p role="alert" className="text-destructive">
            Couldn't load this call review.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b pb-4">
              <Badge variant="secondary">
                {audit === null ? "Not rated" : `${auditScore(audit) ?? "N/A"} / 100`}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {processing
                  ? progress || "Analysis in progress…"
                  : audit === null
                    ? "Awaiting review"
                    : "AI reviewed"}
              </span>
              <div className="ml-auto flex flex-wrap gap-2">
                {path === null ? (
                  <Button
                    disabled={busy}
                    onClick={() => {
                      fileInput.current?.click();
                    }}
                  >
                    <Upload className="size-4" />
                    Upload recording
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => {
                      void downloadAudio();
                    }}
                  >
                    <Download className="size-4" />
                    Audio
                  </Button>
                )}
                <Button
                  disabled={path === null || processing || audit !== null}
                  onClick={() => {
                    void run();
                  }}
                >
                  {processing ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  {processing
                    ? "Processing"
                    : review.data?.analysis_status === "failed"
                      ? "New analysis attempt"
                      : "Transcribe & audit"}
                </Button>
              </div>
              <input
                ref={fileInput}
                aria-label="Upload call recording"
                type="file"
                accept=".mp3,.wav,.m4a,.webm,.ogg,.mp4,.flac"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file !== undefined) {
                    void upload(file);
                  }
                  event.target.value = "";
                }}
              />
            </div>
            {error !== null || (review.data?.analysis_error ?? null) !== null ? (
              <p role="alert" className="text-sm text-destructive">
                {error ?? review.data?.analysis_error}
              </p>
            ) : null}
            {path === null ? (
              <div className="py-8 text-center">
                <FileText className="mx-auto mb-3 size-8 text-muted-foreground" />
                <h3 className="font-medium">No conversation recording attached</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Simulated dialer tones are not a conversation recording.
                </p>
              </div>
            ) : playback.isError ? (
              <p role="alert">Couldn't open recording. Reopen this review to retry.</p>
            ) : playback.data !== null && playback.data !== undefined ? (
              <audio
                ref={audio}
                aria-label="Call recording"
                controls
                preload="metadata"
                src={playback.data}
                className="w-full"
              />
            ) : (
              <p className="text-sm">Opening recording…</p>
            )}
            <Tabs defaultValue="audit" className="min-w-0">
              <TabsList>
                <TabsTrigger value="audit">AI scorecard</TabsTrigger>
                <TabsTrigger value="transcript">Transcript</TabsTrigger>
              </TabsList>
              <TabsContent value="audit">
                {audit === null ? (
                  <p className="py-6 text-sm text-muted-foreground">
                    {processing ? "Your review is being prepared." : "No AI audit yet."}
                  </p>
                ) : (
                  <div className="space-y-5 py-3">
                    <p className="text-sm leading-relaxed">{audit.summary}</p>
                    <p className="text-xs text-muted-foreground">
                      Rating covers observable criteria only. N/A criteria are excluded. AI findings
                      require human review.
                    </p>
                    <div className="divide-y border-y">
                      {audit.criteria.map((criterion) => (
                        <div key={criterion.name} className="py-3">
                          <div className="flex justify-between gap-3">
                            <h3 className="font-medium">{criterion.name}</h3>
                            <Badge variant="outline">
                              {criterion.score === null ? "N/A" : `${criterion.score}/20`}
                            </Badge>
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">{criterion.evidence}</p>
                          <p className="mt-2 text-sm">{criterion.coaching}</p>
                        </div>
                      ))}
                    </div>
                    <div className="grid gap-5 sm:grid-cols-2">
                      {[
                        { title: "What went well", items: audit.strengths },
                        { title: "Coaching priorities", items: audit.improvements },
                        { title: "Objections", items: audit.objections },
                        { title: "Next steps", items: audit.next_steps },
                        { title: "Compliance concerns", items: audit.compliance_flags },
                      ].map((group) => (
                        <div key={group.title}>
                          <h3 className="mb-2 text-sm font-semibold">{group.title}</h3>
                          {group.items.length === 0 ? (
                            <p className="text-sm text-muted-foreground">None identified.</p>
                          ) : (
                            <ul className="list-inside list-disc space-y-1 text-sm">
                              {group.items.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </TabsContent>
              <TabsContent value="transcript">
                {text === "" ? (
                  <p className="py-6 text-sm text-muted-foreground">No transcript yet.</p>
                ) : (
                  <>
                    <Input
                      aria-label="Search transcript"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                      }}
                      placeholder="Search conversation"
                      className="my-3 h-9 w-full rounded-md border bg-background px-3 text-sm"
                    />
                    {segments.length === 0 ? (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">
                        {text.toLowerCase().includes(search.toLowerCase())
                          ? text
                          : "No matching text."}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {segments
                          .filter((segment) =>
                            segment.text.toLowerCase().includes(search.toLowerCase()),
                          )
                          .map((segment, index) => (
                            <div
                              key={`${segment.start}-${index}`}
                              className="flex items-start gap-3"
                            >
                              <Button
                                variant="ghost"
                                size="sm"
                                className="shrink-0 tabular-nums"
                                aria-label={`Play at ${formatDuration(segment.start)}`}
                                onClick={() => {
                                  if (audio.current !== null) {
                                    audio.current.currentTime = segment.start;
                                    void audio.current.play().catch(() => {
                                      toast.error("Press play on the recording to begin playback.");
                                    });
                                  }
                                }}
                              >
                                {formatDuration(segment.start)}
                              </Button>
                              <div>
                                <p className="text-xs font-medium text-muted-foreground">
                                  Speaker {segment.speaker}
                                </p>
                                <p className="text-sm leading-relaxed">{segment.text}</p>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </>
                )}
              </TabsContent>
            </Tabs>
            {text === "" ? null : (
              <div className="flex flex-wrap gap-2 border-t pt-3">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    void transcriptWord(title, callId, text, segments)
                      .then((blob) => {
                        saveDownload(blob, `${filename}_transcript.docx`);
                        return null;
                      })
                      .catch(() => {
                        toast.error("Word export failed. Please try again.");
                      })
                      .finally(() => {
                        setBusy(false);
                      });
                  }}
                >
                  <Download className="size-3.5" />
                  Transcript Word
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    saveDownload(
                      new Blob([transcriptText(text, segments)], { type: "text/plain" }),
                      `${filename}_transcript.txt`,
                    );
                  }}
                >
                  <Download className="size-3.5" />
                  Transcript TXT
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    saveDownload(
                      new Blob(
                        [
                          JSON.stringify(
                            {
                              call_id: callId,
                              transcript: text,
                              segments,
                              audit,
                              rating: audit === null ? null : auditScore(audit),
                            },
                            null,
                            2,
                          ),
                        ],
                        { type: "application/json" },
                      ),
                      `${filename}_review.json`,
                    );
                  }}
                >
                  <Download className="size-3.5" />
                  JSON
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    reportPdf(`${title}_${callId.slice(0, 8)}`, text, segments, audit);
                  }}
                >
                  <Download className="size-3.5" />
                  PDF report
                </Button>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
