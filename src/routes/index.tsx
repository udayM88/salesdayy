import { useEffect, useState } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import copy from "copy-to-clipboard";
import { toast } from "sonner";
import { ChevronDown, Copy, Eye, EyeOff, Headphones, Phone, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toggle } from "@/components/ui/toggle";
import { useAuth, useMe } from "@/hooks/use-auth";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import type { DemoRole } from "@/lib/demo-accounts";
import { ensureDemoWorkspace } from "@/lib/demo.functions";
import { isCompanyEmail } from "@/lib/team";
import { isPreviewHost } from "@/lib/preview-host";

const DEMO_ROLES: Array<DemoRole> = ["admin", "bdr"];

async function copyCredential(value: string, label: string): Promise<void> {
  try {
    const copied = await copy(value);
    if (copied) {
      toast.success(`${label} copied.`);
      return;
    }
  } catch {
    toast.error("Copy failed. Select the credential text and copy it manually.");
    return;
  }
  toast.error("Copy failed. Select the credential text and copy it manually.");
}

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
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (ready && session !== null && !loading && me !== null) {
    return <Navigate to={me.role === "admin" ? "/dashboard" : "/dialer"} />;
  }

  const signIn = async (e: string, p: string, key: string): Promise<void> => {
    const demoRole = preview
      ? DEMO_ROLES.find((role) => DEMO_ACCOUNTS[role].email === e.trim().toLowerCase())
      : undefined;
    if (key === "form" && !isCompanyEmail(e) && demoRole === undefined) {
      setError("Use a @thesalesbridge.com work email.");
      return;
    }
    setBusy(key);
    setError(null);
    try {
      qc.clear();
      let result = await supabase.auth.signInWithPassword({
        email: e.trim().toLowerCase(),
        password: p,
      });
      if (
        result.error !== null &&
        result.error.status === 400 &&
        demoRole !== undefined &&
        p === DEMO_ACCOUNTS[demoRole].password
      ) {
        try {
          await seed();
        } catch {
          setError("This demo account is not ready here. Ask the workspace owner to prepare it.");
          return;
        }
        result = await supabase.auth.signInWithPassword({
          email: e.trim().toLowerCase(),
          password: p,
        });
      }
      if (result.error !== null) {
        setError("That email and password don't match an account.");
        return;
      }
      if (result.data.user !== null) {
        const { data: allowed, error: accessError } = await supabase.rpc("has_workspace_access", {
          _user_id: result.data.user.id,
        });
        if (accessError !== null || !allowed) {
          await supabase.auth.signOut();
          qc.clear();
          setError(
            demoRole === undefined
              ? "This account cannot access the workspace. It may be suspended, removed, or missing a verified @thesalesbridge.com email."
              : "Preview demo access is disabled. Ask the workspace owner to enable it from Team.",
          );
        }
      }
    } catch {
      setError("Couldn't reach the workspace. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const demo = async (role: DemoRole): Promise<void> => {
    const acct = DEMO_ACCOUNTS[role];
    await signIn(acct.email, acct.password, role);
  };

  return (
    <div className="login-page grid min-h-dvh bg-white lg:h-dvh lg:overflow-hidden lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
      <aside className="hidden min-h-0 min-w-0 items-center justify-center bg-white p-6 lg:flex lg:h-dvh">
        <div className="login-visual relative flex flex-col justify-between text-foreground">
          <img
            src="/login-sales-desk-square.png"
            alt=""
            width={1254}
            height={1254}
            fetchPriority="high"
            className="login-visual-image absolute inset-0 size-full object-contain object-center"
          />
          <div className="login-visual-brand relative z-10 flex w-fit items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-lg">
              <Phone className="size-5" strokeWidth={2.2} />
            </span>
            <span className="text-xl font-bold tracking-[-0.04em] text-foreground">PulseDial</span>
          </div>
          <div className="login-visual-copy relative z-10 max-w-xl">
            <h2 className="text-3xl font-semibold leading-[1.12] tracking-[-0.055em] text-foreground xl:text-4xl">
              From first dial to final follow-up.
            </h2>
            <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground">
              Open your queue, verify the prospect, and log each outcome in one focused workspace.
            </p>
          </div>
        </div>
      </aside>
      <main className="flex min-h-dvh min-w-0 flex-col bg-white px-6 py-8 sm:px-10 lg:h-dvh lg:min-h-0 lg:overflow-y-auto lg:px-12 xl:px-20">
        <div className="flex items-center gap-2.5 lg:hidden">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Phone className="size-4" />
          </span>
          <span className="text-lg font-bold tracking-[-0.04em]">PulseDial</span>
        </div>
        <div className="flex flex-1 flex-col py-8 sm:py-10">
          <div className="m-auto w-full max-w-[420px] shrink-0">
            <div className="mb-9">
              <h1 className="text-3xl font-semibold tracking-[-0.055em] text-foreground sm:text-4xl">
                Welcome back
              </h1>
              <p className="mt-3 text-[15px] leading-6 text-muted-foreground">
                Sign in with your Sales Bridge work account.
              </p>
            </div>
            <form
              className="space-y-5"
              onSubmit={(ev) => {
                ev.preventDefault();
                void signIn(email, password, "form");
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-semibold">
                  Work email
                </Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@thesalesbridge.com"
                  required
                  className="h-12 rounded-xl bg-card px-4 text-[15px] shadow-none"
                  value={email}
                  onChange={(ev) => {
                    setEmail(ev.target.value);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm font-semibold">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    required
                    className="h-12 rounded-xl bg-card px-4 pr-12 text-[15px] shadow-none"
                    value={password}
                    onChange={(ev) => {
                      setPassword(ev.target.value);
                    }}
                  />
                  <Toggle
                    type="button"
                    pressed={showPassword}
                    onPressedChange={setShowPassword}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-controls="password"
                    className="absolute right-1 top-1/2 size-10 -translate-y-1/2 rounded-lg text-muted-foreground hover:text-foreground data-[state=on]:bg-transparent data-[state=on]:text-foreground"
                  >
                    {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Toggle>
                </div>
              </div>
              {error === null ? null : (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                className="mt-1 h-12 w-full rounded-xl text-[15px] font-semibold"
                disabled={busy !== null}
              >
                {busy === "form" ? "Signing in…" : "Sign in"}
              </Button>
            </form>
            {preview ? (
              <Collapsible defaultOpen className="mt-8 border-t border-border pt-5">
                <CollapsibleTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    className="group h-9 w-full justify-between px-0 text-sm font-medium text-muted-foreground hover:bg-transparent hover:text-foreground"
                  >
                    Explore the preview workspace
                    <ChevronDown
                      className="transition-transform group-data-[state=open]:rotate-180"
                      aria-hidden="true"
                    />
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-3 pt-3">
                  <p className="text-xs leading-5 text-muted-foreground">
                    Copy these into the form above, or use one-click sign in.
                  </p>
                  {DEMO_ROLES.map((role) => {
                    const account = DEMO_ACCOUNTS[role];
                    const roleName = role === "admin" ? "Admin" : "BDR";
                    return (
                      <div key={role} className="rounded-xl border bg-card p-4">
                        <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                          {role === "admin" ? (
                            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                          ) : (
                            <Headphones className="size-4 text-primary" aria-hidden="true" />
                          )}
                          {roleName} — {account.name}
                        </div>
                        <div className="space-y-2">
                          <div className="flex min-w-0 items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs text-muted-foreground">Email</p>
                              <code className="block break-all text-xs">{account.email}</code>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Copy ${roleName} email`}
                              className="shrink-0"
                              onClick={() => {
                                void copyCredential(account.email, `${roleName} email`);
                              }}
                            >
                              <Copy className="size-4" aria-hidden="true" /> Copy
                            </Button>
                          </div>
                          <div className="flex min-w-0 items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs text-muted-foreground">Password</p>
                              <code className="block break-all text-xs">{account.password}</code>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Copy ${roleName} password`}
                              className="shrink-0"
                              onClick={() => {
                                void copyCredential(account.password, `${roleName} password`);
                              }}
                            >
                              <Copy className="size-4" aria-hidden="true" /> Copy
                            </Button>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          className="mt-3 h-10 w-full rounded-lg"
                          disabled={busy !== null}
                          onClick={() => {
                            void demo(role);
                          }}
                        >
                          {busy === role ? "Preparing workspace…" : `Sign in as ${roleName}`}
                        </Button>
                      </div>
                    );
                  })}
                </CollapsibleContent>
              </Collapsible>
            ) : null}
            <p className="mt-8 text-sm leading-6 text-muted-foreground">
              Need access? Ask your admin for an invitation from Team.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
