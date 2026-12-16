import { createContext, useContext, useEffect, useState } from "react";
import type { JSX, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole, Profile } from "@/lib/crm";

type AuthState = { session: Session | null; ready: boolean };
const AuthContext = createContext<AuthState>({ session: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }): JSX.Element {
  const [state, setState] = useState<AuthState>({ session: null, ready: false });
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, ready: true });
    });
    void supabase.auth.getSession().then(({ data: d }) => {
      setState({ session: d.session, ready: true });
      return d;
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, []);
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

export type Me = { profile: Profile; role: AppRole; isSuperAdmin?: boolean };

export type MeState = { me: Me | null; loading: boolean };

export function useMe(): MeState {
  const { session, ready } = useAuth();
  const userId = session?.user.id ?? null;
  const query = useQuery({
    queryKey: ["me", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<Me | null> => {
      if (userId === null) {
        return null;
      }
      const [{ data: profile }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userId),
      ]);
      if (profile === null) {
        return null;
      }
      const isSuperAdmin = (roles ?? []).some((r) => r.role === "super_admin");
      const isAdmin = isSuperAdmin || (roles ?? []).some((r) => r.role === "admin");
      return { profile, role: isAdmin ? "admin" : "bdr", isSuperAdmin };
    },
  });
  return { me: query.data ?? null, loading: !ready || (userId !== null && query.isPending) };
}
