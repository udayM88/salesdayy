import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Call, Campaign, Lead, Profile } from "@/lib/crm";
import { allContacts } from "@/lib/research";

export function useCampaigns(): UseQueryResult<Array<Campaign>> {
  return useQuery({
    queryKey: ["campaigns"],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("campaigns").select("*").order("created_at");
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
}

export function useLeads(): UseQueryResult<Array<Lead>> {
  return useQuery({
    queryKey: ["leads"],
    staleTime: 10_000,
    queryFn: async () => {
      const data = await allContacts(null);
      return data.toSorted(
        (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
      );
    },
  });
}

// Profiles of everyone with the BDR role (admins only see the full list).
export function useBdrs(): UseQueryResult<Array<Profile>> {
  return useQuery({
    queryKey: ["team"],
    refetchInterval: 5000,
    queryFn: async () => {
      const { data: roles, error } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "bdr");
      if (error !== null) {
        throw error;
      }
      const ids = roles.map((r) => r.user_id);
      if (ids.length === 0) {
        return [];
      }
      const { data, error: pErr } = await supabase
        .from("profiles")
        .select("*")
        .in("id", ids)
        .order("full_name");
      if (pErr !== null) {
        throw pErr;
      }
      return data;
    },
  });
}

export function useCalls(sinceIso: string | null): UseQueryResult<Array<Call>> {
  return useQuery({
    queryKey: ["calls", sinceIso],
    queryFn: async () => {
      let q = supabase.from("calls").select("*").order("started_at", { ascending: false });
      if (sinceIso !== null) {
        q = q.gte("started_at", sinceIso);
      }
      const { data, error } = await q.limit(1000);
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
}

export function startOfToday(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}
