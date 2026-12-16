import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import { useAuth, useMe } from "@/hooks/use-auth";
import { AppShell } from "@/components/crm/app-shell";
import { SoftphoneProvider } from "@/components/crm/softphone";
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
        Your profile isn't set up yet. Sign out and try again.
      </div>
    );
  }
  return (
    <SipProvider key={me.profile.id} userId={me.profile.id}>
      <SoftphoneProvider>
        <AppShell me={me}>
          <main className="p-6">
            <Outlet />
          </main>
        </AppShell>
      </SoftphoneProvider>
    </SipProvider>
  );
}
