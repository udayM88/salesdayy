import type { Database } from "@/integrations/supabase/types";
import type { Break, Profile, Shift } from "@/lib/crm";
import { addDays, dateRange, indiaDate, indiaDateTimeISO, indiaStartISO, indiaWeekday } from '@/lib/operations';
import type { DateRange } from '@/lib/operations';

export type ShiftSchedule = Database["public"]["Tables"]["agent_shift_schedules"]["Row"];
export type ShiftWithBreaks = Shift & { breaks: Array<Break> };
export type AttendanceState =
  "On time" | "Late" | "Absent" | "Not clocked in" | "No shift assigned" | "Not scheduled";
export type AttendanceRow = {
  key: string;
  userId: string;
  name: string;
  accessStatus: string;
  date: string;
  schedule: ShiftSchedule | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  firstClockIn: string | null;
  lastClockOut: string | null;
  openShift: boolean;
  workedSeconds: number;
  breakSeconds: number;
  breakCount: number;
  lateMinutes: number;
  state: AttendanceState;
  shifts: Array<ShiftWithBreaks>;
};

function overlapSeconds(startA: number, endA: number, startB: number, endB: number): number {
  return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB)) / 1000;
}

function scheduleFor(
  schedules: Array<ShiftSchedule>,
  userId: string,
  date: string,
): ShiftSchedule | null {
  return (
    schedules
      .filter((item) => item.user_id === userId && item.effective_from <= date)
      .toSorted((a, b) => b.effective_from.localeCompare(a.effective_from))[0] ?? null
  );
}

type ShiftDayTotals = { worked: number; breaks: number; count: number };

function shiftTotals(shift: ShiftWithBreaks, startMs: number, endMs: number, now: number): ShiftDayTotals {
  const shiftStart = new Date(shift.clock_in).getTime();
  const shiftEnd = Math.min(shift.clock_out === null ? now : new Date(shift.clock_out).getTime(), now);
  const shiftWindowStart = Math.max(shiftStart, startMs);
  const shiftWindowEnd = Math.min(shiftEnd, endMs, now);
  let breaks = 0;
  let count = 0;
  for (const item of shift.breaks) {
    const breakStart = new Date(item.started_at).getTime();
    const breakEnd = Math.min(item.ended_at === null ? now : new Date(item.ended_at).getTime(), now);
    const duration = overlapSeconds(breakStart, breakEnd, shiftWindowStart, shiftWindowEnd);
    if (duration > 0) {
      count += 1;
      breaks += duration;
    }
  }
  return { worked: overlapSeconds(shiftStart, shiftEnd, startMs, Math.min(endMs, now)), breaks, count };
}

