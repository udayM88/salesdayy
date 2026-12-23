import { useState } from "react";
import type { JSX, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import { AgentDashboard } from "@/components/crm/agent-dashboard";
import { StatusDot } from "@/components/crm/app-shell";
import { AGENT_TONE } from "@/components/crm/page-bits";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNow } from "@/hooks/use-attendance";
import { useBdrs } from "@/hooks/use-crm-data";
import { useAttendanceReport } from "@/lib/attendance-data";
import { activityLabel } from "@/lib/dashboard-data";
import type { ActivityItem, DashboardSnapshot } from "@/lib/dashboard-data";
import { AGENT_STATUS_LABEL, DISPOSITION_LABEL, formatDuration, formatHours } from "@/lib/crm";
import { attendanceRange } from "@/lib/attendance";
import { indiaDate, indiaTime } from "@/lib/operations";

function Metric({
  label,
  value,
  hint,
  tone = "teal",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "teal" | "blue" | "violet" | "amber";
}): JSX.Element {
  const tones = {
    teal: "border-teal-200 bg-teal-50 text-teal-950",
    blue: "border-blue-200 bg-blue-50 text-blue-950",
    violet: "border-violet-200 bg-violet-50 text-violet-950",
    amber: "border-amber-200 bg-amber-50 text-amber-950",
  };
  return (
    <div className={`rounded-xl border p-4 ${tones[tone]}`}>
      <p className="text-xs font-semibold opacity-75">{label}</p>
      <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">{value}</p>
      {hint === undefined ? null : <p className="mt-1 text-xs opacity-75">{hint}</p>}
    </div>
  );
}

function Metrics({ children, wide = false }: { children: ReactNode; wide?: boolean }): JSX.Element {
  return (
    <div
      className={wide ? "grid gap-2 sm:grid-cols-2 xl:grid-cols-4" : "grid gap-2 sm:grid-cols-2"}
    >
      {children}
    </div>
  );
}

