import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type QualityReview = Database["public"]["Tables"]["lead_quality_reviews"]["Row"] & {
  lead: { id: string; campaign_id: string; first_name: string; last_name: string; company: string } | null;
};

async function qualityPage(after: string | null, rows: Array<QualityReview>): Promise<Array<QualityReview>> {
  let query = supabase.from("lead_quality_reviews").select("*, lead:leads(id,campaign_id,first_name,last_name,company)").order("id").limit(500);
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
  return qualityPage(last.id, rows);
}

export function allQualityReviews(): Promise<Array<QualityReview>> {
  return qualityPage(null, []);
}

export function qualityViewMatches(view: string, status: string): boolean {
  if (view === "review") {
    return status === "pending" || status === "returned";
  }
  return view === status;
}
