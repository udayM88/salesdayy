import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { REALTIME_SUBSCRIBE_STATES } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { CampaignResource } from "@/lib/campaign-resources";

const EVENT = "campaign_resources_changed";

export function useCampaignResources(
  campaignId: string | null,
): UseQueryResult<Array<CampaignResource>> {
  const queryClient = useQueryClient();
  const queryKey = ["campaign-resources", campaignId];
  const wasSubscribed = useRef(false);

  useEffect(() => {
    wasSubscribed.current = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    if (campaignId !== null) {
      const key = ["campaign-resources", campaignId];
      const refresh = (): void => {
        void queryClient.invalidateQueries({ queryKey: key });
      };
      channel = supabase
        .channel(`campaign-resources:${campaignId}`, { config: { private: true } })
        .on("broadcast", { event: EVENT }, refresh)
        .subscribe((status) => {
          if (status !== REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) {
            return;
          }
          if (wasSubscribed.current) {
            refresh();
          } else {
            wasSubscribed.current = true;
            const state = queryClient.getQueryState(key);
            if (
              state !== undefined &&
              state.fetchStatus !== "fetching" &&
              Date.now() - state.dataUpdatedAt > 10_000
            ) {
              refresh();
            }
          }
        });
    }
    return () => {
      if (channel !== null) {
        void supabase.removeChannel(channel);
      }
    };
  }, [campaignId, queryClient]);

  return useQuery({
    queryKey,
    enabled: campaignId !== null,
    queryFn: async () => {
      if (campaignId === null) {
        return [];
      }
      const { data, error } = await supabase
        .from("campaign_resources")
        .select("*")
        .eq("campaign_id", campaignId)
        .order("kind")
        .order("created_at");
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
}