function EmptyWidget({ children }: { children: ReactNode }): JSX.Element {
  return (
    <p className="rounded-md border border-dashed p-5 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function ActivityWidget({ activity }: { activity: Array<ActivityItem> }): JSX.Element {
  const [eventType, setEventType] = useState("all");
  if (activity.length === 0) {
    return <EmptyWidget>No business activity in this period.</EmptyWidget>;
  }
  const types = [
    ...new Map(activity.map((item) => [item.event_type, activityLabel(item)])).entries(),
  ];
  const selectedType = eventType === "all" || types.some(([type]) => type === eventType) ? eventType : "all";
  const filtered =
    selectedType === "all" ? activity : activity.filter((item) => item.event_type === selectedType);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          {filtered.length} events in view
        </p>
        <Select value={selectedType} onValueChange={setEventType}>
          <SelectTrigger aria-label="Filter activity by type" className="w-full sm:w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All activity</SelectItem>
            {types.map(([type, label]) => (
              <SelectItem key={type} value={type}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ol className="max-h-96 space-y-1 overflow-y-auto">
        {filtered.map((item) => (
          <li
            key={item.id}
            className="flex items-start justify-between gap-4 border-b py-2 text-sm last:border-0"
          >
            <span>{activityLabel(item)}</span>
            <time className="shrink-0 text-xs text-muted-foreground">
              {indiaTime(item.occurred_at)}
            </time>
          </li>
        ))}
      </ol>
    </div>
  );
}

function AttendanceWidget(): JSX.Element {
  const bdrs = useBdrs();
  const nowValue = useNow();
  const now = new Date(nowValue);
  const range = attendanceRange("day", indiaDate(now), "", "", "");
  const report = useAttendanceReport(bdrs.data ?? [], range, "all", now);
  if (report.isPending) {
    return (
      <div className="grid gap-2 sm:grid-cols-2" role="status" aria-label="Loading attendance">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }
  if (report.isError) {
    return (
      <Button variant="outline" size="sm" onClick={() => void report.refetch()}>
        Retry attendance
      </Button>
    );
  }
  const rows = report.data ?? [];
  const late = rows.filter((row) => row.state === "Late").length;
  return (
    <div className="space-y-3">
      <Metrics>
        <Metric label="Late today" value={String(late)} tone="amber" />
        <Metric
          label="Working time"
          value={formatHours(rows.reduce((sum, row) => sum + row.workedSeconds, 0))}
          tone="blue"
        />
        <Metric
          label="Break time"
          value={formatHours(rows.reduce((sum, row) => sum + row.breakSeconds, 0))}
          tone="violet"
        />
        <Metric label="On shift" value={String(rows.filter((row) => row.openShift).length)} />
      </Metrics>
      {rows.length === 0 ? (
        <EmptyWidget>No BDR attendance today.</EmptyWidget>
      ) : (
        <ul className="divide-y text-sm">
          {rows.slice(0, 5).map((row) => (
            <li key={row.key} className="flex items-center justify-between gap-3 py-2">
              <span>{row.name}</span>
              <span className={row.state === "Late" ? "text-destructive" : "text-muted-foreground"}>
                {row.firstClockIn === null
                  ? row.state
                  : `${indiaTime(row.firstClockIn)} · ${row.state}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/attendance" className="text-sm font-medium text-primary">
        Open attendance report
      </Link>
    </div>
  );
}

export function DashboardWidget({
  id,
  snapshot,
  activity,
  userId,
}: {
  id: string;
  snapshot: DashboardSnapshot;
  activity: Array<ActivityItem>;
  userId: string;
}): JSX.Element {
  const calls = snapshot.calls;
  if (id === "overview") {
    const rate = calls.total === 0 ? 0 : Math.round((calls.connected / calls.total) * 100);
    return (
      <Metrics wide>
        <Metric label="Calls made" value={String(calls.total)} tone="blue" />
        <Metric
          label="Connections"
          value={String(calls.connected)}
          hint={`${rate}% connect rate`}
          tone="teal"
        />
        <Metric
          label="Average talk"
          value={formatDuration(calls.avg_talk)}
          hint={`${formatHours(calls.talk_seconds)} total talk`}
          tone="violet"
        />
        <Metric
          label="Meetings"
          value={String(calls.meetings)}
          hint={`${calls.dnc_overrides} DNC overrides`}
          tone="amber"
        />
      </Metrics>
    );
  }
  if (id === "live_agents") {
    if (snapshot.agents.length === 0) {
      return <EmptyWidget>No BDRs match this filter.</EmptyWidget>;
    }
    return (
      <ul className="grid gap-2 sm:grid-cols-2">
        {snapshot.agents.map((agent) => {
          const status = agent.status;
          const tone = AGENT_TONE[status] ?? "muted";
          return (
            <li
              key={agent.id}
              className="flex items-center justify-between rounded-md border p-3 text-sm"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {agent.access_status === "deleted" ? `Former user · ${agent.name}` : agent.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {agent.calls} calls · {agent.meetings} meetings
                </span>
              </span>
              {agent.access_status === "active" ? (
                <StatusDot tone={tone} label={AGENT_STATUS_LABEL[status] ?? agent.status} />
              ) : (
                <span className="text-xs capitalize text-muted-foreground">
                  {agent.access_status}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  if (id === "attendance") {
    return <AttendanceWidget />;
  }
  if (id === "shift") {
    return <AgentDashboard userId={userId} embedded />;
  }
  if (id === "dispositions") {
    const data = snapshot.dispositions.map((item) => ({
      ...item,
      label: DISPOSITION_LABEL[item.name],
    }));
    return data.length === 0 ? (
      <EmptyWidget>No disposed calls in this period.</EmptyWidget>
    ) : (
      <ChartContainer
        config={{ value: { label: "Calls", color: "var(--chart-1)" } }}
        className="h-64 w-full min-w-0 aspect-auto"
      >
        <BarChart accessibilityLayer data={data} layout="vertical" margin={{ left: 4, right: 8 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis
            type="number"
            allowDecimals={false}
            fontSize={12}
            stroke="var(--muted-foreground)"
          />
          <YAxis
            type="category"
            dataKey="label"
            width={100}
            fontSize={11}
            stroke="var(--muted-foreground)"
          />
          <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent />} />
          <Bar dataKey="value" radius={[0, 6, 6, 0]}>
            {data.map((item, index) => (
              <Cell key={item.name} fill={`var(--chart-${(index % 5) + 1})`} />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
    );
  }
  if (id === "data_activity") {
    return (
      <Metrics>
        <Metric label="Contacts added" value={String(snapshot.data.created)} />
        <Metric label="Not yet dialed" value={String(snapshot.data.untouched)} />
        <Metric label="Assigned" value={String(snapshot.data.assigned)} />
      </Metrics>
    );
  }
  if (id === "callbacks") {
    return (
      <Metrics>
        <Metric
          label="Scheduled"
          value={String(snapshot.callbacks.scheduled)}
          hint={`${snapshot.callbacks.due_soon} due soon`}
        />
        <Metric label="Missed" value={String(snapshot.callbacks.missed)} />
        <Metric label="Completed" value={String(snapshot.callbacks.completed)} />
      </Metrics>
    );
  }
  if (id === "quality") {
    return (
      <div className="space-y-3">
        <Metrics>
          <Metric label="Needs review" value={String(snapshot.quality.pending)} />
          <Metric label="Approved" value={String(snapshot.quality.approved)} />
          <Metric label="Campaign-qualified" value={String(snapshot.quality.qualified)} />
          <Metric label="Disqualified" value={String(snapshot.quality.disqualified)} />
        </Metrics>
        <p className="text-sm text-muted-foreground">
          Human rating average:{" "}
          {snapshot.quality.human_rating === null
            ? "Not rated"
            : `${snapshot.quality.human_rating.toFixed(1)} / 5`}{" "}
          · {snapshot.quality.delivered} delivered
        </p>
        <Link to="/quality" className="text-sm font-medium text-primary">
          Open Quality workspace
        </Link>
      </div>
    );
  }
  if (id === "recordings") {
    return (
      <Metrics>
        <Metric label="Ready" value={String(snapshot.reviews.ready)} />
        <Metric label="AI processing" value={String(snapshot.reviews.processing)} />
        <Metric label="Upload failed" value={String(snapshot.reviews.failed_upload)} />
        <Metric
          label="Analysis failed"
          value={String(snapshot.reviews.failed_analysis)}
          hint={`${snapshot.reviews.missing} without media`}
        />
      </Metrics>
    );
  }
  if (id === "campaigns") {
    return snapshot.campaigns.length === 0 ? (
      <EmptyWidget>No campaign activity matches these filters.</EmptyWidget>
    ) : (
      <Tabs defaultValue="chart" className="w-full">
        <TabsList className="mb-3">
          <TabsTrigger value="chart">Chart</TabsTrigger>
          <TabsTrigger value="table">Table</TabsTrigger>
        </TabsList>
        <TabsContent value="chart">
          <ChartContainer
            config={{
              calls: { label: "Calls", color: "var(--chart-2)" },
              connected: { label: "Connected", color: "var(--chart-1)" },
              meetings: { label: "Meetings", color: "var(--chart-3)" },
            }}
            className="h-72 w-full min-w-0 aspect-auto"
          >
            <BarChart
              accessibilityLayer
              data={snapshot.campaigns}
              margin={{ top: 8, right: 8, left: 0, bottom: 8 }}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                fontSize={11}
                interval={0}
                angle={-20}
                height={64}
                tickMargin={8}
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={32}
                fontSize={11}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="calls" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="connected" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="meetings" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartContainer>
        </TabsContent>
        <TabsContent value="table" className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2">Campaign</th>
                <th>Calls</th>
                <th>Connected</th>
                <th>Meetings</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {snapshot.campaigns.map((campaign) => (
                <tr key={campaign.id}>
                  <td className="py-2 font-medium">{campaign.name}</td>
                  <td>{campaign.calls}</td>
                  <td>{campaign.connected}</td>
                  <td>{campaign.meetings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TabsContent>
      </Tabs>
    );
  }
  if (id === "leaderboard") {
    const agents = snapshot.agents.toSorted((a, b) => b.meetings - a.meetings || b.calls - a.calls);
    return agents.length === 0 ? (
      <EmptyWidget>No BDR activity matches these filters.</EmptyWidget>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2">BDR</th>
              <th>Calls</th>
              <th>Connect</th>
              <th>Avg talk</th>
              <th>Meetings</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {agents.map((agent) => (
              <tr key={agent.id}>
                <td className="py-2 font-medium">{agent.name}</td>
                <td>{agent.calls}</td>
                <td>
                  {agent.calls === 0
                    ? "0%"
                    : `${Math.round((agent.connected / agent.calls) * 100)}%`}
                </td>
                <td>{formatDuration(agent.avg_talk)}</td>
                <td>{agent.meetings}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (id === "activity") {
    return <ActivityWidget activity={activity} />;
  }
  return <EmptyWidget>This widget is not available.</EmptyWidget>;
}
