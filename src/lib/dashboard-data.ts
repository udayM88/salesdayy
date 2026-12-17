import { z } from "zod";
import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { supabase } from "@/integrations/supabase/client";
import type { DateRange } from "@/lib/operations";
import type { DashboardRole } from "@/lib/dashboard";

const numberValue = z.number();
const agentSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["offline", "available", "on_break", "on_call"]),
  access_status: z.enum(["active", "suspended", "deleted"]),
  calls: numberValue,
  connected: numberValue,
  avg_talk: numberValue,
  meetings: numberValue,
});
const snapshotSchema = z.object({
  calls: z.object({
    total: numberValue,
    connected: numberValue,
    avg_talk: numberValue,
    talk_seconds: numberValue,
    meetings: numberValue,
    dnc_overrides: numberValue,
  }),
  dispositions: z.array(z.object({ name: z.enum(["meeting_booked", "callback_requested", "voicemail", "not_interested", "lead_lost", "dnc"]), value: numberValue })),
  agents: z.array(agentSchema),
  data: z.object({ created: numberValue, untouched: numberValue, assigned: numberValue }),
  callbacks: z.object({
    scheduled: numberValue,
    missed: numberValue,
    completed: numberValue,
    due_soon: numberValue,
  }),
  quality: z.object({
    pending: numberValue,
    approved: numberValue,
    qualified: numberValue,
    disqualified: numberValue,
    delivered: numberValue,
    human_rating: numberValue.nullable(),
  }),
  reviews: z.object({
    ready: numberValue,
    processing: numberValue,
    failed_upload: numberValue,
    failed_analysis: numberValue,
    missing: numberValue,
  }),
  campaigns: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      calls: numberValue,
      connected: numberValue,
      meetings: numberValue,
    }),
  ),
});
export type DashboardSnapshot = z.infer<typeof snapshotSchema>;

const activitySchema = z.object({
  id: z.string(),
  event_type: z.string(),
  occurred_at: z.string(),
  metadata: z.record(z.string(), z.unknown()),
});
export type ActivityItem = z.infer<typeof activitySchema>;

export function useDashboardSnapshot(
  range: DateRange,
  campaign: string,
  agent: string,
): UseQueryResult<DashboardSnapshot> {
  return useQuery({
    queryKey: ["dashboard-snapshot", range.fromISO, range.toISO, campaign, agent],
    refetchInterval: 15_000,
    queryFn: async (): Promise<DashboardSnapshot> => {
      const { data, error } = await supabase.rpc("dashboard_snapshot_filtered", {
        _from: range.fromISO,
        _to: range.toISO,
        _campaign: campaign === "all" ? "" : campaign,
        _agent: agent === "all" ? "" : agent,
      });
      if (error !== null) {
        throw error;
      }
      return snapshotSchema.parse(data);
    },
  });
}

export function useDashboardActivity(
  range: DateRange,
  campaign: string,
  agent: string,
): UseQueryResult<Array<ActivityItem>> {
  return useQuery({
    queryKey: ["dashboard-activity", range.fromISO, range.toISO, campaign, agent],
    refetchInterval: 15_000,
    queryFn: async (): Promise<Array<ActivityItem>> => {
      let query = supabase
        .from("agent_activity_events")
        .select("id,event_type,occurred_at,metadata")
        .gte("occurred_at", range.fromISO)
        .lt("occurred_at", range.toISO)
        .order("occurred_at", { ascending: false })
        .limit(30);
      if (campaign !== "all") {
        query = query.eq("campaign_id", campaign);
      }
      if (agent !== "all") {
        query = query.eq("user_id", agent);
      }
      const { data, error } = await query;
      if (error !== null) {
        throw error;
      }
      return z.array(activitySchema).parse(data);
    },
  });
}

export function activityLabel(item: ActivityItem): string {
  return item.event_type.replaceAll("_", " ").replaceAll(/\b\w/gu, (letter) => letter.toUpperCase());
}

export function roleForLayout(isAdmin: boolean): DashboardRole {
  return isAdmin ? "admin" : "bdr";
}
