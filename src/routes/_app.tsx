import { createFileRoute, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import type { JSX, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth, useMe } from "@/hooks/use-auth";
import { AppShell } from "@/components/crm/app-shell";
import { SoftphoneProvider } from "@/components/crm/softphone";
import { ScheduledCalls } from "@/components/crm/scheduled-calls";
import { SipProvider } from "@/components/crm/sip-phone";

export const Route = createFileRoute("/_app")({
  ssr: false,
  component: AppLayout,
});

function AppLayout() {
  const { session, ready } = useAuth();
  const { me, loading } = useMe();
  if (!ready || loading) {
    return <WorkspaceLoading />;
  }
  if (session === null) {
    return <Navigate to="/" />;
  }
  if (me === null) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">
        <div className="space-y-3 text-center">
          <p>
            This workspace requires an active, verified @thesalesbridge.com account. Suspended and
            former users cannot access company data.
          </p>
          <Button onClick={() => void supabase.auth.signOut()}>Sign out</Button>
        </div>
      </div>
    );
  }
  return (
    <SipProvider key={me.profile.id} userId={me.profile.id}>
      <SoftphoneProvider>
        {me.role === "bdr" ? <ScheduledCalls userId={me.profile.id} /> : null}
        <AppShell me={me}>
          <main className="crm-main mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
            <RouteStage>
              <Outlet />
            </RouteStage>
          </main>
        </AppShell>
      </SoftphoneProvider>
    </SipProvider>
  );
}

function RouteStage({ children }: { children: ReactNode }): JSX.Element {
  const location = useLocation();
  return (
    <div key={location.pathname} className="route-stage">
      {children}
    </div>
  );
}

function WorkspaceLoading(): JSX.Element {
  return (
    <div className="workspace-loading min-h-screen px-4 py-6 sm:px-6 lg:px-8" role="status" aria-label="Loading workspace">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[1500px] flex-col gap-6">
        <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card/80 px-5 py-4 shadow-sm">
          <div className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
            <LoaderCircle className="size-5 animate-spin" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold">Loading workspace</p>
            <p className="text-xs text-muted-foreground">Preparing your calling console…</p>
          </div>
        </div>
        <div className="grid flex-1 gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <Skeleton className="hidden min-h-[28rem] rounded-2xl lg:block" />
          <div className="space-y-4">
            <Skeleton className="h-28 rounded-2xl" />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-32 rounded-2xl" />)}
            </div>
            <Skeleton className="h-72 rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