export function buildAttendanceRows(
  bdrs: Array<Profile>,
  shifts: Array<ShiftWithBreaks>,
  schedules: Array<ShiftSchedule>,
  range: DateRange,
  nowValue: Date,
): Array<AttendanceRow> {
  const now = nowValue.getTime();
  const today = indiaDate(nowValue);
  const rows: Array<AttendanceRow> = [];
  for (const bdr of bdrs) {
    for (let date = range.from; date <= range.to; date = addDays(date, 1)) {
      const schedule = scheduleFor(schedules, bdr.id, date);
      const scheduled = schedule !== null && schedule.workdays.includes(indiaWeekday(date));
      const scheduledStart =
        scheduled && schedule !== null ? indiaDateTimeISO(date, schedule.start_time) : null;
      const overnight = scheduled && schedule !== null && schedule.end_time <= schedule.start_time;
      const scheduledEnd =
        scheduled && schedule !== null
          ? indiaDateTimeISO(overnight ? addDays(date, 1) : date, schedule.end_time)
          : null;
      const dayStart = indiaStartISO(date);
      const dayEnd = indiaStartISO(addDays(date, 1));
      const windowStart = scheduledStart ?? dayStart;
      const windowEnd = scheduledEnd ?? dayEnd;
      const startMs = new Date(windowStart).getTime();
      const endMs = new Date(windowEnd).getTime();
      const mine = shifts.filter((shift) => {
        if (shift.user_id !== bdr.id) {
          return false;
        }
        const clockIn = new Date(shift.clock_in).getTime();
        const clockOut = shift.clock_out === null ? now : new Date(shift.clock_out).getTime();
        return clockIn < endMs && clockOut > startMs;
      });
      if (!scheduled && mine.length === 0 && (date !== today || schedule !== null)) {
        continue;
      }
      let workedSeconds = 0;
      let breakSeconds = 0;
      let breakCount = 0;
      for (const shift of mine) {
        const totals = shiftTotals(shift, startMs, endMs, now);
        workedSeconds += totals.worked;
        breakSeconds += totals.breaks;
        breakCount += totals.count;
      }
      workedSeconds = Math.max(0, workedSeconds - breakSeconds);
      const sorted = mine.toSorted((a, b) => a.clock_in.localeCompare(b.clock_in));
      const first = sorted[0]?.clock_in ?? null;
      const last = sorted.at(-1)?.clock_out ?? null;
      const lateMinutes =
        first !== null && scheduledStart !== null
          ? Math.max(
              0,
              Math.floor((new Date(first).getTime() - new Date(scheduledStart).getTime()) / 60_000),
            )
          : 0;
      let state: AttendanceState = "No shift assigned";
      if (scheduled) {
        if (first === null) {
          state = now > new Date(scheduledEnd ?? windowEnd).getTime() ? "Absent" : "Not clocked in";
        } else {
          state = lateMinutes > 0 ? "Late" : "On time";
        }
      } else if (schedule !== null && mine.length === 0) {
        state = "Not scheduled";
      }
      rows.push({
        key: `${bdr.id}-${date}`,
        userId: bdr.id,
        name: bdr.full_name,
        accessStatus: bdr.access_status,
        date,
        schedule: scheduled ? schedule : null,
        scheduledStart,
        scheduledEnd,
        firstClockIn: first,
        lastClockOut: last,
        openShift: mine.some((shift) => shift.clock_out === null),
        workedSeconds,
        breakSeconds,
        breakCount,
        lateMinutes,
        state,
        shifts: mine,
      });
      if (date === range.to) {
        break;
      }
    }
  }
  return rows.toSorted((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
}

export function attendanceRange(
  mode: string,
  day: string,
  month: string,
  from: string,
  to: string,
): DateRange {
  if (mode === "month") {
    const anchor = month === "" ? `${indiaDate().slice(0, 7)}-01` : `${month}-01`;
    return {
      from: monthStartFor(anchor),
      to: monthEndFor(anchor),
      fromISO: indiaStartISO(monthStartFor(anchor)),
      toISO: indiaStartISO(addDays(monthEndFor(anchor), 1)),
    };
  }
  if (mode === "custom") {
    return dateRange("custom", from, to);
  }
  return dateRange("day", day, day);
}

function monthStartFor(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

function monthEndFor(date: string): string {
  const start = monthStartFor(date);
  const next = new Date(`${start}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return addDays(
    `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-01`,
    -1,
  );
}

function csvCell(value: string | number): string {
  const text = String(value);
  return `"${(/^\s*[=+@-]/u.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

export function attendanceCsv(rows: Array<AttendanceRow>): string {
  const header = [
    "Date (IST)",
    "BDR",
    "Account",
    "Scheduled start (IST)",
    "Scheduled end (IST)",
    "Clock in (IST)",
    "Clock out (IST)",
    "Attendance",
    "Late minutes",
    "Worked seconds",
    "Break seconds",
    "Break count",
  ];
  const lines = rows.map((row) =>
    [
      row.date,
      row.accessStatus === "deleted" ? `Former user · ${row.name}` : row.name,
      row.accessStatus,
      row.scheduledStart ?? "",
      row.scheduledEnd ?? "",
      row.firstClockIn ?? "",
      row.lastClockOut ?? (row.openShift ? "On shift" : ""),
      row.state,
      row.lateMinutes,
      Math.round(row.workedSeconds),
      Math.round(row.breakSeconds),
      row.breakCount,
    ]
      .map((value) => csvCell(value))
      .join(","),
  );
  return `\uFEFF${[header.map((value) => csvCell(value)).join(","), ...lines].join("\r\n")}`;
}

export function attendanceExportRows(
  rows: Array<AttendanceRow>,
): Array<Record<string, string | number>> {
  return rows.map((row) => ({
    "Date (IST)": row.date,
    BDR: row.accessStatus === "deleted" ? `Former user · ${row.name}` : row.name,
    Account: row.accessStatus,
    "Scheduled start (IST)": row.scheduledStart ?? "",
    "Scheduled end (IST)": row.scheduledEnd ?? "",
    "Clock in (IST)": row.firstClockIn ?? "",
    "Clock out (IST)": row.lastClockOut ?? (row.openShift ? "On shift" : ""),
    Attendance: row.state,
    "Late minutes": row.lateMinutes,
    "Worked seconds": Math.round(row.workedSeconds),
    "Break seconds": Math.round(row.breakSeconds),
    "Break count": row.breakCount,
  }));
}
