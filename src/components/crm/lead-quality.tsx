import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-auth";
import { useBdrs, useCampaigns } from "@/hooks/use-crm-data";
import { contactsCsv, qualityDecisionError } from "@/lib/research";
import { saveDownload } from "@/lib/call-review-export";
import { CallReview } from "@/components/crm/call-review";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import type { Database } from "@/integrations/supabase/types";
import type { Lead, Call } from "@/lib/crm";

type QualityRow = Database["public"]["Tables"]["lead_quality_reviews"]["Row"] & {
  lead: Lead | null;
  call: Pick<Call, "notes" | "disposition"> | null;
};

async function qualityPage(
  after: string | null,
  rows: Array<QualityRow>,
): Promise<Array<QualityRow>> {
  let query = supabase
    .from("lead_quality_reviews")
    .select("*, lead:leads(*), call:calls(notes,disposition)")
    .order("id")
    .limit(500);
  if (after !== null) {
    query = query.gt("id", after);
  }
  const { data, error } = await query;
  if (error !== null) {
    throw error;
  }
  const last = data.at(-1);
  if (last === undefined) {
    return rows.toSorted((a, b) => b.created_at.localeCompare(a.created_at));
  }
  rows.push(...data);
  return qualityPage(last.id, rows);
}

export function LeadQuality(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [call, setCall] = useState<{ id: string; title: string } | null>(null);
  const { me } = useMe();
  const qc = useQueryClient();
  const admin = me?.role === "admin";
  const campaigns = useCampaigns();
  const bdrs = useBdrs();
  const reviews = useQuery({
    queryKey: ["lead-quality"],
    enabled: open,
    queryFn: () => qualityPage(null, []),
  });
  const decide = async (
    id: string,
    previous: string,
    next: string,
    note: string,
  ): Promise<void> => {
    const error = qualityDecisionError(previous, next, note);
    if (error !== null) {
      toast.error(error);
      return;
    }
    setBusy(true);
    const result = await supabase
      .from("lead_quality_reviews")
      .update({ status: next, feedback: note })
      .eq("id", id)
      .select("id")
      .single();
    setBusy(false);
    if (result.error !== null) {
      toast.error("Quality decision could not be saved.");
      return;
    }
    await qc.invalidateQueries({ queryKey: ["lead-quality"] });
    toast.success("Quality decision saved.");
  };
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setOpen(true);
        }}
      >
        Lead quality checks
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Lead quality checks</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Interested / Meeting Booked calls enter this queue after wrap-up. Only approved
            submissions are ready for client delivery. Returned feedback stays attached to the call;
            a new qualifying call creates a new submission.
          </p>
          {admin ? (
            <Button
              variant="outline"
              disabled={reviews.isPending || reviews.isError}
              onClick={() => {
                const ready = (reviews.data ?? []).filter((row) => row.status === "approved");
                if (ready.length === 0) {
                  toast.error("No approved leads are ready for delivery.");
                  return;
                }
                saveDownload(
                  new Blob(
                    [contactsCsv(ready.flatMap((row) => (row.lead === null ? [] : [row.lead])))],
                    { type: "text/csv;charset=utf-8" },
                  ),
                  "approved-client-leads.csv",
                );
              }}
            >
              Export approved leads
            </Button>
          ) : null}
          {reviews.isPending ? (
            <p>Loading quality checks…</p>
          ) : reviews.isError ? (
            <p role="alert">
              Quality checks could not load.{" "}
              <Button
                onClick={() => {
                  void reviews.refetch();
                }}
              >
                Retry
              </Button>
            </p>
          ) : reviews.data.length === 0 ? (
            <p>No converted calls awaiting quality checks yet.</p>
          ) : (
            reviews.data.map((row) => {
              const title = `${row.lead?.first_name ?? ""} ${row.lead?.last_name ?? ""}`.trim();
              const note = feedback[row.id] ?? row.feedback;
              return (
                <article key={row.id} className="space-y-3 rounded-lg border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">
                      {title} · {row.lead?.company}
                    </h3>
                    <span className="rounded bg-secondary px-2 py-1 text-sm capitalize">
                      {row.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {campaigns.data?.find((c) => c.id === row.lead?.campaign_id)?.name ??
                      "Campaign"}{" "}
                    ·{" "}
                    {row.user_id === me?.profile.id
                      ? me.profile.full_name
                      : (bdrs.data?.find((b) => b.id === row.user_id)?.full_name ?? "Agent")}{" "}
                    · {new Date(row.created_at).toLocaleString()}
                  </p>
                  <p className="text-sm">
                    {row.lead?.job_title} · {row.lead?.phone} · {row.lead?.email}
                  </p>
                  {row.lead?.linkedin_url === "" || row.lead?.linkedin_url === undefined ? null : (
                    <p className="break-all text-xs text-muted-foreground">
                      {row.lead.linkedin_url}
                    </p>
                  )}
                  <p className="text-sm">{row.call?.notes}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCall({ id: row.call_id, title });
                    }}
                  >
                    Listen / transcript
                  </Button>
                  {admin ? (
                    <>
                      <Textarea
                        aria-label={`Quality feedback for ${title}`}
                        value={note}
                        maxLength={2000}
                        onChange={(event) => {
                          setFeedback({ ...feedback, [row.id]: event.target.value });
                        }}
                      />
                      <div className="flex flex-wrap gap-2">
                        {row.status === "pending" || row.status === "returned" ? (
                          <>
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => {
                                void decide(row.id, row.status, "approved", note);
                              }}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => {
                                void decide(row.id, row.status, "returned", note);
                              }}
                            >
                              Return with feedback
                            </Button>
                          </>
                        ) : null}
                        {row.status === "approved" ? (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              void decide(row.id, row.status, "delivered", note);
                            }}
                          >
                            Mark delivered
                          </Button>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Quality feedback:{" "}
                      {row.feedback === "" ? "Awaiting admin review" : row.feedback}
                    </p>
                  )}
                </article>
              );
            })
          )}
        </DialogContent>
      </Dialog>
      {call === null ? null : (
        <CallReview
          callId={call.id}
          title={call.title}
          onClose={() => {
            setCall(null);
          }}
        />
      )}
    </>
  );
}
