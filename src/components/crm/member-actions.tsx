import { useState } from 'react';
import type { JSX } from 'react';
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { setMemberAccess } from "@/lib/team.functions";
import { useBdrs } from "@/hooks/use-crm-data";
import { useMe } from "@/hooks/use-auth";
import type { AppRole, Profile } from "@/lib/crm";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type TeamMember = Profile & { role: AppRole };

export function MemberActions({ member }: { member: TeamMember }): JSX.Element {
  const { me } = useMe();
  const qc = useQueryClient();
  const change = useServerFn(setMemberAccess);
  const bdrs = useBdrs();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reassignTo, setReassignTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const protectedMember =
    member.role === "super_admin" ||
    member.id === me?.profile.id ||
    member.access_status === "deleted";
  const manageable = !protectedMember && (member.role === "bdr" || me?.isSuperAdmin === true);
  const assigned = useQuery({
    queryKey: ["member-assigned-count", member.id],
    enabled: deleteOpen,
    queryFn: async () => {
      const { count, error: countError } = await supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("assigned_to", member.id);
      if (countError !== null) {
        throw countError;
      }
      return count ?? 0;
    },
  });
  const mutation = useMutation({
    mutationFn: change,
    onSuccess: async () => {
      toast.success(
        member.access_status === "suspended"
          ? `${member.full_name} is active again.`
          : `Access updated for ${member.full_name}.`,
      );
      setDeleteOpen(false);
      setReassignTo("");
      setError(null);
      await qc.invalidateQueries({ queryKey: ["team-members"] });
      await qc.invalidateQueries({ queryKey: ["team"] });
      await qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (actionError) =>{ 
      setError(actionError instanceof Error ? actionError.message : "Access could not be updated."); },
  });
  if (!manageable) {
    return (
      <span className="text-xs text-muted-foreground">
        {member.access_status === "deleted" ? "History retained" : "Protected"}
      </span>
    );
  }
  const suspend = (): void => {
    setError(null);
    mutation.mutate({
      data: {
        userId: member.id,
        status: member.access_status === "suspended" ? "active" : "suspended",
        reassignTo: "",
      },
    });
  };
  return (
    <div className="flex flex-wrap gap-1">
      <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={suspend}>
        {member.access_status === "suspended" ? "Reactivate" : "Suspend"}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={mutation.isPending}
        onClick={() =>{  setDeleteOpen(true); }}
      >
        Delete
      </Button>
      {error === null ? null : (
        <p role="alert" className="w-full text-xs text-destructive">
          {error}
        </p>
      )}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {member.full_name}’s access?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Their calls, recordings, attendance and quality history will remain under “Former user ·{" "}
            {member.full_name}”. This cannot be undone.
          </p>
          {assigned.isPending ? (
            <p className="text-sm">Checking assigned contacts…</p>
          ) : assigned.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Assigned contacts could not be checked.
            </p>
          ) : (
            <>
              <p className="text-sm">{assigned.data} assigned contacts need a new queue.</p>
              <Select value={reassignTo} onValueChange={setReassignTo}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose reassignment" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Leave contacts unassigned</SelectItem>
                  {(bdrs.data ?? [])
                    .filter((bdr) => bdr.id !== member.id && bdr.access_status === "active")
                    .map((bdr) => (
                      <SelectItem key={bdr.id} value={bdr.id}>
                        Reassign to {bdr.full_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </>
          )}
          {error === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() =>{  setDeleteOpen(false); }}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reassignTo === "" || mutation.isPending || assigned.isPending}
              onClick={() =>{ 
                mutation.mutate({ data: { userId: member.id, status: "deleted", reassignTo } }); }
              }
            >
              {mutation.isPending ? "Removing…" : "Remove access & keep history"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
