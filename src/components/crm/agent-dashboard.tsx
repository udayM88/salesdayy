import type { JSX } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useNow } from "@/hooks/use-attendance";
import { PageHeader, Stat } from "@/components/crm/page-bits";
import { shiftWorkSeconds, formatDuration } from "@/lib/crm";
import { useSoftphone } from "@/components/crm/softphone";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function AgentDashboard({
  userId,
  embedded = false,
}: {
  userId: string;
  embedded?: boolean;
}): JSX.Element {
  const now = useNow();
  const phone = useSoftphone();
  const shift = useQuery({
    queryKey: ["attendance", userId, "latest"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shifts")
        .select("*")
        .eq("user_id", userId)
        .order("clock_in", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
  const details = useQuery({
    queryKey: ["shift-metrics", shift.data?.id, shift.data?.clock_out],
    enabled: shift.data !== null && shift.data !== undefined,
    queryFn: async () => {
      if (shift.data === null || shift.data === undefined) {
        return null;
      }
      const [breaks, metrics] = await Promise.all([
        supabase.from("breaks").select("*").eq("shift_id", shift.data.id).order("started_at"),
        supabase.rpc("shift_call_metrics", {
          _from: shift.data.clock_in,
          _to: shift.data.clock_out ?? new Date().toISOString(),
        }),
      ]);
      if (breaks.error !== null) {
        throw breaks.error;
      }
      if (metrics.error !== null) {
        throw metrics.error;
      }
      return { breaks: breaks.data, metrics: metrics.data[0] };
    },
  });
  const totals =
    shift.data === undefined || shift.data === null
      ? null
      : shiftWorkSeconds(shift.data, details.data?.breaks ?? [], now);
  const metrics = details.data?.metrics;
  return (
    <section>
      {embedded ? null : (
        <PageHeader
          title="My Dashboard"
          subtitle="Your shift, breaks and calling activity. Working time excludes breaks."
        />
      )}
      {shift.isPending || (shift.data !== null && shift.data !== undefined && details.isPending) ? (
        <div role="status" aria-label="Loading shift summary" className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-24 rounded-xl" />)}
        </div>
      ) : shift.isError || details.isError ? (
        <div>
          <p role="alert">Your shift summary could not load.</p>
          <Button
            onClick={() => {
              void shift.refetch();
              void details.refetch();
            }}
          >
            Retry dashboard
          </Button>
        </div>
      ) : shift.data === null ? (
        <p className="rounded-lg border p-6">
          Clock in from the top bar to begin your first shift.
        </p>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            {shift.data?.clock_out === null ? "Current shift" : "Most recent completed shift"} ·
            Clock-in: {new Date(shift.data?.clock_in ?? "").toLocaleString()}
          </p>
          <div className={embedded ? "mb-6 grid gap-3 sm:grid-cols-2" : "mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"}>
            <Stat
              label="Status"
              value={
                shift.data?.clock_out === null
                  ? details.data?.breaks.some((item) => item.ended_at === null) === true
                    ? "On break"
                    : phone.locked
                      ? "On call / wrap-up"
                      : "Available"
                  : "Clocked out"
              }
            />
            <Stat label="Working time" value={formatDuration(totals?.worked ?? 0)} />
            <Stat label="Shift elapsed" value={formatDuration(totals?.total ?? 0)} />
            <Stat label="Breaks taken" value={String(details.data?.breaks.length ?? 0)} />
            <Stat label="Break time" value={formatDuration(totals?.onBreak ?? 0)} />
            <Stat label="Calls made" value={String(metrics?.calls ?? 0)} />
            <Stat label="Connections established" value={String(metrics?.connected ?? 0)} />
            <Stat
              label="Connect rate"
              value={`${Math.round((metrics?.calls ?? 0) === 0 ? 0 : ((metrics?.connected ?? 0) / (metrics?.calls ?? 1)) * 100)}%`}
            />
            <Stat label="Average talk time" value={formatDuration(metrics?.avg_talk ?? 0)} />
          </div>
          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 font-semibold">Shift breaks</h2>
            {(details.data?.breaks.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground">No breaks taken in this shift.</p>
            ) : (
              <ul className="divide-y">
                {details.data?.breaks.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3 py-3 text-sm">
                    <span>
                      {item.kind === "lunch" ? "Lunch" : "Rest Break"} ·{" "}
                      {new Date(item.started_at).toLocaleTimeString()}
                    </span>
                    <span>
                      {item.ended_at === null ? "In progress · " : ""}
                      {formatDuration(
                        Math.max(
                          0,
                          (new Date(item.ended_at ?? shift.data?.clock_out ?? now).getTime() -
                            new Date(item.started_at).getTime()) /
                            1000,
                        ),
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
