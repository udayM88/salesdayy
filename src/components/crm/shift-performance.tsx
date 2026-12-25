import { useState } from "react";
import type { JSX } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";
import {
  Activity,
  AlertTriangle,
  CheckCheck,
  Clock3,
  Coffee,
  Headphones,
  PhoneCall,
  Timer,
  Utensils,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDuration } from "@/lib/crm";
import type { ShiftMetricSummary } from "@/lib/shift-dashboard";

type ActivityMetric = "calls" | "connected" | "talkMinutes";

function Metric({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  tone: string;
  icon: LucideIcon;
}): JSX.Element {
  return (
    <div className="shift-kpi" data-tone={tone}>
      <span className="shift-kpi-icon">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1 break-words text-xl font-bold tracking-tight tabular-nums">{value}</p>
      </div>
    </div>
  );
}

function timestamp(value: number, includeDate = false): string {
  return new Date(value).toLocaleString(
    undefined,
    includeDate
      ? { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
      : { hour: "2-digit", minute: "2-digit" },
  );
}

function longDuration(seconds: number): string {
  if (seconds < 86_400) {
    return formatDuration(Math.round(seconds));
  }
  return `${Math.floor(seconds / 86_400)}d ${formatDuration(Math.round(seconds % 86_400))}`;
}

export function ShiftPerformance({ summary }: { summary: ShiftMetricSummary }): JSX.Element {
  const [metric, setMetric] = useState<ActivityMetric>("calls");
  const [breakFilter, setBreakFilter] = useState("all");
  const [highlight, setHighlight] = useState<string | null>(null);
  const timeData = [
    { name: "Working time", seconds: summary.totals.worked, fill: "var(--chart-1)" },
    { name: "Break time", seconds: summary.totals.onBreak, fill: "var(--chart-3)" },
  ];
  const shownBreaks = summary.breaks.filter(
    (entry) => breakFilter === "all" || entry.kind === breakFilter,
  );
  const chartLabel =
    metric === "calls" ? "Calls made" : metric === "connected" ? "Connections" : "Talk minutes";
  return (
    <div className="shift-performance space-y-4">
      <div className="shift-kpi-grid">
        <Metric
          label="Working time"
          value={longDuration(summary.totals.worked)}
          tone="teal"
          icon={Timer}
        />
        <Metric label="Calls made" value={String(summary.calls)} tone="blue" icon={PhoneCall} />
        <Metric
          label="Connections"
          value={String(summary.connected)}
          tone="teal"
          icon={CheckCheck}
        />
        <Metric
          label="Connect rate"
          value={summary.calls === 0 ? "—" : `${Math.round(summary.connectRate)}%`}
          tone="violet"
          icon={Activity}
        />
        <Metric
          label="Average talk time"
          value={formatDuration(Math.round(summary.avgTalk))}
          tone="violet"
          icon={Headphones}
        />
        <Metric
          label="Break time"
          value={longDuration(summary.totals.onBreak)}
          tone="amber"
          icon={Coffee}
        />
        <Metric
          label="Shift elapsed"
          value={longDuration(summary.totals.total)}
          tone="blue"
          icon={Clock3}
        />
        <Metric
          label="Breaks taken"
          value={String(summary.breakCount)}
          tone="amber"
          icon={Utensils}
        />
      </div>
      {summary.longShift ? (
        <p
          role="note"
          className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs leading-5 text-warning-foreground"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          This recorded shift spans more than 24 hours. Metrics use its saved clock-in and clock-out
          times. Review the attendance record if either time is incorrect.
        </p>
      ) : null}
      <Tabs defaultValue="activity" className="min-w-0">
        <TabsList
          className="call-directory-tabs grid h-auto min-h-11 w-full grid-cols-3 gap-1 rounded-xl"
          aria-label="Shift metric views"
        >
          <TabsTrigger value="activity" className="min-h-9 px-2 text-xs">
            Call activity
          </TabsTrigger>
          <TabsTrigger value="time" className="min-h-9 px-2 text-xs">
            Time split
          </TabsTrigger>
          <TabsTrigger value="breaks" className="min-h-9 px-2 text-xs">
            Breaks
          </TabsTrigger>
        </TabsList>
        <TabsContent value="activity" className="shift-chart-panel mt-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Calling through your shift</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {summary.bucketHours}-hour intervals from clock-in
              </p>
            </div>
            <Select
              value={metric}
              onValueChange={(value) => {
                if (value === "calls" || value === "connected" || value === "talkMinutes") {
                  setMetric(value);
                }
              }}
            >
              <SelectTrigger aria-label="Shift chart metric" className="h-9 w-40 bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="calls">Calls made</SelectItem>
                <SelectItem value="connected">Connections</SelectItem>
                <SelectItem value="talkMinutes">Talk minutes</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {summary.calls === 0 ? (
            <div className="grid h-52 place-items-center rounded-xl border border-dashed border-info/20 bg-info/5 p-6 text-center">
              <div>
                <PhoneCall className="mx-auto mb-3 size-7 text-info" />
                <p className="text-sm font-medium">No calls in this shift</p>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  Your activity chart will appear after your first call.
                </p>
              </div>
            </div>
          ) : (
            <>
              <ChartContainer
                config={{
                  calls: { label: "Calls made", color: "var(--chart-2)" },
                  connected: { label: "Connections", color: "var(--chart-1)" },
                  talkMinutes: { label: "Talk minutes", color: "var(--chart-5)" },
                }}
                className="aspect-auto h-56 min-w-0 w-full"
              >
                <AreaChart
                  accessibilityLayer
                  data={summary.buckets.map((bucket) => ({
                    ...bucket,
                    label: timestamp(bucket.start, true),
                  }))}
                  margin={{ left: 0, right: 10, top: 15, bottom: 5 }}
                >
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
                  <XAxis
                    dataKey="label"
                    minTickGap={45}
                    tickLine={false}
                    axisLine={false}
                    fontSize={10}
                  />
                  <YAxis
                    width={32}
                    domain={[0, (maximum: number) => Math.max(1, Math.ceil(maximum))]}
                    allowDecimals={metric === "talkMinutes"}
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Area
                    name={chartLabel}
                    type="linear"
                    dataKey={metric}
                    stroke={`var(--color-${metric})`}
                    fill={`var(--color-${metric})`}
                    fillOpacity={0.16}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 6 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ChartContainer>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                Hover or focus chart points to inspect real shift activity. Times use your device
                timezone.
              </p>
            </>
          )}
        </TabsContent>
        <TabsContent value="time" className="shift-chart-panel mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">How your shift time is split</h3>
            <Badge
              variant="outline"
              className="rounded-full border-primary/20 bg-accent text-accent-foreground"
            >
              {Math.round(summary.workShare)}% in work status
            </Badge>
          </div>
          {summary.totals.total === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No elapsed time to display yet.
            </p>
          ) : (
            <>
              <ChartContainer
                config={{ seconds: { label: "Duration" } }}
                className="aspect-auto h-56 w-full"
              >
                <PieChart accessibilityLayer>
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        hideLabel
                        formatter={(value, name) => (
                          <span className="flex items-center gap-3">
                            <span className="text-muted-foreground">{String(name)}</span>
                            <span className="font-semibold tabular-nums">
                              {longDuration(Number(value))}
                            </span>
                          </span>
                        )}
                      />
                    }
                  />
                  <Pie
                    data={timeData}
                    dataKey="seconds"
                    nameKey="name"
                    innerRadius={60}
                    outerRadius={88}
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {timeData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={entry.fill}
                        opacity={highlight === null || highlight === entry.name ? 1 : 0.25}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
              <div className="grid gap-2 sm:grid-cols-2">
                {timeData.map((entry) => (
                  <Button
                    type="button"
                    key={entry.name}
                    variant="outline"
                    aria-pressed={highlight === entry.name}
                    className="h-auto justify-between gap-2 whitespace-normal bg-card px-3 py-3 text-left text-xs"
                    onClick={() => {
                      setHighlight(highlight === entry.name ? null : entry.name);
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.fill }}
                      />
                      {entry.name}
                    </span>
                    <span className="tabular-nums">{longDuration(entry.seconds)}</span>
                  </Button>
                ))}
              </div>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                Working time excludes recorded breaks. This is attendance time, not a productivity
                score.
              </p>
            </>
          )}
        </TabsContent>
        <TabsContent value="breaks" className="shift-chart-panel mt-3">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Shift break timeline</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Bars show each break's share of total break time.
              </p>
            </div>
            <Select value={breakFilter} onValueChange={setBreakFilter}>
              <SelectTrigger aria-label="Filter shift breaks" className="h-9 w-36 bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All breaks</SelectItem>
                <SelectItem value="lunch">Lunch</SelectItem>
                <SelectItem value="rest">Rest</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {shownBreaks.length === 0 ? (
            <div className="py-8 text-center">
              <Coffee className="mx-auto mb-3 size-7 text-warning" />
              <p className="text-sm text-muted-foreground">
                {summary.breakCount === 0
                  ? "No breaks taken in this shift."
                  : "No breaks match this filter."}
              </p>
            </div>
          ) : (
            <ol className="max-h-80 space-y-3 overflow-y-auto pr-1">
              {shownBreaks.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-warning/20 bg-warning/10 p-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      {entry.kind === "lunch" ? (
                        <Utensils className="size-4" />
                      ) : (
                        <Coffee className="size-4" />
                      )}
                      {entry.kind === "lunch" ? "Lunch" : "Rest break"}
                    </p>
                    <span className="text-sm font-semibold tabular-nums">
                      {longDuration(entry.seconds)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {timestamp(entry.startedAt, summary.longShift)} –{" "}
                    {entry.ongoing ? "In progress" : timestamp(entry.endedAt, summary.longShift)}
                  </p>
                  <Progress
                    aria-label={`${entry.kind === "lunch" ? "Lunch" : "Rest break"} share of break time`}
                    value={
                      summary.totals.onBreak === 0
                        ? 0
                        : Math.min(100, (entry.seconds / summary.totals.onBreak) * 100)
                    }
                    className="mt-3 h-1.5 bg-warning/20"
                  />
                </li>
              ))}
            </ol>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
