import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/crm/app-shell";
import { AGENT_TONE, AdminOnly, Empty, PageHeader } from "@/components/crm/page-bits";
import { useMe } from "@/hooks/use-auth";
import { useNow } from "@/hooks/use-attendance";
import { useBdrs } from "@/hooks/use-crm-data";
import { AGENT_STATUS_LABEL, formatDuration, secondsBetween } from "@/lib/crm";

export const Route = createFileRoute("/_app/monitor")({
  head: () => ({
    meta: [
      { title: "Live Monitor — PulseDial" },
      { name: "description", content: "Monitor active team calls and agent availability." },
      { property: "og:title", content: "Live Monitor — PulseDial" },
      { property: "og:description", content: "Monitor active team calls and agent availability." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MonitorPage,
});

const MODES = [
  { mode: "listen", label: "Listen", hint: "Silent — the BDR is told you're listening" },
  { mode: "whisper", label: "Whisper", hint: "Only the BDR hears you" },
  { mode: "barge", label: "Barge", hint: "Join the call with both sides" },
] as const;

function MonitorPage(): React.JSX.Element {
  const { me } = useMe();
  const qc = useQueryClient();
  const now = useNow(1000);
  const bdrs = useBdrs();
  const live = useQuery({
    queryKey: ["live-calls"],
    enabled: me?.role === "admin",
    refetchInterval: 3000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("calls")
        .select("*, lead:leads(first_name,last_name,company)")
        .eq("status", "active")
        .order("started_at");
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
  if (me?.role !== "admin") {
    return <AdminOnly />;
  }
  const supervise = async (callId: string, mode: string | null): Promise<void> => {
    const { error } = await supabase
      .from("calls")
      .update({ supervisor_id: mode === null ? null : me.profile.id, supervisor_mode: mode })
      .eq("id", callId);
    if (error !== null) {
      toast.error("Couldn't change monitoring on that call.");
      return;
    }
    await qc.invalidateQueries({ queryKey: ["live-calls"] });
  };
  const team = bdrs.data ?? [];
  const counts = {
    available: team.filter((b) => b.status === "available").length,
    on_call: team.filter((b) => b.status === "on_call").length,
    on_break: team.filter((b) => b.status === "on_break").length,
    offline: team.filter((b) => b.status === "offline").length,
  };

  return (
    <section>
      <PageHeader
        title="Live Monitor"
        subtitle="Who's dialing right now. Listen, whisper or barge into live calls."
      />
      <div className="mb-6 flex flex-wrap gap-4 rounded-lg border bg-card px-4 py-3">
        <StatusDot tone="success" label={`${counts.available} available`} />
        <StatusDot tone="info" label={`${counts.on_call} on call`} />
        <StatusDot tone="warning" label={`${counts.on_break} on break`} />
        <StatusDot tone="muted" label={`${counts.offline} logged out`} />
      </div>
      <h2 className="mb-2 font-medium">Live calls</h2>
      {live.isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (live.data ?? []).length === 0 ? (
        <Empty>No calls in progress. They appear here the moment a BDR dials.</Empty>
      ) : (
        <div className="mb-8 grid gap-3 md:grid-cols-2">
          {(live.data ?? []).map((c) => {
            const agent = team.find((b) => b.id === c.user_id)?.full_name ?? "BDR";
            return (
              <div key={c.id} className="rounded-lg border bg-card p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-medium">{agent}</p>
                    <p className="text-sm text-muted-foreground">
                      with{" "}
                      {c.lead === null ? "prospect" : `${c.lead.first_name} ${c.lead.last_name}`}
                      {c.lead === null || c.lead.company === "" ? "" : ` · ${c.lead.company}`}
                    </p>
                  </div>
                  <span className="font-mono text-sm tabular-nums">
                    {c.connected_at === null
                      ? `Ringing ${formatDuration(secondsBetween(c.started_at, null, now))}`
                      : formatDuration(secondsBetween(c.connected_at, null, now))}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {MODES.map((m) => (
                    <Button
                      key={m.mode}
                      size="sm"
                      title={m.hint}
                      variant={c.supervisor_mode === m.mode ? "default" : "outline"}
                      onClick={() => void supervise(c.id, m.mode)}
                    >
                      {m.label}
                    </Button>
                  ))}
                  {c.supervisor_mode === null ? null : (
                    <Button size="sm" variant="ghost" onClick={() => void supervise(c.id, null)}>
                      Stop
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <h2 className="mb-2 mt-6 font-medium">Team</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {team.map((b) => (
          <div
            key={b.id}
            className="flex items-center justify-between rounded-md border bg-card px-3 py-2"
          >
            <span className="text-sm font-medium">{b.full_name}</span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <StatusDot tone={AGENT_TONE[b.status]} label={AGENT_STATUS_LABEL[b.status]} />
              {formatDuration(secondsBetween(b.status_since, null, now))}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
