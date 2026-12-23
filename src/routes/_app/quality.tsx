import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CallReview } from "@/components/crm/call-review";
import { auditSchema, auditScore } from "@/lib/call-review";
import { saveDownload } from "@/lib/call-review-export";
import { callHistory, savedCallReviews } from "@/lib/call-history";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Empty, PageHeader } from "@/components/crm/page-bits";
import { useMe } from "@/hooks/use-auth";
import { useBdrs, useCampaigns } from "@/hooks/use-crm-data";
import { DISPOSITIONS, DISPOSITION_LABEL, formatDuration } from '@/lib/crm';
import type { Disposition } from '@/lib/crm';
import { allQualityReviews, qualityViewMatches } from "@/lib/quality-data";
import { dateRange, indiaDateTime } from "@/lib/operations";

export const Route = createFileRoute("/_app/quality")({
  validateSearch: z.object({
    view: z.string().default("all"),
    campaign: z.string().default("all"),
    agent: z.string().default("all"),
    dispo: z.string().default("all"),
    from: z.string().default(""),
    to: z.string().default(""),
    recording: z.string().default("all"),
    analysis: z.string().default("all"),
  }),
  head: () => ({
    meta: [
      { title: "Quality — PulseDial" },
      {
        name: "description",
        content: "Calls, recordings, transcripts, AI scores and human lead-quality decisions.",
      },
      { property: "og:title", content: "Quality — PulseDial" },
      {
        property: "og:description",
        content: "Validate leads and coach BDRs with recordings, AI and human reviews.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QualityPage,
});

const VIEWS = [
  { id: "all", label: "All calls" },
  { id: "review", label: "Needs review" },
  { id: "approved", label: "Approved" },
  { id: "qualified", label: "Qualified for campaign" },
  { id: "disqualified", label: "Disqualified" },
  { id: "delivered", label: "Delivered" },
];

function dispositionLabel(value: Disposition | null): string {
  return value === null ? "Awaiting" : DISPOSITION_LABEL[value];
}

function QualityPage(): React.JSX.Element {
  const params = Route.useSearch();
  const navigate = Route.useNavigate();
  const { me } = useMe();
  const isAdmin = me?.role === "admin";
  const bdrs = useBdrs();
  const campaigns = useCampaigns();
  const [selected, setSelected] = useState<{ id: string; title: string } | null>(null);
  const reviews = useQuery({ queryKey: ["call-reviews"], queryFn: () => savedCallReviews() });
  const quality = useQuery({ queryKey: ["quality-reviews"], queryFn: () => allQualityReviews() });
  const calls = useQuery({ queryKey: ["calls", "log"], queryFn: () => callHistory() });
  const update = (key: keyof typeof params, value: string): void => {
    void navigate({ to: ".", search: (previous) => ({ ...previous, [key]: value }) });
  };
  const range = dateRange("custom", params.from, params.to);
  const base = (calls.data ?? []).filter((call) => {
    const qualityRow = quality.data?.find((item) => item.call_id === call.id);
    const campaignId = call.campaign_id ?? qualityRow?.lead?.campaign_id ?? null;
    return (
      (params.campaign === "all" || campaignId === params.campaign) &&
      (params.agent === "all" || call.user_id === params.agent) &&
      (params.from === "" || call.started_at >= range.fromISO) &&
      (params.to === "" || call.started_at < range.toISO)
    );
  });
  const rows = base.filter((call) => {
    const qualityRow = quality.data?.find((item) => item.call_id === call.id);
    const review = reviews.data?.find((item) => item.call_id === call.id);
    return (
      (params.view === "all" ||
        (qualityRow !== undefined && qualityViewMatches(params.view, qualityRow.status))) &&
      (params.dispo === "all" || call.disposition === params.dispo) &&
      (params.recording === "all" ||
        (params.recording === "missing"
          ? (review?.recording_path ?? null) === null
          : review?.recording_status === params.recording)) &&
      (params.analysis === "all" || review?.analysis_status === params.analysis)
    );
  });
  const agentName = (id: string): string => {
    const bdr = bdrs.data?.find((item) => item.id === id);
    return bdr === undefined
      ? "—"
      : bdr.access_status === "deleted"
        ? `Former user · ${bdr.full_name}`
        : bdr.full_name;
  };
  const countFor = (view: string): number =>
    view === "all"
      ? base.length
      : base.filter((call) => {
          const row = quality.data?.find((item) => item.call_id === call.id);
          return row !== undefined && qualityViewMatches(view, row.status);
        }).length;

  return (
    <section>
      <PageHeader
        title={isAdmin ? "Quality" : "My Quality"}
        subtitle="Calls, recordings, transcripts, AI scoring and human lead validation in one workspace."
        actions={
          isAdmin ? (
            <Button
              variant="outline"
              disabled={rows.length === 0 || reviews.isPending || quality.isPending}
              onClick={() => {
                saveDownload(
                  new Blob(
                    [
                      JSON.stringify(
                        rows.map((call) => ({
                          ...call,
                          review:
                            reviews.data?.find((review) => review.call_id === call.id) ?? null,
                          quality: quality.data?.find((item) => item.call_id === call.id) ?? null,
                        })),
                        null,
                        2,
                      ),
                    ],
                    { type: "application/json" },
                  ),
                  "pulsedial_filtered_quality.json",
                );
              }}
            >
              <Download className="size-4" />
              Export filtered reviews
            </Button>
          ) : null
        }
      />
      <div className="grid gap-5 lg:grid-cols-[190px_minmax(0,1fr)]">
        <ToggleGroup
          type="single"
          value={params.view}
          onValueChange={(value) => {
            if (value !== "") {
              update("view", value);
            }
          }}
          aria-label="Quality view"
          className="flex justify-start gap-1 overflow-x-auto lg:flex-col lg:items-stretch lg:overflow-visible"
        >
          {VIEWS.map((view) => (
            <ToggleGroupItem
              key={view.id}
              value={view.id}
              className="flex h-10 min-w-max justify-between gap-3 rounded-lg px-3 text-sm data-[state=on]:bg-primary data-[state=on]:text-primary-foreground lg:w-full"
            >
              <span>{view.label}</span>
              <span className="text-xs tabular-nums">{countFor(view.id)}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap gap-2">
            <Input
              type="date"
              aria-label="Quality from date"
              value={params.from}
              onChange={(event) =>{  update("from", event.target.value); }}
              className="w-40"
            />
            <Input
              type="date"
              aria-label="Quality through date"
              value={params.to}
              onChange={(event) =>{  update("to", event.target.value); }}
              className="w-40"
            />
            <Select value={params.campaign} onValueChange={(value) =>{  update("campaign", value); }}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All campaigns</SelectItem>
                {(campaigns.data ?? []).map((campaign) => (
                  <SelectItem key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isAdmin ? (
              <Select value={params.agent} onValueChange={(value) =>{  update("agent", value); }}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All BDRs</SelectItem>
                  {(bdrs.data ?? []).map((bdr) => (
                    <SelectItem key={bdr.id} value={bdr.id}>
                      {bdr.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <Select value={params.dispo} onValueChange={(value) =>{  update("dispo", value); }}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All dispositions</SelectItem>
                {DISPOSITIONS.map((dispo) => (
                  <SelectItem key={dispo} value={dispo}>
                    {DISPOSITION_LABEL[dispo]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={params.recording} onValueChange={(value) =>{  update("recording", value); }}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All recordings</SelectItem>
                <SelectItem value="ready">Recording ready</SelectItem>
                <SelectItem value="missing">No recording</SelectItem>
                <SelectItem value="failed">Upload failed</SelectItem>
              </SelectContent>
            </Select>
            <Select value={params.analysis} onValueChange={(value) =>{  update("analysis", value); }}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All AI states</SelectItem>
                <SelectItem value="processing">AI processing</SelectItem>
                <SelectItem value="completed">AI completed</SelectItem>
                <SelectItem value="failed">AI failed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {calls.isError || reviews.isError || quality.isError ? (
            <div>
              <p role="alert" className="text-sm text-destructive">
                The Quality workspace could not load.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  void calls.refetch();
                  void reviews.refetch();
                  void quality.refetch();
                }}
              >
                Retry Quality
              </Button>
            </div>
          ) : calls.isPending || reviews.isPending || quality.isPending ? (
            <p className="text-sm text-muted-foreground">Loading calls and quality reviews…</p>
          ) : rows.length === 0 ? (
            <Empty>No calls match this section and these filters.</Empty>
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">When</th>
                    <th className="px-3 py-2">Prospect / campaign</th>
                    {isAdmin ? <th className="px-3 py-2">BDR</th> : null}
                    <th className="px-3 py-2">Outcome</th>
                    <th className="px-3 py-2">AI / human</th>
                    <th className="px-3 py-2">Quality</th>
                    <th className="px-3 py-2">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((call) => {
                    const review = reviews.data?.find((item) => item.call_id === call.id);
                    const qualityRow = quality.data?.find((item) => item.call_id === call.id);
                    const parsed = auditSchema.safeParse(review?.audit);
                    const ai = parsed.success ? auditScore(parsed.data) : null;
                    const title =
                      call.lead === null
                        ? "Deleted lead"
                        : `${call.lead.first_name} ${call.lead.last_name}`;
                    const campaign = campaigns.data?.find(
                      (item) => item.id === (call.campaign_id ?? qualityRow?.lead?.campaign_id),
                    );
                    return (
                      <tr key={call.id} className="align-top">
                        <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                          {indiaDateTime(call.started_at)}
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium">{title}</p>
                          <p className="text-xs text-muted-foreground">
                            {call.lead?.company} · {campaign?.name ?? "No campaign"}
                          </p>
                        </td>
                        {isAdmin ? <td className="px-3 py-2">{agentName(call.user_id)}</td> : null}
                        <td className="px-3 py-2">
                          <Badge variant="outline">{dispositionLabel(call.disposition)}</Badge>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {call.connected ? formatDuration(call.talk_seconds) : "No answer"}
                          </p>
                        </td>
                        <td className="px-3 py-2 text-xs">
                          <p>AI: {ai === null ? "Not rated" : `${ai}/100`}</p>
                          <p className="mt-1">
                            Human:{" "}
                            {qualityRow?.human_rating === null || qualityRow?.human_rating === undefined
                              ? "Not rated"
                              : `${qualityRow.human_rating}/5`}
                          </p>
                        </td>
                        <td className="px-3 py-2 capitalize">
                          {qualityRow?.status ?? "Not submitted"}
                          {qualityRow?.status === "delivered" &&
                          qualityRow.delivery_route !== null ? (
                            <p className="text-xs text-muted-foreground">
                              {qualityRow.delivery_route}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={call.status !== "completed"}
                            onClick={() =>{  setSelected({ id: call.id, title }); }}
                          >
                            <FileText className="size-3.5" />
                            Listen & review
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {selected === null ? null : (
        <CallReview
          key={selected.id}
          callId={selected.id}
          title={selected.title}
          onClose={() =>{  setSelected(null); }}
        />
      )}
    </section>
  );
}
