import { supabase } from "@/integrations/supabase/client";
import type { Call, Lead } from "@/lib/crm";
import type { Database } from "@/integrations/supabase/types";

type HistoryCall = Call & {
  lead: Pick<Lead, "first_name" | "last_name" | "company" | "job_title"> | null;
};
type SavedReview = Database["public"]["Tables"]["call_reviews"]["Row"];

export async function callHistory(
  after: string | null = null,
  rows: Array<HistoryCall> = [],
): Promise<Array<HistoryCall>> {
  let query = supabase
    .from("calls")
    .select("*, lead:leads(first_name,last_name,company,job_title)")
    .order("id")
    .limit(500);
  if (after !== null) {
    query = query.gt("id", after);
  }
  const { data, error } = await query;
  if (error !== null) {
    throw error;
  }
  const last = data.at(-1);
  if (last === undefined) {
    return rows.toSorted(
      (a, b) => b.started_at.localeCompare(a.started_at) || b.id.localeCompare(a.id),
    );
  }
  rows.push(...data);
  return callHistory(last.id, rows);
}

export async function savedCallReviews(
  after: string | null = null,
  rows: Array<SavedReview> = [],
): Promise<Array<SavedReview>> {
  let query = supabase.from("call_reviews").select("*").order("call_id").limit(500);
  if (after !== null) {
    query = query.gt("call_id", after);
  }
  const { data, error } = await query;
  if (error !== null) {
    throw error;
  }
  const last = data.at(-1);
  if (last === undefined) {
    return rows;
  }
  rows.push(...data);
  return savedCallReviews(last.call_id, rows);
}
