import { useState } from "react";
import type { JSX } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, RefreshCw, Timer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useNow } from "@/hooks/use-attendance";
import { PageHeader } from "@/components/crm/page-bits";
import { useSoftphone } from "@/components/crm/softphone";
import { ShiftPerformance } from "@/components/crm/shift-performance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { shiftMetricSummary } from "@/lib/shift-dashboard";
import { shiftMetricCalls } from "@/lib/shift-dashboard-data";
import { cn } from "@/lib/utils";

function shiftDate(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AgentDashboard({
  userId,
  embedded = false,
}: {
  userId: string;
  embedded?: boolean;
}): JSX.Element {
  const now = useNow();
  const phone = useSoftphone();
  const [selection, setSelection] = useState("latest");
  const shifts = useQuery({
    queryKey: ["attendance", userId, "recent-shifts"],
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shifts")
        .select("*")
        .eq("user_id", userId)
        .order("clock_in", { ascending: false })
        .limit(10);
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
  const selectedValue =
    selection === "latest" || shifts.data?.some((item) => item.id === selection) === true
      ? selection
      : "latest";
  const shift =
    (selectedValue === "latest"
      ? shifts.data?.[0]
      : shifts.data?.find((item) => item.id === selectedValue)) ?? null;
  const details = useQuery({
    queryKey: ["shift-metrics", userId, shift?.id, shift?.clock_out],
    enabled: shift !== null,
    refetchInterval: shift?.clock_out === null ? 15_000 : false,
    queryFn: async () => {
      if (shift === null) {
        return null;
      }
      const end = shift.clock_out ?? new Date().toISOString();
      const [breaks, calls] = await Promise.all([
        supabase
          .from("breaks")
          .select("*")
          .eq("shift_id", shift.id)
          .eq("user_id", userId)
          .order("started_at"),
        shiftMetricCalls(userId, shift.clock_in, end),
      ]);
      if (breaks.error !== null) {
        throw breaks.error;
      }
      return { breaks: breaks.data, calls };
    },
  });
  const summary =
    shift !== null && details.data !== null && details.data !== undefined
      ? shiftMetricSummary(shift, details.data.breaks, details.data.calls, now)
      : null;
  const state =
    shift?.clock_out === null
      ? details.data?.breaks.some((item) => item.ended_at === null) === true
        ? "On break"
        : phone.locked
          ? "On call / wrap-up"
          : "Available"
      : "Clocked out";
  const refreshing = shifts.isFetching || details.isFetching;
  return (
    <section className="shift-dashboard space-y-4" aria-label="Shift performance dashboard">
      {embedded ? null : (
        <PageHeader
          title="Shift performance"
          subtitle="Recorded calling activity and attendance, in one view."
        />
      )}
      <div className="shift-session-header">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Timer className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {shift === null
                ? "Your shift metrics"
                : shift.clock_out === null
                  ? "Live shift"
                  : "Completed shift"}
            </p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {shift === null
                ? "Metrics appear when a shift is recorded."
                : `Started ${shiftDate(shift.clock_in)}${shift.clock_out === null ? " · Updates every 15 seconds" : ` · Ended ${shiftDate(shift.clock_out)}`}`}
            </p>
          </div>
        </div>
        <Badge
          variant="outline"
          className={cn(
            "w-fit gap-1.5 rounded-full border-transparent px-3 py-1",
            shift?.clock_out === null
              ? state === "On break"
                ? "bg-warning/20 text-warning-foreground"
                : "bg-success/10 text-success"
              : "bg-info/10 text-info",
          )}
        >
          <Activity className="size-3" />
          {shift === null ? "No shift" : state}
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={selectedValue}
          onValueChange={setSelection}
          disabled={shifts.isPending || shifts.isError || shifts.data?.length === 0}
        >
          <SelectTrigger
            aria-label="Select shift for metrics"
            className="h-10 min-w-0 flex-1 bg-card"
          >
            <SelectValue placeholder="Recent shifts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="latest">Latest shift</SelectItem>
            {(shifts.data ?? []).map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {shiftDate(item.clock_in)}
                {item.clock_out === null ? " · Active" : " · Completed"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Refresh shift metrics"
          disabled={refreshing}
          onClick={() => {
            void shifts.refetch();
            if (shift !== null) {
              void details.refetch();
            }
          }}
        >
          <RefreshCw className={cn("size-4", refreshing && "animate-spin")} />
        </Button>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        Selected shift only · {shifts.data?.length ?? 0} recent shifts available · Dashboard date
        and campaign filters do not change these totals.
      </p>
      {shifts.isPending || (shift !== null && details.isPending) ? (
        <div role="status" aria-label="Loading shift metrics" className="grid grid-cols-2 gap-3">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-24 rounded-xl" />
          ))}
          <Skeleton className="col-span-2 h-64 rounded-xl" />
        </div>
      ) : shifts.isError || details.isError ? (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-5">
          <p role="alert" className="text-sm">
            Your shift metrics could not load. Existing records have not been changed.
          </p>
          <Button
            className="mt-3"
            variant="outline"
            onClick={() => {
              void shifts.refetch();
              if (shift !== null) {
                void details.refetch();
              }
            }}
          >
            Retry metrics
          </Button>
        </div>
      ) : summary === null ? (
        <div className="rounded-2xl border border-dashed border-info/25 bg-info/5 p-8 text-center">
          <Timer className="mx-auto mb-3 size-8 text-info" />
          <p className="text-sm font-semibold">Start your first shift</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Clock in from the top bar. Your real working time, calls and breaks will appear here.
          </p>
        </div>
      ) : (
        <ShiftPerformance summary={summary} />
      )}
    </section>
  );
}
