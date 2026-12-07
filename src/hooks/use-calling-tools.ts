import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
export type VoicemailTemplate = Database["public"]["Tables"]["voicemail_templates"]["Row"];
export type Battlecard = Database["public"]["Tables"]["battlecards"]["Row"];
export function useVoicemails(): UseQueryResult<Array<VoicemailTemplate>> {
  return useQuery({
    queryKey: ["voicemail-templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("voicemail_templates")
        .select("*")
        .order("created_at", { ascending: false });
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
}
export function useBattlecards(): UseQueryResult<Array<Battlecard>> {
  return useQuery({
    queryKey: ["battlecards"],
    queryFn: async () => {
      const { data, error } = await supabase.from("battlecards").select("*").order("created_at");
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
}
