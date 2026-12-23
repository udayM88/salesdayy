import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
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
    return (
      <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">
        Loading workspace…
      </div>
    );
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
            <Outlet />
          </main>
        </AppShell>
      </SoftphoneProvider>
    </SipProvider>
  );
}
