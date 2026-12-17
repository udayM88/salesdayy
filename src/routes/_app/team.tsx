import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Mail, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AdminOnly, PageHeader } from "@/components/crm/page-bits";
import { MemberActions } from "@/components/crm/member-actions";
import { ShiftSchedule } from "@/components/crm/shift-schedule";
import { useMe } from "@/hooks/use-auth";
import { inviteTeamMember } from "@/lib/team.functions";
import { inviteSchema } from "@/lib/team";
import type { AppRole } from "@/lib/crm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_app/team")({
  head: () => ({
    meta: [
      { title: "Team — PulseDial" },
      { name: "description", content: "Invite CRM users and review their roles and status." },
      { property: "og:title", content: "Team — PulseDial" },
      {
        property: "og:description",
        content: "Invite CRM users and review their roles and status.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TeamPage,
});

function TeamPage(): React.JSX.Element {
  const { me } = useMe();
  const queryClient = useQueryClient();
  const invite = useServerFn(inviteTeamMember);
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("Sales Executive");
  const [role, setRole] = useState<AppRole>("bdr");
  const [error, setError] = useState<string | null>(null);

  const members = useQuery({
    queryKey: ["team-members"],
    enabled: me?.role === "admin",
    queryFn: async () => {
      const [{ data: profiles, error: profileError }, { data: roles, error: roleError }] =
        await Promise.all([
          supabase.from("profiles").select("*").order("created_at"),
          supabase.from("user_roles").select("user_id, role"),
        ]);
      if (profileError !== null) {
        throw profileError;
      }
      if (roleError !== null) {
        throw roleError;
      }
      const roleByUser = new Map<string, AppRole>();
      for (const item of roles) {
        const previous = roleByUser.get(item.user_id);
        if (previous !== "super_admin" && (previous !== "admin" || item.role === "super_admin")) {
          roleByUser.set(item.user_id, item.role);
        }
      }
      return profiles.map((profile) =>
        Object.assign(profile, { role: roleByUser.get(profile.id) ?? "bdr" }),
      );
    },
  });

  const invitation = useMutation({
    mutationFn: invite,
    onSuccess: async (result) => {
      setOpen(false);
      setFullName("");
      setEmail("");
      setTitle("Sales Executive");
      setRole("bdr");
      setError(null);
      toast.success(`Invitation sent to ${result.email}.`);
      await queryClient.invalidateQueries({ queryKey: ["team-members"] });
      await queryClient.invalidateQueries({ queryKey: ["team"] });
    },
    onError: (inviteError) => {
      setError(
        inviteError instanceof Error
          ? inviteError.message
          : "Couldn't send the invitation. Try again.",
      );
    },
  });

  if (me?.role !== "admin") {
    return <AdminOnly />;
  }

  const submit = (): void => {
    setError(null);
    const parsed = inviteSchema.safeParse({ fullName, email, title, role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the invitation details.");
      return;
    }
    invitation.mutate({ data: parsed.data });
  };

  return (
    <section>
      <PageHeader
        title="Team"
        subtitle="Invite users, manage access and assign BDR shift timings in India time."
        actions={
          <Button
            onClick={() => {
              setError(null);
              setOpen(true);
            }}
          >
            <UserPlus className="size-4" /> Invite user
          </Button>
        }
      />
      {members.isPending ? (
        <p className="text-sm text-muted-foreground">Loading team…</p>
      ) : members.isError ? (
        <div>
          <p role="alert" className="text-sm text-destructive">
            The team list couldn't be loaded.
          </p>
          <Button className="mt-3" variant="outline" onClick={() => void members.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Job title</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Presence</th>
                <th className="px-4 py-3 font-medium">Access</th>
                <th className="px-4 py-3 font-medium">Added</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(members.data ?? []).map((member) => (
                <tr key={member.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">
                      {member.access_status === "deleted"
                        ? `Former user · ${member.full_name}`
                        : member.full_name}
                    </p>
                    <p className="text-xs text-muted-foreground">{member.email}</p>
                  </td>
                  <td className="px-4 py-3">{member.title}</td>
                  <td className="px-4 py-3">
                    <Badge variant={member.role === "admin" ? "default" : "secondary"}>
                      {member.role === "super_admin"
                        ? "Super Admin"
                        : member.role === "admin"
                          ? "Admin"
                          : "BDR"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 capitalize">{member.status.replaceAll("_", " ")}</td>
                  <td className="px-4 py-3 capitalize">
                    {member.access_status === "deleted" ? "Former user" : member.access_status}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(member.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex min-w-56 flex-wrap gap-1">
                      {member.role === "bdr" && member.access_status !== "deleted" ? (
                        <ShiftSchedule userId={member.id} name={member.full_name} />
                      ) : null}
                      <MemberActions member={member} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {me.isSuperAdmin === true ? <DemoAccessControl /> : null}
      <p className="mt-4 text-sm text-muted-foreground">
        Uday's verified work account is automatically assigned the protected Super Admin role.
      </p>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!invitation.isPending) {
            setOpen(next);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite a team member</DialogTitle>
          </DialogHeader>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <Mail className="mt-0.5 size-4 shrink-0" />
            They'll receive an email invitation to set their own password. No password is shared.
          </p>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="invite-name">Full name</Label>
              <Input
                id="invite-name"
                autoComplete="name"
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Work email</Label>
              <Input
                id="invite-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-title">Job title</Label>
              <Input
                id="invite-title"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-role">CRM role</Label>
              <Select
                value={role}
                onValueChange={(value) => {
                  setRole(value === "admin" ? "admin" : "bdr");
                }}
              >
                <SelectTrigger id="invite-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bdr">BDR · Sales Executive</SelectItem>
                  {me.isSuperAdmin === true ||
                  email.trim().toLowerCase() === "uday@thesalesbridge.com" ? (
                    <SelectItem value="admin">Admin · Operations Director</SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
            </div>
            {error === null ? null : (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button disabled={invitation.isPending} onClick={submit}>
              {invitation.isPending ? "Sending invitation…" : "Send invitation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function DemoAccessControl(): React.JSX.Element {
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: ["workspace-access-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workspace_access_settings")
        .select("demo_access_enabled")
        .eq("id", true)
        .single();
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });
  const update = useMutation({
    mutationFn: async (enabled: boolean): Promise<void> => {
      const { error } = await supabase.rpc("set_demo_access", { _enabled: enabled });
      if (error !== null) {
        throw error;
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace-access-settings"] });
    },
    onError: () => {
      toast.error("Couldn't change demo access. Try again.");
    },
  });
  return (
    <div className="mt-6 rounded-lg border bg-card p-4">
      <h2 className="font-semibold">Preview demo access</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Preview demos use this same workspace, not an isolated sandbox. Disable them before
        publishing or adding private company data.
      </p>
      {settings.isError ? (
        <Button variant="outline" onClick={() => void settings.refetch()}>
          Retry demo settings
        </Button>
      ) : settings.data === undefined ? (
        <p>Loading demo settings…</p>
      ) : (
        <Button
          className="mt-3"
          variant="outline"
          disabled={update.isPending}
          onClick={() => {
            update.mutate(!settings.data.demo_access_enabled);
          }}
        >
          {settings.data.demo_access_enabled ? "Disable demo access" : "Enable preview demos"}
        </Button>
      )}
    </div>
  );
}
