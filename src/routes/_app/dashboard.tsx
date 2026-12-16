import { AgentDashboard } from "@/components/crm/agent-dashboard";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AdminOnly, PageHeader, Stat } from "@/components/crm/page-bits";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/use-auth";
import { useBdrs, useCalls, useLeads } from "@/hooks/use-crm-data";
import { DISPOSITIONS, DISPOSITION_LABEL, callStats, formatDuration } from "@/lib/crm";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — PulseDial" },
      {
        name: "description",
        content: "Team calling KPIs, disposition trends and agent performance.",
      },
      { property: "og:title", content: "Dashboard — PulseDial" },
      {
        property: "og:description",
        content: "Team calling KPIs, disposition trends and agent performance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

const RANGES = { today: 0, week: 7, month: 30 } as const;
type Range = keyof typeof RANGES;

function sinceFor(range: Range): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - RANGES[range]);
  return d.toISOString();
}

function DashboardPage(): React.JSX.Element {
  const { me } = useMe();
  const [range, setRange] = useState<Range>("today");
  const calls = useCalls(sinceFor(range));
  const bdrs = useBdrs();
  const leads = useLeads();
  if (me?.role !== "admin") {
    return me === null || me === undefined ? (
      <AdminOnly />
    ) : (
      <AgentDashboard userId={me.profile.id} />
    );
  }
  const all = calls.data ?? [];
  const totals = callStats(all);
  const byDispo = DISPOSITIONS.map((d) => ({
    name: DISPOSITION_LABEL[d],
    calls: all.filter((c) => c.disposition === d).length,
  }));
  const pipeline = leads.data ?? [];
  const untouched = pipeline.filter((l) => l.last_called_at === null).length;

  return (
    <section>
      <PageHeader
        title="Dashboard"
        subtitle="Team output and call outcomes."
        actions={
          <Tabs
            value={range}
            onValueChange={(v) => {
              if (v === "today" || v === "week" || v === "month") {
                setRange(v);
              }
            }}
          >
            <TabsList>
              <TabsTrigger value="today">Today</TabsTrigger>
              <TabsTrigger value="week">7 days</TabsTrigger>
              <TabsTrigger value="month">30 days</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Calls" value={String(totals.calls)} />
        <Stat
          label="Connect rate"
          value={`${Math.round(totals.connectRate * 100)}%`}
          hint={`${totals.connected} connected`}
        />
        <Stat label="Avg talk time" value={formatDuration(totals.avgTalk)} />
        <Stat label="Meetings booked" value={String(totals.meetings)} />
        <Stat
          label="Leads not yet dialed"
          value={String(untouched)}
          hint={`of ${pipeline.length}`}
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-medium">Outcomes</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byDispo} layout="vertical" margin={{ left: 40 }}>
                <CartesianGrid horizontal={false} stroke="var(--border)" />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  stroke="var(--muted-foreground)"
                  fontSize={12}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  stroke="var(--muted-foreground)"
                  fontSize={12}
                />
                <Tooltip cursor={{ fill: "var(--muted)" }} />
                <Bar dataKey="calls" fill="var(--primary)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <h2 className="px-4 pt-4 font-medium">BDR leaderboard</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="border-y bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2">BDR</th>
                <th className="px-4 py-2">Calls</th>
                <th className="px-4 py-2">Connect</th>
                <th className="px-4 py-2">Avg talk</th>
                <th className="px-4 py-2">Meetings</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(bdrs.data ?? [])
                .map((b) => ({ b, s: callStats(all.filter((c) => c.user_id === b.id)) }))
                .toSorted((x, y) => y.s.meetings - x.s.meetings || y.s.calls - x.s.calls)
                .map(({ b, s }) => (
                  <tr key={b.id}>
                    <td className="px-4 py-2 font-medium">{b.full_name}</td>
                    <td className="px-4 py-2 tabular-nums">{s.calls}</td>
                    <td className="px-4 py-2 tabular-nums">{Math.round(s.connectRate * 100)}%</td>
                    <td className="px-4 py-2 tabular-nums">{formatDuration(s.avgTalk)}</td>
                    <td className="px-4 py-2 font-semibold tabular-nums">{s.meetings}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
