import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { supabase } from "@/integrations/supabase/client";
import { buildAttendanceRows } from '@/lib/attendance';
import type { AttendanceRow, ShiftSchedule, ShiftWithBreaks } from '@/lib/attendance';
import type { Profile } from "@/lib/crm";
import type { DateRange } from "@/lib/operations";

async function shiftPage(
  range: DateRange,
  agent: string,
  after: string | null,
  rows: Array<ShiftWithBreaks>,
): Promise<Array<ShiftWithBreaks>> {
  let query = supabase
    .from("shifts")
    .select("*, breaks(*)")
    .lt("clock_in", range.toISO)
    .or(`clock_out.is.null,clock_out.gte.${range.fromISO}`)
    .order("id")
    .limit(500);
  if (agent !== "all") {
    query = query.eq("user_id", agent);
  }
  if (after !== null) {
    query = query.gt("id", after);
  }
  const { data, error } = await query;
  if (error !== null) {
    throw error;
  }
  rows.push(...data);
  const last = data.at(-1);
  if (last === undefined) {
    return rows;
  }
  return shiftPage(range, agent, last.id, rows);
}

async function schedulePage(
  range: DateRange,
  agent: string,
  after: string | null,
  rows: Array<ShiftSchedule>,
): Promise<Array<ShiftSchedule>> {
  let query = supabase
    .from("agent_shift_schedules")
    .select("*")
    .lte("effective_from", range.to)
    .order("id")
    .limit(500);
  if (agent !== "all") {
    query = query.eq("user_id", agent);
  }
  if (after !== null) {
    query = query.gt("id", after);
  }
  const { data, error } = await query;
  if (error !== null) {
    throw error;
  }
  rows.push(...data);
  const last = data.at(-1);
  if (last === undefined) {
    return rows;
  }
  return schedulePage(range, agent, last.id, rows);
}

export function useAttendanceReport(
  bdrs: Array<Profile>,
  range: DateRange,
  agent: string,
  now: Date,
): UseQueryResult<Array<AttendanceRow>> {
  return useQuery({
    queryKey: [
      "attendance-report",
      range.fromISO,
      range.toISO,
      agent,
      now.toISOString().slice(0, 16),
    ],
    refetchInterval: 15_000,
    queryFn: async () => {
      const [shifts, schedules] = await Promise.all([
        shiftPage(range, agent, null, []),
        schedulePage(range, agent, null, []),
      ]);
      return buildAttendanceRows(
        agent === "all" ? bdrs : bdrs.filter((bdr) => bdr.id === agent),
        shifts,
        schedules,
        range,
        now,
      );
    },
  });
}
