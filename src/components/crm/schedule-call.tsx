import { useState } from "react";
import type { JSX } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Lead } from "@/lib/crm";
import { fullName } from "@/lib/crm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ScheduleCall({
  lead,
  label = "Schedule call",
  onEditing,
}: {
  lead: Lead;
  label?: string;
  onEditing?: (editing: boolean) => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();
  const save = async (): Promise<void> => {
    const stamp = new Date(date).getTime();
    if (!Number.isFinite(stamp) || stamp <= Date.now()) {
      setError("Choose a future date and time.");
      return;
    }
    if (lead.is_dnc) {
      setError("Do Not Call contacts cannot be auto-dialed.");
      return;
    }
    setBusy(true);
    const { error: saveError } = await supabase
      .from("leads")
      .update({
        callback_at: new Date(stamp).toISOString(),
        callback_state: "scheduled",
        callback_reason: "",
        callback_claimed_at: null,
      })
      .eq("id", lead.id);
    setBusy(false);
    if (saveError !== null) {
      setError("Schedule could not be saved. Please retry.");
      return;
    }
    await qc.invalidateQueries({ queryKey: ["leads"] });
    setOpen(false);
    onEditing?.(false);
    toast.success("Call scheduled. Keep the app open and your line ready for automatic dialing.");
  };
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={lead.is_dnc || lead.phone.trim() === "" || lead.callback_state === "claimed"}
        onClick={() => {
          setOpen(true);
          onEditing?.(true);
          setError(null);
        }}
      >
        {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) {
            setOpen(value);
            onEditing?.(value);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule call · {fullName(lead)}</DialogTitle>
          </DialogHeader>
          <p className="text-sm">{lead.phone} · This contact’s campaign is used automatically.</p>
          <Label htmlFor={`schedule-${lead.id}`}>Call date and time</Label>
          <Input
            id={`schedule-${lead.id}`}
            type="datetime-local"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
            }}
          />
          <p className="text-xs text-muted-foreground">
            Your local time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}. A reminder
            appears 30 seconds before dialing. If you’re unavailable or the app is closed, it is
            marked missed, not dialed later.
          </p>
          {error === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            disabled={busy}
            onClick={() => {
              void save();
            }}
          >
            {busy ? "Saving…" : "Save scheduled call"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
