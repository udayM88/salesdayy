import { supabase } from "@/integrations/supabase/client";
import type { ShiftMetricCall } from "@/lib/shift-dashboard";

export async function shiftMetricCalls(
  userId: string,
  from: string,
  to: string,
  after: string | null = null,
  rows: Array<ShiftMetricCall> = [],
): Promise<Array<ShiftMetricCall>> {
  let query = supabase
    .from("calls")
    .select("id,started_at,connected_at,ended_at,connected,talk_seconds,status")
    .eq("user_id", userId)
    .gte("started_at", from)
    .lt("started_at", to)
    .order("id")
    .limit(500);
  if (after !== null) {
    query = query.gt("id", after);
  }
  const { data, error } = await query;
  if (error !== null) {
    throw error;
  }
  rows.push(...data);
  const last = data.at(-1);
  if (last === undefined || data.length < 500) {
    return rows;
  }
  return shiftMetricCalls(userId, from, to, last.id, rows);
}
