import { useEffect, useState } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Headphones, Phone, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, useMe } from "@/hooks/use-auth";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import type { DemoRole } from "@/lib/demo-accounts";
import { ensureDemoWorkspace } from "@/lib/demo.functions";
import { isCompanyEmail } from "@/lib/team";
import { isPreviewHost } from "@/lib/preview-host";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign in — PulseDial" },
      { name: "description", content: "Sign in to the PulseDial CRM and softphone." },
      { property: "og:title", content: "Sign in — PulseDial" },
      { property: "og:description", content: "Lead-gen CRM with an in-browser dialer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignInPage,
});

function SignInPage(): React.JSX.Element {
  const { session, ready } = useAuth();
  const { me, loading } = useMe();
  const qc = useQueryClient();
  const seed = useServerFn(ensureDemoWorkspace);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    setPreview(isPreviewHost(window.location.hostname));
  }, []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (ready && session !== null && !loading && me !== null) {
    return <Navigate to={me.role === "admin" ? "/dashboard" : "/dialer"} />;
  }

  const signIn = async (e: string, p: string, key: string): Promise<void> => {
    if (key === "form" && !isCompanyEmail(e)) {
      setError("Use a @thesalesbridge.com work email.");
      return;
    }
    setBusy(key);
    setError(null);
    qc.clear();
    const { data: signedIn, error: err } = await supabase.auth.signInWithPassword({
      email: e.trim().toLowerCase(),
      password: p,
    });
    if (err !== null) {
      setError("That email and password don't match an account.");
    }
    if (err === null && signedIn.user !== null) {
      const { data: allowed, error: accessError } = await supabase.rpc("has_workspace_access", {
        _user_id: signedIn.user.id,
      });
      if (accessError !== null || !allowed) {
        await supabase.auth.signOut();
        qc.clear();
        setError(
          "This account cannot access the workspace. It may be suspended, removed, or missing a verified @thesalesbridge.com email.",
        );
      }
    }
    setBusy(null);
  };

  const demo = async (role: DemoRole): Promise<void> => {
    setBusy(role);
    setError(null);
    try {
      await seed();
    } catch {
      setBusy(null);
      setError("Couldn't prepare the demo workspace. Try again.");
      return;
    }
    const acct = DEMO_ACCOUNTS[role];
    await signIn(acct.email, acct.password, role);
  };

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <Phone className="size-4" />
          </span>
          <span className="text-lg font-semibold text-sidebar-accent-foreground">PulseDial</span>
        </div>
        <div className="space-y-3">
          <h2 className="text-3xl font-semibold leading-tight text-sidebar-accent-foreground">
            Every dial logged.
            <br />
            Every prospect verified.
          </h2>
          <p className="max-w-sm text-sm opacity-80">
            Campaign batches, a browser softphone with required call wrap-up, shift tracking and
            live supervision in one console.
          </p>
        </div>
        <p className="text-xs opacity-60">Lead-generation operations console</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
            <p className="text-sm text-muted-foreground">
              Use your @thesalesbridge.com work account.
            </p>
          </div>
          <form
            className="space-y-3"
            onSubmit={(ev) => {
              ev.preventDefault();
              void signIn(email, password, "form");
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(ev) => {
                  setEmail(ev.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(ev) => {
                  setPassword(ev.target.value);
                }}
              />
            </div>
            {error === null ? null : <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy !== null}>
              {busy === "form" ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          {preview ? (
            <div className="space-y-2">
              <p className="text-center text-xs uppercase tracking-wide text-muted-foreground">
                Preview demo logins
              </p>
              <Button
                variant="outline"
                className="w-full justify-start"
                disabled={busy !== null}
                onClick={() => {
                  void demo("admin");
                }}
              >
                <ShieldCheck className="size-4" />
                {busy === "admin" ? "Preparing workspace…" : `Admin — ${DEMO_ACCOUNTS.admin.name}`}
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                disabled={busy !== null}
                onClick={() => {
                  void demo("bdr");
                }}
              >
                <Headphones className="size-4" />
                {busy === "bdr" ? "Preparing workspace…" : `BDR — ${DEMO_ACCOUNTS.bdr.name}`}
              </Button>
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Accounts are invitation-only. Your admin can invite you from Team.
          </p>
        </div>
      </div>
    </div>
  );
}
