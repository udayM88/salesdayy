import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { passwordSchema } from "@/lib/team";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set your password — PulseDial" },
      { name: "description", content: "Set a password from your PulseDial email invitation." },
      { property: "og:title", content: "Set your password — PulseDial" },
      { property: "og:description", content: "Set a password from your PulseDial email invitation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage(): React.JSX.Element {
  const { session, ready } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [linkType, setLinkType] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    setLinkType(hash.get("type") ?? "");
  }, []);

  const validType = linkType === "invite" || linkType === "recovery";
  const valid = validType && ready && session !== null;
  const invalid = !validType || (ready && session === null);

  const updatePassword = async (): Promise<void> => {
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Choose a stronger password.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords don't match.");
      return;
    }
    if (!valid) {
      setError("This invitation link is invalid or has expired.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: updateError } = await supabase.auth.updateUser({ password: parsed.data });
    setBusy(false);
    if (updateError !== null) {
      setError("Your password couldn't be saved. Try again or request a new invitation.");
      return;
    }
    queryClient.clear();
    await navigate({ to: "/", replace: true });
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <div className="w-full max-w-sm rounded-lg border bg-card p-6">
        <span className="mb-4 grid size-10 place-items-center rounded-md bg-primary text-primary-foreground">
          <KeyRound className="size-5" />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">Set your password</h1>
        {linkType === null || (validType && !ready) ? (
          <p className="mt-3 text-sm text-muted-foreground">Checking your email link…</p>
        ) : invalid ? (
          <div className="mt-3 space-y-4">
            <p role="alert" className="text-sm text-destructive">
              This email link is invalid, expired, or has already been used. Ask your admin for a
              new invitation.
            </p>
            <Button variant="outline" className="w-full" asChild>
              <Link to="/">Return to sign in</Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              {linkType === "invite"
                ? "Finish setting up your PulseDial account."
                : "Choose a new password for your PulseDial account."}
            </p>
            <div className="mt-5 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                  }}
                />
                <p className="text-xs text-muted-foreground">At least 10 characters.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(event) => {
                    setConfirmation(event.target.value);
                  }}
                />
              </div>
              {error === null ? null : (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button className="w-full" disabled={busy} onClick={() => void updatePassword()}>
                {busy ? "Saving password…" : "Save password and continue"}
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
