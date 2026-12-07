import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CallReview } from "@/components/crm/call-review";
import { auditSchema, auditScore } from "@/lib/call-review";
import { saveDownload } from "@/lib/call-review-export";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Empty, PageHeader } from "@/components/crm/page-bits";
import { useMe } from "@/hooks/use-auth";
import { useBdrs } from "@/hooks/use-crm-data";
import { DISPOSITIONS, DISPOSITION_LABEL, formatDuration } from "@/lib/crm";

export const Route = createFileRoute("/_app/calls")({
  head: () => ({
    meta: [
      { title: "Call Intelligence — PulseDial" },
      {
        name: "description",
        content:
          "Review call recordings, AI transcripts, QA ratings and coaching reports in PulseDial.",
      },
      { property: "og:title", content: "Call Intelligence — PulseDial" },
      {
        property: "og:description",
        content: "Private recordings, conversation transcripts and evidence-based call audits.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CallsPage,
});

const ALL = "all";

function CallsPage(): React.JSX.Element {
  const { me } = useMe();
  const isAdmin = me?.role === "admin";
  const bdrs = useBdrs();
  const [dispo, setDispo] = useState(ALL);
  const [agent, setAgent] = useState(ALL);
  const [selected, setSelected] = useState<{ id: string; title: string } | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const reviews = useQuery({
    queryKey: ["call-reviews"],
    queryFn: async () => {
      const { data, error } = await supabase.from("call_reviews").select("*");
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
  const calls = useQuery({
    queryKey: ["calls", "log"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("calls")
        .select("*, lead:leads(first_name,last_name,company,job_title)")
        .order("started_at", { ascending: false })
        .limit(500);
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
  const rows = (calls.data ?? []).filter(
    (c) =>
      (dispo === ALL || c.disposition === dispo) &&
      (agent === ALL || c.user_id === agent) &&
      (from === "" || new Date(c.started_at).getTime() >= new Date(`${from}T00:00:00`).getTime()) &&
      (to === "" || new Date(c.started_at).getTime() <= new Date(`${to}T23:59:59.999`).getTime()),
  );
  const agentName = (id: string): string => bdrs.data?.find((b) => b.id === id)?.full_name ?? "—";

  return (
    <section>
      <PageHeader
        title={isAdmin ? "Call Intelligence" : "My Calls & Reviews"}
        subtitle="Recordings, transcripts and AI quality reviews · latest 500 calls."
        actions={
          isAdmin ? (
            <Button
              variant="outline"
              disabled={rows.length === 0 || reviews.isPending || reviews.isError}
              onClick={() => {
                saveDownload(
                  new Blob(
                    [
                      JSON.stringify(
                        rows.map((call) => ({
                          ...call,
                          review:
                            reviews.data?.find((review) => review.call_id === call.id) ?? null,
                        })),
                        null,
                        2,
                      ),
                    ],
                    { type: "application/json" },
                  ),
                  "pulsedial_filtered_call_reviews.json",
                );
              }}
            >
              <Download className="size-4" />
              Export filtered reviews
            </Button>
          ) : null
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          type="date"
          aria-label="Calls from date"
          value={from}
          onChange={(event) => {
            setFrom(event.target.value);
          }}
          className="w-40"
        />
        <Input
          type="date"
          aria-label="Calls through date"
          value={to}
          onChange={(event) => {
            setTo(event.target.value);
          }}
          className="w-40"
        />
        <Select value={dispo} onValueChange={setDispo}>
          <SelectTrigger className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All dispositions</SelectItem>
            {DISPOSITIONS.map((d) => (
              <SelectItem key={d} value={d}>
                {DISPOSITION_LABEL[d]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isAdmin ? (
          <Select value={agent} onValueChange={setAgent}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All BDRs</SelectItem>
              {(bdrs.data ?? []).map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      {calls.isError ? (
        <p role="alert" className="text-sm text-destructive">
          Couldn't load calls. Refresh to try again.
        </p>
      ) : calls.isPending ? (
        <p className="text-sm text-muted-foreground">Loading calls…</p>
      ) : rows.length === 0 ? (
        <Empty>
          {(calls.data ?? []).length === 0 ? "No calls yet." : "No calls match these filters."}
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Prospect</th>
                {isAdmin ? <th className="px-3 py-2">BDR</th> : null}
                <th className="px-3 py-2">Disposition</th>
                <th className="px-3 py-2">Talk</th>
                <th className="px-3 py-2">QA / Recording</th>
                <th className="px-3 py-2">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((c) => (
                <tr key={c.id} className="align-top">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                    {new Date(c.started_at).toLocaleString()}
                  </td>
                  <td className="px-3 py-2">
                    <p className="font-medium">
                      {c.lead === null
                        ? "Deleted lead"
                        : `${c.lead.first_name} ${c.lead.last_name}`}
                    </p>
                    <p className="text-xs text-muted-foreground">{c.lead?.company ?? ""}</p>
                  </td>
                  {isAdmin ? <td className="px-3 py-2">{agentName(c.user_id)}</td> : null}
                  <td className="px-3 py-2">
                    {c.disposition === null ? (
                      <Badge variant="secondary">
                        {c.status === "active" ? "In progress" : "Awaiting"}
                      </Badge>
                    ) : (
                      <Badge variant="outline">{DISPOSITION_LABEL[c.disposition]}</Badge>
                    )}
                    {c.dnc_override ? (
                      <p className="mt-1 text-xs text-destructive">DNC override</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {c.connected ? formatDuration(c.talk_seconds) : "No answer"}
                  </td>
                  <td className="px-3 py-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={c.status !== "completed"}
                      onClick={() => {
                        setSelected({
                          id: c.id,
                          title:
                            c.lead === null
                              ? "Deleted lead"
                              : `${c.lead.first_name} ${c.lead.last_name}`,
                        });
                      }}
                    >
                      <FileText className="size-3.5" />
                      Review
                    </Button>
                    {(() => {
                      const review = reviews.data?.find((item) => item.call_id === c.id);
                      const parsed = auditSchema.safeParse(review?.audit);
                      return (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {parsed.success
                            ? `${auditScore(parsed.data) ?? "N/A"}/100`
                            : review?.analysis_status === "processing"
                              ? "Processing"
                              : (review?.recording_path ?? null) === null
                                ? "No recording"
                                : "Audio attached"}
                        </p>
                      );
                    })()}
                  </td>
                  <td className="max-w-xs px-3 py-2 text-xs">{c.notes === "" ? "—" : c.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected === null ? null : (
        <CallReview
          key={selected.id}
          callId={selected.id}
          title={selected.title}
          onClose={() => {
            setSelected(null);
          }}
        />
      )}
    </section>
  );
}
