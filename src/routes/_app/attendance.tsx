import { Fragment, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { AdminOnly, Empty, PageHeader } from "@/components/crm/page-bits";
import { ShiftSchedule } from "@/components/crm/shift-schedule";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe } from "@/hooks/use-auth";
import { useNow } from "@/hooks/use-attendance";
import { useBdrs } from "@/hooks/use-crm-data";
import { attendanceCsv, attendanceExportRows, attendanceRange } from "@/lib/attendance";
import { useAttendanceReport } from "@/lib/attendance-data";
import { formatHours } from "@/lib/crm";
import { saveDownload } from "@/lib/call-review-export";
import { indiaDate, indiaTime } from "@/lib/operations";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/attendance")({
  validateSearch: z.object({
    view: z.string().default("day"),
    day: z.string().default(""),
    month: z.string().default(""),
    from: z.string().default(""),
    to: z.string().default(""),
    agent: z.string().default("all"),
  }),
  head: () => ({
    meta: [
      { title: "Attendance — PulseDial" },
      {
        name: "description",
        content: "India-time BDR schedules, lateness, worked hours, breaks and attendance exports.",
      },
      { property: "og:title", content: "Attendance — PulseDial" },
      { property: "og:description", content: "Review and export complete BDR attendance reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AttendancePage,
});

function AttendancePage(): React.JSX.Element {
  const { me } = useMe();
  const params = Route.useSearch();
  const navigate = Route.useNavigate();
  const bdrs = useBdrs();
  const nowValue = useNow();
  const now = new Date(nowValue);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const range = attendanceRange(
    params.view,
    params.day || indiaDate(now),
    params.month,
    params.from,
    params.to,
  );
  const report = useAttendanceReport(bdrs.data ?? [], range, params.agent, now);
  const update = (key: keyof typeof params, value: string): void => {
    void navigate({ to: ".", search: (previous) => ({ ...previous, [key]: value }) });
  };
  if (me?.role !== "admin") {
    return <AdminOnly />;
  }
  const rows = report.data ?? [];
  const exportCsv = (): void => {
    saveDownload(
      new Blob([attendanceCsv(rows)], { type: "text/csv;charset=utf-8" }),
      `attendance-${range.from}-${range.to}.csv`,
    );
  };
  const exportExcel = async (): Promise<void> => {
    const { utils, write } = await import("xlsx");
    const workbook = utils.book_new();
    utils.book_append_sheet(
      workbook,
      utils.json_to_sheet(attendanceExportRows(rows)),
      "Attendance IST",
    );
    const output: unknown = write(workbook, { type: "array", bookType: "xlsx" });
    const buffer = z.instanceof(ArrayBuffer).parse(output);
    saveDownload(
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `attendance-${range.from}-${range.to}.xlsx`,
    );
  };
  return (
    <section>
      <PageHeader
        title="Attendance"
        subtitle="Admin-assigned shifts, lateness, working time and breaks · India time (IST)."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" disabled={rows.length === 0} onClick={exportCsv}>
              <Download className="size-4" />
              CSV
            </Button>
            <Button
              variant="outline"
              disabled={rows.length === 0 || exporting}
              onClick={() => {
                setExporting(true);
                void exportExcel()
                  .catch(() => {
                    toast.error("Excel export failed. Please try again.");
                  })
                  .finally(() => {
                    setExporting(false);
                  });
              }}
            >
              <Download className="size-4" />
              {exporting ? "Exporting…" : "Excel"}
            </Button>
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2 rounded-lg border bg-card p-3">
        <Select value={params.view} onValueChange={(value) =>{  update("view", value); }}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="day">Day / Today</SelectItem>
            <SelectItem value="month">Month</SelectItem>
            <SelectItem value="custom">Custom dates</SelectItem>
          </SelectContent>
        </Select>
        {params.view === "day" ? (
          <Input
            aria-label="Attendance day"
            type="date"
            className="w-40"
            value={params.day || indiaDate(now)}
            onChange={(event) =>{  update("day", event.target.value); }}
          />
        ) : null}
        {params.view === "month" ? (
          <Input
            aria-label="Attendance month"
            type="month"
            className="w-40"
            value={params.month || indiaDate(now).slice(0, 7)}
            onChange={(event) =>{  update("month", event.target.value); }}
          />
        ) : null}
        {params.view === "custom" ? (
          <>
            <Input
              aria-label="Attendance from date"
              type="date"
              className="w-40"
              value={params.from}
              onChange={(event) =>{  update("from", event.target.value); }}
            />
            <Input
              aria-label="Attendance through date"
              type="date"
              className="w-40"
              value={params.to}
              onChange={(event) =>{  update("to", event.target.value); }}
            />
          </>
        ) : null}
        <Select value={params.agent} onValueChange={(value) =>{  update("agent", value); }}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All BDRs</SelectItem>
            {(bdrs.data ?? []).map((bdr) => (
              <SelectItem key={bdr.id} value={bdr.id}>
                {bdr.access_status === "deleted" ? `Former user · ${bdr.full_name}` : bdr.full_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="ml-auto self-center text-xs text-muted-foreground">
          {range.from} to {range.to}
        </span>
      </div>
      {bdrs.isPending || report.isPending ? (
        <p className="text-sm text-muted-foreground">Loading attendance…</p>
      ) : bdrs.isError || report.isError ? (
        <div>
          <p role="alert" className="text-sm text-destructive">
            Attendance could not load.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              void bdrs.refetch();
              void report.refetch();
            }}
          >
            Retry attendance
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <Empty>No attendance or assigned workdays match these filters.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[1050px] text-sm">
            <thead className="border-b bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">BDR</th>
                <th className="px-3 py-2">Assigned shift</th>
                <th className="px-3 py-2">Clock in</th>
                <th className="px-3 py-2">Clock out</th>
                <th className="px-3 py-2">Attendance</th>
                <th className="px-3 py-2">Working</th>
                <th className="px-3 py-2">Breaks</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <Fragment key={row.key}>
                  <tr className="align-top">
                    <td className="px-3 py-2">{row.date}</td>
                    <td className="px-3 py-2 font-medium">
                      {row.accessStatus === "deleted" ? `Former user · ${row.name}` : row.name}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {row.schedule === null
                        ? "No shift assigned"
                        : `${row.schedule.start_time.slice(0, 5)}–${row.schedule.end_time.slice(0, 5)} IST`}
                    </td>
                    <td className="px-3 py-2">
                      {row.firstClockIn === null ? "—" : indiaTime(row.firstClockIn)}
                    </td>
                    <td className="px-3 py-2">
                      {row.openShift
                        ? "On shift"
                        : row.lastClockOut === null
                          ? "—"
                          : indiaTime(row.lastClockOut)}
                    </td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={cn(
                            "size-2 rounded-full",
                            row.state === "Late"
                              ? "bg-destructive"
                              : row.state === "On time"
                                ? "bg-success"
                                : "bg-muted-foreground/50",
                          )}
                        />
                        <span
                          className={row.state === "Late" ? "font-medium text-destructive" : ""}
                        >
                          {row.state}
                          {row.state === "Late" ? ` · ${row.lateMinutes}m` : ""}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-2 font-medium tabular-nums">
                      {formatHours(row.workedSeconds)}
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      {formatHours(row.breakSeconds)}
                      <p className="text-xs text-muted-foreground">{row.breakCount} breaks</p>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>{  setExpanded(expanded === row.key ? null : row.key); }}
                        >
                          {expanded === row.key ? "Hide" : "Details"}
                        </Button>
                        {row.accessStatus === "deleted" ? null : (
                          <ShiftSchedule userId={row.userId} name={row.name} />
                        )}
                      </div>
                    </td>
                  </tr>
                  {expanded === row.key ? (
                    <tr>
                      <td colSpan={9} className="bg-muted/25 px-4 py-3">
                        {row.shifts.length === 0 ? (
                          <p className="text-sm text-muted-foreground">
                            No clock-in recorded for this assigned workday.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {row.shifts.map((shift) => (
                              <div key={shift.id} className="text-xs">
                                <p className="font-medium">
                                  Shift {indiaTime(shift.clock_in)}–
                                  {shift.clock_out === null ? "now" : indiaTime(shift.clock_out)}
                                </p>
                                {shift.breaks.length === 0 ? (
                                  <p className="text-muted-foreground">No breaks</p>
                                ) : (
                                  <ul>
                                    {shift.breaks.map((item) => (
                                      <li key={item.id}>
                                        {item.kind === "lunch" ? "Lunch" : "Rest break"} ·{" "}
                                        {indiaTime(item.started_at)}–
                                        {item.ended_at === null ? "now" : indiaTime(item.ended_at)}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
