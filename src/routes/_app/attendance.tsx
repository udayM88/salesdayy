import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { AGENT_TONE, AdminOnly, Empty, PageHeader } from "@/components/crm/page-bits";
import { StatusDot } from "@/components/crm/app-shell";
import { useMe } from "@/hooks/use-auth";
import { useNow } from "@/hooks/use-attendance";
import { useBdrs } from "@/hooks/use-crm-data";
import { AGENT_STATUS_LABEL, formatHours, shiftWorkSeconds } from "@/lib/crm";

export const Route = createFileRoute("/_app/attendance")({
  head: () => ({
    meta: [
      { title: "Attendance — PulseDial" },
      { name: "description", content: "Review agent shifts, breaks and worked hours." },
      { property: "og:title", content: "Attendance — PulseDial" },
      { property: "og:description", content: "Review agent shifts, breaks and worked hours." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AttendancePage,
});

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function fmt(iso: string | null): string {
  return iso === null
    ? "—"
    : new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function localDate(d: Date): string {
  const p = pad;
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function AttendancePage(): React.JSX.Element {
  const { me } = useMe();
  const bdrs = useBdrs();
  const now = useNow(15_000);
  const [day, setDay] = useState(localDate(new Date()));
  const shifts = useQuery({
    queryKey: ["attendance", day],
    enabled: me?.role === "admin",
    refetchInterval: 15_000,
    queryFn: async () => {
      const start = new Date(`${day}T00:00:00`);
      const end = new Date(start.getTime() + 86_400_000);
      const { data, error } = await supabase
        .from("shifts")
        .select("*, breaks(*)")
        .gte("clock_in", start.toISOString())
        .lt("clock_in", end.toISOString())
        .order("clock_in");
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
  if (me?.role !== "admin") {
    return <AdminOnly />;
  }

  return (
    <section>
      <PageHeader
        title="Attendance"
        subtitle="Clock-ins, breaks and worked hours for each BDR."
        actions={
          <Input
            type="date"
            aria-label="Day"
            className="w-44"
            value={day}
            onChange={(e) => {
              if (e.target.value !== "") {
                setDay(e.target.value);
              }
            }}
          />
        }
      />
      {bdrs.isPending || shifts.isPending ? (
        <p className="text-sm text-muted-foreground">Loading attendance…</p>
      ) : (bdrs.data ?? []).length === 0 ? (
        <Empty>No BDRs yet.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">BDR</th>
                <th className="px-3 py-2">Now</th>
                <th className="px-3 py-2">Clock in</th>
                <th className="px-3 py-2">Clock out</th>
                <th className="px-3 py-2">Breaks</th>
                <th className="px-3 py-2">Break time</th>
                <th className="px-3 py-2">Worked</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(bdrs.data ?? []).map((b) => {
                const mine = (shifts.data ?? []).filter((s) => s.user_id === b.id);
                const first = mine[0];
                const last = mine.at(-1);
                let worked = 0;
                let onBreak = 0;
                for (const s of mine) {
                  const t = shiftWorkSeconds(s, s.breaks, now);
                  worked += t.worked;
                  onBreak += t.onBreak;
                }
                const breakList = mine.flatMap((s) => s.breaks);
                return (
                  <tr key={b.id}>
                    <td className="px-3 py-2 font-medium">{b.full_name}</td>
                    <td className="px-3 py-2">
                      <StatusDot tone={AGENT_TONE[b.status]} label={AGENT_STATUS_LABEL[b.status]} />
                    </td>
                    <td className="px-3 py-2">
                      {first === undefined ? "Absent" : fmt(first.clock_in)}
                    </td>
                    <td className="px-3 py-2">
                      {last === undefined
                        ? "—"
                        : last.clock_out === null
                          ? "On shift"
                          : fmt(last.clock_out)}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {breakList.length === 0
                        ? "—"
                        : breakList
                            .map(
                              (br) =>
                                `${br.kind === "lunch" ? "Lunch" : "Rest"} ${fmt(br.started_at)}–${br.ended_at === null ? "now" : fmt(br.ended_at)}`,
                            )
                            .join(", ")}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{formatHours(onBreak)}</td>
                    <td className="px-3 py-2 font-medium tabular-nums">{formatHours(worked)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
