import { useEffect, useRef, useState } from "react";
import type { JSX } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useLeads, useCampaigns } from "@/hooks/use-crm-data";
import { useAttendance, useNow } from "@/hooks/use-attendance";
import { useSoftphone } from "@/components/crm/softphone";
import { useSipPhone } from "@/components/crm/sip-phone";
import { callbackMoment } from "@/lib/touch-tone";
import { fullName } from "@/lib/crm";
import type { Lead } from "@/lib/crm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScheduleCall } from "@/components/crm/schedule-call";

export function ScheduledCalls({ userId }: { userId: string }): JSX.Element | null {
  const now = useNow(250);
  const leads = useLeads();
  const campaigns = useCampaigns();
  const phone = useSoftphone();
  const sip = useSipPhone();
  const { attendance, loading } = useAttendance(userId);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const processing = useRef(new Set<string>());
  const observed = useRef(new Set<string>());
  const [pausedReminder, setPausedReminder] = useState<string | null>(null);
  const latest = useRef({ phone, sip, attendance });
  latest.current = { phone, sip, attendance };
  const scheduled = (leads.data ?? [])
    .filter(
      (lead) =>
        lead.assigned_to === userId &&
        lead.callback_at !== null &&
        ["scheduled", "claimed"].includes(lead.callback_state),
    )
    .toSorted((a, b) => (a.callback_at ?? "").localeCompare(b.callback_at ?? ""));
  const reminder =
    scheduled.find(
      (lead) =>
        lead.callback_state === "scheduled" &&
        lead.callback_at !== null &&
        callbackMoment(lead.callback_at, now) === "countdown",
    ) ?? null;

  const changeState = async (lead: Lead, state: string, reason: string): Promise<void> => {
    const { error } = await supabase
      .from("leads")
      .update({ callback_state: state, callback_reason: reason })
      .eq("id", lead.id)
      .eq("callback_at", lead.callback_at ?? "")
      .eq("callback_state", lead.callback_state);
    if (error !== null) {
      throw error;
    }
    await qc.invalidateQueries({ queryKey: ["leads"] });
  };
  const attempt = async (lead: Lead): Promise<void> => {
    if (lead.callback_at === null || processing.current.has(lead.id)) {
      return;
    }
    processing.current.add(lead.id);
    try {
      const current = latest.current;
      const reason = lead.is_dnc
        ? "Do Not Call contact"
        : current.phone.locked
          ? "Another call or wrap-up was in progress"
          : current.attendance.shift === null
            ? "Agent was clocked out"
            : current.attendance.openBreak === null
              ? ["failed", "connecting"].includes(current.sip.status)
                ? "Phone line was not ready"
                : null
              : "Agent was on break";
      if (reason !== null) {
        await changeState(lead, "missed", reason);
        return;
      }
      const { data: claimed, error } = await supabase.rpc("claim_callback", {
        _lead_id: lead.id,
        _expected_at: lead.callback_at,
      });
      if (error !== null || !claimed) {
        return;
      }
      current.phone.selectCampaign(lead.campaign_id);
      await navigate({ to: "/dialer" });
      const started = await current.phone.dialContact({ ...lead, callback_state: "claimed" });
      if (!started) {
        await supabase
          .from("leads")
          .update({
            callback_state: "missed",
            callback_reason: "Automatic call could not start. Check your line and retry.",
          })
          .eq("id", lead.id)
          .eq("callback_at", lead.callback_at);
      }
      await qc.invalidateQueries({ queryKey: ["leads"] });
    } catch {
      toast.error("Scheduled call could not be updated. Check your connection and retry.");
    } finally {
      processing.current.delete(lead.id);
    }
  };

  useEffect(() => {
    const channel = supabase
      .channel(`callbacks-${userId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "leads", filter: `assigned_to=eq.${userId}` },
        () => {
          void qc.invalidateQueries({ queryKey: ["leads"] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, qc]);
  useEffect(() => {
    if (loading || leads.isPending) {
      return;
    }
    for (const lead of scheduled) {
      if (lead.callback_at === null || processing.current.has(lead.id)) {
        continue;
      }
      const moment = callbackMoment(lead.callback_at, now);
      if (moment === "waiting" || moment === "countdown") {
        observed.current.add(`${lead.id}:${lead.callback_at}`);
      }
      if (
        lead.callback_state === "scheduled" &&
        moment === "due" &&
        `${lead.id}:${lead.callback_at}` !== pausedReminder &&
        observed.current.has(`${lead.id}:${lead.callback_at}`)
      ) {
        void attempt(lead);
      } else if (lead.callback_state === "scheduled" && (moment === "missed" || moment === "due")) {
        processing.current.add(lead.id);
        void changeState(
          lead,
          "missed",
          "Scheduled time passed while the app was closed or unavailable",
        )
          .catch(() => {
            toast.error("Could not update this missed callback.");
          })
          .finally(() => {
            processing.current.delete(lead.id);
          });
      } else if (
        lead.callback_state === "claimed" &&
        now - new Date(lead.callback_claimed_at ?? lead.callback_at).getTime() > 60_000 &&
        !phone.locked
      ) {
        processing.current.add(lead.id);
        void changeState(lead, "missed", "The previous automatic call attempt was interrupted")
          .catch(() => {
            toast.error("Could not update this missed callback.");
          })
          .finally(() => {
            processing.current.delete(lead.id);
          });
      }
    }
  });
  if (reminder === null) {
    return null;
  }
  return (
    <Dialog open>
      <DialogContent
        onEscapeKeyDown={(event) => {
          event.preventDefault();
        }}
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            Scheduled call in{" "}
            {Math.max(0, Math.ceil((new Date(reminder.callback_at ?? "").getTime() - now) / 1000))}{" "}
            seconds
          </DialogTitle>
        </DialogHeader>
        <p>
          {fullName(reminder)} · {reminder.phone}
        </p>
        <p className="text-sm text-muted-foreground">
          Campaign:{" "}
          {campaigns.data?.find((campaign) => campaign.id === reminder.campaign_id)?.name ??
            "Scheduled campaign"}
          . Your scheduled campaign will open automatically. Stay clocked in with your line ready;
          otherwise the call is marked missed.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              void attempt(reminder);
            }}
          >
            Call now
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              void changeState(reminder, "cancelled", "Cancelled by agent").catch(() => {
                toast.error("Could not cancel the callback.");
              });
            }}
          >
            Cancel scheduled call
          </Button>
          <ScheduleCall
            lead={reminder}
            label="Reschedule"
            onEditing={(editing) => {
              setPausedReminder(editing ? `${reminder.id}:${reminder.callback_at}` : null);
            }}
          />
          {pausedReminder === `${reminder.id}:${reminder.callback_at}` ? (
            <Button
              variant="ghost"
              onClick={() => {
                setPausedReminder(null);
              }}
            >
              Resume countdown
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
