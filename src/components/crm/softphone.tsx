import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { JSX, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  BookOpen,
  Cable,
  Delete,
  Ear,
  Grid3x3,
  Headphones,
  ExternalLink,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Save,
  ShieldAlert,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useMe } from "@/hooks/use-auth";
import { useAttendance, useNow } from "@/hooks/use-attendance";
import { playConnectChime, playDtmf, playHangup, playHoldBeep, startRingback } from "@/lib/audio";
import {
  DISPOSITIONS,
  DISPOSITION_LABEL,
  DISPOSITION_TO_STATUS,
  formatDuration,
  fullName,
  wrapUpSchema,
} from "@/lib/crm";
import type { Disposition, Lead, ProspectErrors, ProspectFields } from "@/lib/crm";
import { cn } from "@/lib/utils";
import { InCallAssist } from "@/components/crm/in-call-assist";
import { VoicemailAssist } from "@/components/crm/voicemail-assist";
import { canPreviewVoicemail } from "@/lib/calling-tools";
import { SipConnectionDialog, useSipPhone } from "@/components/crm/sip-phone";
import type { SipCall } from "@/components/crm/sip-phone";
import { sipStatusLabel } from "@/lib/sip";
import { callProgressLocked, dialNumberError, dialProspectErrors } from "@/lib/manual-dial";
import { ManualDialPad } from "@/components/crm/manual-dial-pad";
import { useCampaigns, useLeads } from "@/hooks/use-crm-data";

type Phase = "idle" | "ringing" | "live" | "wrap_up";

type SoftphoneApi = {
  open: boolean;
  setOpen: (open: boolean) => void;
  phase: Phase;
  locked: boolean;
  campaignId: string | null;
  selectCampaign: (id: string) => void;
  lead: Lead | null;
  openLead: (lead: Lead) => void;
  setAfterWrap: (fn: (() => void) | null) => void;
};

const SoftphoneContext = createContext<SoftphoneApi | null>(null);

export function useSoftphone(): SoftphoneApi {
  const api = useContext(SoftphoneContext);
  if (api === null) {
    throw new Error("useSoftphone must be used inside SoftphoneProvider");
  }
  return api;
}

const emptyFields: ProspectFields & { phone: string; company: string } = {
  first_name: "",
  last_name: "",
  job_title: "",
  linkedin_url: "",
  phone: "",
  company: "",
};

function fieldsFrom(lead: Lead): ProspectFields & { phone: string; company: string } {
  return {
    first_name: lead.first_name,
    last_name: lead.last_name,
    job_title: lead.job_title,
    linkedin_url: lead.linkedin_url,
    phone: lead.phone,
    company: lead.company,
  };
}

export function SoftphoneProvider({ children }: { children: ReactNode }): JSX.Element {
  const qc = useQueryClient();
  const sip = useSipPhone();
  const { me } = useMe();
  const userId = me?.profile.id ?? null;
  const { attendance } = useAttendance(userId);
  const campaigns = useCampaigns();
  const contacts = useLeads();
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [lineOpen, setLineOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [lead, setLead] = useState<Lead | null>(null);
  const [fields, setFields] = useState(emptyFields);
  const [errors, setErrors] = useState<ProspectErrors & { company?: string }>({});
  const [dncAck, setDncAck] = useState(false);
  const [dncChecked, setDncChecked] = useState(false);
  const [callId, setCallId] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [muted, setMuted] = useState(false);
  const [held, setHeld] = useState(false);
  const [showPad, setShowPad] = useState(false);
  const [digits, setDigits] = useState("");
  const [busy, setBusy] = useState(false);
  const [disposition, setDisposition] = useState<Disposition | null>(null);
  const [notes, setNotes] = useState("");
  const [callbackAt, setCallbackAt] = useState("");
  const [wrapError, setWrapError] = useState<string | null>(null);
  const stopRing = useRef<(() => void) | null>(null);
  const answerTimer = useRef<number | null>(null);
  const afterWrap = useRef<(() => void) | null>(null);
  const sipCallRef = useRef<SipCall | null>(null);
  const callIdRef = useRef<string | null>(null);
  const connectedAtRef = useRef<number | null>(null);
  const answeredRef = useRef(false);
  const callKindRef = useRef<"simulation" | "sip">("simulation");
  const endingRef = useRef(false);
  const now = useNow(500);

  const resetCall = useCallback(() => {
    sipCallRef.current = null;
    callIdRef.current = null;
    connectedAtRef.current = null;
    answeredRef.current = false;
    callKindRef.current = "simulation";
    endingRef.current = false;
    setCallId(null);
    setStartedAt(null);
    setConnectedAt(null);
    setAnswered(false);
    setMuted(false);
    setHeld(false);
    setShowPad(false);
    setDigits("");
    setDisposition(null);
    setNotes("");
    setCallbackAt("");
    setWrapError(null);
  }, []);

  const loadLead = useCallback((l: Lead) => {
    setCampaignId(l.campaign_id);
    setLead(l);
    setFields(fieldsFrom(l));
    setErrors({});
    setDncAck(false);
    setDncChecked(false);
  }, []);

  // Recover a call that was in progress or awaiting its disposition when the page was reloaded.
  useEffect(() => {
    if (userId === null) {
      return;
    }
    void (async () => {
      const { data: pending } = await supabase
        .from("calls")
        .select("*")
        .eq("user_id", userId)
        .in("status", ["active", "wrap_up"])
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (pending === null) {
        return;
      }
      const { data: l } = await supabase
        .from("leads")
        .select("*")
        .eq("id", pending.lead_id)
        .maybeSingle();
      if (l === null) {
        return;
      }
      const isActive = pending.status === "active";
      const liveTalk =
        pending.connected_at === null
          ? 0
          : Math.round((Date.now() - new Date(pending.connected_at).getTime()) / 1000);
      const talk = isActive ? liveTalk : pending.talk_seconds;
      if (isActive) {
        const endedAt = new Date().toISOString();
        await supabase
          .from("calls")
          .update({
            status: "wrap_up",
            ended_at: endedAt,
            talk_seconds: talk,
            recording_seconds: talk,
          })
          .eq("id", pending.id);
      }
      loadLead(l);
      callIdRef.current = pending.id;
      setCallId(pending.id);
      setAnswered(pending.connected);
      setStartedAt(new Date(pending.started_at).getTime());
      setPhase("wrap_up");
      setOpen(true);
      toast.info("Log the disposition for your last call before continuing.");
    })();
  }, [userId, loadLead]);

  const openLead = useCallback(
    (l: Lead) => {
      setOpen(true);
      if (callProgressLocked(phase, busy)) {
        if (lead?.id !== l.id) {
          toast.warning("Finish your current call and its disposition first.");
        }
        return;
      }
      if (campaignId !== null && l.campaign_id !== campaignId) {
        toast.warning("Select this contact’s campaign on the Dialer page first.");
        return;
      }
      resetCall();
      loadLead(l);
    },
    [phase, busy, campaignId, lead, resetCall, loadLead],
  );

  const supervision = useQuery({
    queryKey: ["call-supervision", callId],
    enabled: callId !== null && phase === "live",
    refetchInterval: 4000,
    queryFn: async () => {
      if (callId === null) {
        return null;
      }
      const { data } = await supabase
        .from("calls")
        .select("supervisor_mode, supervisor:profiles!calls_supervisor_id_fkey(full_name)")
        .eq("id", callId)
        .maybeSingle();
      return data;
    },
  });

  const isBdr = me?.role === "bdr";
  const gate: string | null =
    isBdr && attendance.shift === null
      ? "Clock in to start calling."
      : isBdr && attendance.openBreak !== null
        ? "You're on a break. End your break to call."
        : null;

  const saveDetails = async (): Promise<boolean> => {
    if (lead === null) {
      return false;
    }
    const { data, error } = await supabase
      .from("leads")
      .update({
        first_name: fields.first_name.trim(),
        last_name: fields.last_name.trim(),
        job_title: fields.job_title.trim(),
        linkedin_url: fields.linkedin_url.trim(),
        phone: fields.phone.trim(),
        company: fields.company.trim(),
      })
      .eq("id", lead.id)
      .select("*")
      .maybeSingle();
    if (error !== null || data === null) {
      toast.error("Couldn't save prospect details. Try again.");
      return false;
    }
    setLead(data);
    await qc.invalidateQueries({ queryKey: ["leads"] });
    return true;
  };

  const endCall = async (remoteEnded = false): Promise<void> => {
    const activeCallId = callIdRef.current;
    if (activeCallId === null || userId === null || endingRef.current) {
      return;
    }
    endingRef.current = true;
    if (answerTimer.current !== null) {
      window.clearTimeout(answerTimer.current);
      answerTimer.current = null;
    }
    stopRing.current?.();
    stopRing.current = null;
    const activeSipCall = sipCallRef.current;
    sipCallRef.current = null;
    if (activeSipCall !== null && !remoteEnded) {
      try {
        await activeSipCall.end();
      } catch {
        toast.error("The PBX didn't confirm hangup. Check the line before your next call.");
      }
    }
    playHangup();
    const connectedTime = connectedAtRef.current;
    const wasAnswered = answeredRef.current;
    const talk = connectedTime === null ? 0 : Math.round((Date.now() - connectedTime) / 1000);
    const { error: endError } = await supabase
      .from("calls")
      .update({
        status: "wrap_up",
        ended_at: new Date().toISOString(),
        talk_seconds: talk,
        recording_seconds: talk,
        connected: connectedTime !== null && wasAnswered,
        supervisor_mode: null,
        supervisor_id: null,
      })
      .eq("id", activeCallId);
    if (endError !== null) {
      endingRef.current = false;
      toast.error(
        "The line ended but the call log could not be saved. Press End call again to retry.",
      );
      return;
    }
    await supabase
      .from("profiles")
      .update({ status: "available", status_since: new Date().toISOString() })
      .eq("id", userId);
    if (callKindRef.current === "simulation" && (!wasAnswered || connectedTime === null)) {
      setDisposition("voicemail");
    }
    setPhase("wrap_up");
    void qc.invalidateQueries({ queryKey: ["live-calls"] });
  };

  const startCall = async (): Promise<void> => {
    if (lead === null || userId === null) {
      return;
    }
    if (callProgressLocked(phase, busy)) {
      return;
    }
    const v = dialProspectErrors(fields);
    setErrors(v);
    if (Object.keys(v).length > 0) {
      toast.error("Complete the required prospect details before calling.");
      return;
    }
    const phoneError = dialNumberError(fields.phone);
    if (phoneError !== null) {
      toast.error(phoneError);
      return;
    }
    if (lead.is_dnc && !dncAck) {
      toast.error("Confirm the DNC override before dialing.");
      return;
    }
    if (gate !== null) {
      toast.error(gate);
      return;
    }
    if (sip.status === "connecting") {
      toast.error("Wait for the PBX registration to finish before calling.");
      return;
    }
    if (sip.status === "failed") {
      toast.error("Reconnect the PBX, or explicitly switch back to the simulated line.");
      return;
    }
    setBusy(true);
    const saved = await saveDetails();
    if (!saved) {
      setBusy(false);
      return;
    }
    const { data: call, error } = await supabase
      .from("calls")
      .insert({
        lead_id: lead.id,
        user_id: userId,
        phone: fields.phone.trim(),
        dnc_override: lead.is_dnc && dncAck,
      })
      .select("id, started_at")
      .single();
    if (error !== null) {
      setBusy(false);
      toast.error(error.message);
      return;
    }
    await supabase
      .from("profiles")
      .update({ status: "on_call", status_since: new Date().toISOString() })
      .eq("id", userId);
    resetCall();
    callIdRef.current = call.id;
    callKindRef.current = sip.status === "registered" ? "sip" : "simulation";
    setCallId(call.id);
    setStartedAt(Date.now());
    setPhase("ringing");
    setBusy(false);
    stopRing.current = startRingback();

    const confirmConnection = async (willAnswer: boolean): Promise<void> => {
      if (endingRef.current) {
        return;
      }
      const at = Date.now();
      connectedAtRef.current = at;
      answeredRef.current = willAnswer;
      stopRing.current?.();
      stopRing.current = null;
      playConnectChime();
      setConnectedAt(at);
      setAnswered(willAnswer);
      setPhase("live");
      const { error: connectionError } = await supabase
        .from("calls")
        .update({ connected: willAnswer, connected_at: new Date(at).toISOString() })
        .eq("id", call.id);
      if (connectionError !== null) {
        toast.error("Couldn't save the call connection. End this call before trying again.");
      }
    };

    if (callKindRef.current === "sip") {
      try {
        const activeSipCall = await sip.dial(fields.phone.trim(), {
          onEstablished: () => {
            void confirmConnection(true);
          },
          onTerminated: () => {
            void endCall(true);
          },
          onError: (message) => {
            toast.error(message);
          },
        });
        if (endingRef.current) {
          await activeSipCall.end();
        } else {
          sipCallRef.current = activeSipCall;
        }
      } catch (dialError) {
        if (!endingRef.current) {
          const message =
            dialError instanceof Error ? dialError.message : "The PBX couldn't start this call.";
          toast.error(message);
          await endCall();
        }
      }
    } else {
      // Simulated carrier: most calls are answered after a few rings, the rest go to voicemail.
      const willAnswer = Math.random() < 0.7;
      const delay = 3000 + Math.random() * 4000;
      answerTimer.current = window.setTimeout(() => {
        void confirmConnection(willAnswer);
      }, delay);
    }
    void qc.invalidateQueries({ queryKey: ["live-calls"] });
  };

  const submitWrap = async (): Promise<void> => {
    if (callId === null || lead === null || phase !== "wrap_up" || busy) {
      return;
    }
    const parsed = wrapUpSchema.safeParse({ disposition, notes });
    if (!parsed.success) {
      setWrapError(parsed.error.issues[0]?.message ?? "Choose a disposition");
      return;
    }
    if (parsed.data.disposition === "callback_requested" && callbackAt === "") {
      setWrapError("Pick a callback date and time");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("calls")
      .update({
        status: "completed",
        disposition: parsed.data.disposition,
        notes: parsed.data.notes,
      })
      .eq("id", callId);
    if (error !== null) {
      setBusy(false);
      toast.error("Couldn't save the disposition. Try again.");
      return;
    }
    const d = parsed.data.disposition;
    const stamp = new Date().toLocaleString();
    const { error: leadError } = await supabase
      .from("leads")
      .update({
        status: DISPOSITION_TO_STATUS[d],
        is_dnc: d === "dnc" ? true : lead.is_dnc,
        last_called_at: new Date().toISOString(),
        callback_at: d === "callback_requested" ? new Date(callbackAt).toISOString() : null,
        notes:
          `${lead.notes}${lead.notes === "" ? "" : "\n"}[${stamp}] ${DISPOSITION_LABEL[d]}: ${parsed.data.notes}`.slice(
            -4000,
          ),
      })
      .eq("id", lead.id);
    setBusy(false);
    if (leadError !== null) {
      toast.error("Call saved, but contact outcome failed. Retry before continuing.");
      return;
    }
    toast.success(`Logged: ${DISPOSITION_LABEL[d]}`);
    resetCall();
    setPhase("idle");
    setLead(null);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["leads"] }),
      qc.invalidateQueries({ queryKey: ["calls"] }),
      qc.invalidateQueries({ queryKey: ["queue"] }),
    ]);
    afterWrap.current?.();
  };

  const api = useMemo<SoftphoneApi>(
    () => ({
      open,
      setOpen: (value) => {
        if (!value && callProgressLocked(phase, busy)) {
          toast.warning("Disconnect and save the disposition before closing.");
          return;
        }
        setOpen(value);
      },
      phase,
      locked: callProgressLocked(phase, busy),
      campaignId,
      selectCampaign: (id) => {
        if (callProgressLocked(phase, busy)) {
          toast.warning("Finish this call and save its disposition before changing campaigns.");
          return;
        }
        if (id !== campaignId) {
          setCampaignId(id);
          setLead(null);
          resetCall();
        }
      },
      lead,
      openLead,
      setAfterWrap: (fn) => {
        afterWrap.current = fn;
      },
    }),
    [open, phase, busy, campaignId, lead, openLead, resetCall],
  );

  const elapsed = connectedAt === null ? 0 : Math.round((now - connectedAt) / 1000);
  const ringing = startedAt === null ? 0 : Math.round((now - startedAt) / 1000);
  const mode = supervision.data?.supervisor_mode ?? null;
  const supName = supervision.data?.supervisor?.full_name ?? "A supervisor";
  const locked = callProgressLocked(phase, busy);

  const setField = (key: keyof typeof emptyFields, value: string): void => {
    setFields((f) => ({ ...f, [key]: value }));
    if (key !== "phone") {
      setErrors((e) => {
        const { [key]: _removed, ...next } = e;
        return next;
      });
    }
  };

  const toggleMute = (): void => {
    const next = !muted;
    sipCallRef.current?.mute(next);
    setMuted(next);
  };

  const toggleHold = async (): Promise<void> => {
    const next = !held;
    setBusy(true);
    try {
      await sipCallRef.current?.hold(next);
      playHoldBeep();
      setHeld(next);
    } catch {
      toast.error("The PBX couldn't change the hold state. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendKey = (key: string): void => {
    if (callKindRef.current === "sip" && !(sipCallRef.current?.sendDtmf(key) ?? false)) {
      toast.error("The PBX couldn't send that keypad tone yet.");
      return;
    }
    playDtmf(key);
    setDigits((current) => (current + key).slice(-20));
  };

  return (
    <SoftphoneContext.Provider value={api}>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">{children}</div>
        {open ? (
          <aside
            aria-label="Softphone"
            className="fixed right-0 top-14 z-30 flex h-[calc(100dvh-3.5rem)] w-[380px] max-w-full shrink-0 flex-col border-l bg-card xl:sticky xl:z-auto"
          >
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div className="flex items-center gap-2">
                <Phone className="size-4 text-primary" />
                <span className="text-sm font-semibold">Softphone</span>
                <PhaseBadge phase={phase} answered={answered} />
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Close softphone"
                disabled={locked}
                onClick={() => {
                  setOpen(false);
                }}
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="border-b px-4 py-2">
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => {
                  setLineOpen(true);
                }}
              >
                <Cable
                  className={cn("size-4", sip.status === "registered" ? "text-success" : "")}
                />
                {sipStatusLabel(sip.status)}
                {sip.status === "registered" && sip.settings !== null ? (
                  <span className="ml-auto max-w-32 truncate text-xs text-muted-foreground">
                    {sip.settings.username}@{sip.settings.domain}
                  </span>
                ) : null}
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {lead === null ? (
                <div className="space-y-3 p-4">
                  {campaignId === null || userId === null ? (
                    <div className="space-y-3 text-sm">
                      <p>Select a campaign on the Dialer page before calling.</p>
                      <Button asChild>
                        <Link
                          to="/dialer"
                          onClick={() => {
                            setOpen(false);
                          }}
                        >
                          Choose campaign
                        </Link>
                      </Button>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm font-medium">
                        {campaigns.data?.find((campaign) => campaign.id === campaignId)?.name ??
                          "Selected campaign"}
                      </p>
                      <ManualDialPad
                        key={campaignId}
                        campaignId={campaignId}
                        userId={userId}
                        leads={contacts.data ?? []}
                        locked={locked}
                        onContact={openLead}
                      />
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-4 p-4">
                  <div>
                    <p className="text-lg font-semibold leading-tight">{fullName(lead)}</p>
                    <p className="text-sm text-muted-foreground">
                      {lead.company === "" ? "Unknown company" : lead.company}
                    </p>
                    <Button variant="outline" size="sm" className="mt-3 w-full" asChild>
                      <Link to="/campaign-library" search={{ campaign: lead.campaign_id }}>
                        <BookOpen className="size-4" /> Campaign script & collateral
                      </Link>
                    </Button>
                  </div>

                  {lead.is_dnc && phase === "idle" ? (
                    <div
                      role="alert"
                      className="rounded-md border-2 border-destructive bg-destructive/10 p-3"
                    >
                      <div className="flex items-center gap-2 font-semibold text-destructive">
                        <ShieldAlert className="size-5" /> Do Not Call
                      </div>
                      <p className="mt-1 text-xs">
                        This prospect asked not to be contacted. Calling may breach compliance
                        rules.
                      </p>
                      {dncAck ? (
                        <p className="mt-2 text-xs font-medium text-destructive">
                          Override confirmed for this call.
                        </p>
                      ) : (
                        <div className="mt-2 space-y-2">
                          <label className="flex items-start gap-2 text-xs">
                            <Checkbox
                              checked={dncChecked}
                              onCheckedChange={(v) => {
                                setDncChecked(v === true);
                              }}
                              aria-label="I have documented consent to call"
                            />
                            <span>
                              I have documented consent to call this prospect and accept
                              responsibility.
                            </span>
                          </label>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={!dncChecked}
                            onClick={() => {
                              setDncAck(true);
                            }}
                          >
                            Confirm DNC override
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : null}

                  {phase === "idle" ? (
                    <div className="space-y-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Verify prospect · all required
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <Field
                          id="sp-first"
                          label="First name"
                          value={fields.first_name}
                          error={errors.first_name}
                          onChange={(v) => {
                            setField("first_name", v);
                          }}
                        />
                        <Field
                          id="sp-last"
                          label="Last name"
                          value={fields.last_name}
                          error={errors.last_name}
                          onChange={(v) => {
                            setField("last_name", v);
                          }}
                        />
                      </div>
                      <Field
                        id="sp-title"
                        label="Job title (JT)"
                        value={fields.job_title}
                        error={errors.job_title}
                        onChange={(v) => {
                          setField("job_title", v);
                        }}
                      />
                      <Field
                        id="sp-company"
                        label="Company name"
                        value={fields.company}
                        error={errors.company}
                        onChange={(value) => {
                          setField("company", value);
                        }}
                      />
                      <Field
                        id="sp-li"
                        label="LinkedIn profile URL"
                        value={fields.linkedin_url}
                        error={errors.linkedin_url}
                        placeholder="linkedin.com/in/…"
                        onChange={(v) => {
                          setField("linkedin_url", v);
                        }}
                      />
                      <Field
                        id="sp-phone"
                        label="Phone"
                        value={fields.phone}
                        readOnly
                        onChange={(v) => {
                          setField("phone", v);
                        }}
                      />
                      {Object.keys(errors).length > 0 ? (
                        <p
                          role="alert"
                          className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                        >
                          <AlertTriangle className="size-3.5" /> Calling is blocked until all five
                          prospect fields are filled.
                        </p>
                      ) : null}
                      {gate === null ? null : (
                        <p className="rounded-md bg-warning/20 px-3 py-2 text-xs font-medium text-warning-foreground">
                          {gate}
                        </p>
                      )}
                      {sip.status === "failed" || sip.status === "connecting" ? (
                        <p className="rounded-md bg-warning/20 px-3 py-2 text-xs font-medium text-warning-foreground">
                          {sip.status === "connecting"
                            ? "Waiting for PBX registration before live calling."
                            : "PBX calling is paused. Reconnect or switch to the simulated line."}
                        </p>
                      ) : null}
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          className="flex-1"
                          disabled={busy}
                          onClick={() => {
                            void saveDetails().then((ok) => {
                              if (ok) {
                                toast.success("Prospect details saved");
                              }
                              return ok;
                            });
                          }}
                        >
                          <Save className="size-4" /> Save
                        </Button>
                        <Button
                          className="flex-[2] bg-success text-success-foreground hover:bg-success/90"
                          disabled={busy || sip.status === "connecting"}
                          onClick={() => void startCall()}
                        >
                          <Phone className="size-4" />
                          {sip.status === "registered" ? "Call via PBX" : "Call"}
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {phase === "ringing" || phase === "live" ? (
                    <div className="space-y-4">
                      <div className="rounded-lg bg-sidebar p-4 text-center text-sidebar-foreground">
                        <p className="text-xs uppercase tracking-wide opacity-70">
                          {phase === "ringing"
                            ? callKindRef.current === "sip"
                              ? "Calling via PBX…"
                              : "Ringing…"
                            : answered
                              ? held
                                ? "On hold"
                                : "Connected"
                              : "Voicemail greeting"}
                        </p>
                        <p className="mt-1 font-mono text-3xl tabular-nums text-sidebar-accent-foreground">
                          {formatDuration(phase === "ringing" ? ringing : elapsed)}
                        </p>
                        <p className="mt-1 text-xs opacity-70">{fields.phone}</p>
                        {digits === "" ? null : <p className="mt-1 font-mono text-xs">{digits}</p>}
                      </div>
                      {mode === null ? null : (
                        <p className="flex items-center gap-2 rounded-md bg-info/15 px-3 py-2 text-xs font-medium text-info">
                          {mode === "listen" ? (
                            <Ear className="size-3.5" />
                          ) : (
                            <Headphones className="size-3.5" />
                          )}
                          {mode === "listen"
                            ? `${supName} is listening`
                            : mode === "whisper"
                              ? `${supName} is whispering to you`
                              : `${supName} joined the call`}
                        </p>
                      )}
                      <div className="grid grid-cols-3 gap-2">
                        <CtlButton
                          label={muted ? "Unmute" : "Mute"}
                          active={muted}
                          disabled={phase !== "live"}
                          onClick={toggleMute}
                          icon={muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                        />
                        <CtlButton
                          label={held ? "Resume" : "Hold"}
                          active={held}
                          disabled={phase !== "live" || busy}
                          onClick={() => void toggleHold()}
                          icon={held ? <Play className="size-4" /> : <Pause className="size-4" />}
                        />
                        <CtlButton
                          label="Keypad"
                          active={showPad}
                          onClick={() => {
                            setShowPad((p) => !p);
                          }}
                          icon={<Grid3x3 className="size-4" />}
                        />
                      </div>
                      {showPad ? (
                        <Keypad
                          onKey={sendKey}
                          onClear={() => {
                            setDigits("");
                          }}
                        />
                      ) : null}
                      {phase === "live" && callId !== null && answered ? (
                        <InCallAssist key={callId} callId={callId} />
                      ) : null}
                      {phase === "live" && !answered && callKindRef.current === "simulation" ? (
                        <VoicemailAssist
                          disabled={!canPreviewVoicemail(phase, answered, held)}
                          onWrap={() => {
                            toast.info(
                              "Preview finished; no voicemail was delivered on this simulated line.",
                            );
                            void endCall();
                          }}
                        />
                      ) : null}
                      <Button
                        variant="destructive"
                        className="w-full"
                        onClick={() => void endCall()}
                      >
                        <PhoneOff className="size-4" /> End call
                      </Button>
                    </div>
                  ) : null}

                  {phase === "wrap_up" ? (
                    <div className="space-y-3">
                      <div className="rounded-md bg-warning/20 px-3 py-2 text-xs font-medium text-warning-foreground">
                        Call ended. Log a disposition and notes to continue.
                      </div>
                      <fieldset className="space-y-1.5">
                        <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Disposition
                        </legend>
                        {DISPOSITIONS.map((d) => (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={disposition === d}
                            onClick={() => {
                              setDisposition(d);
                              setWrapError(null);
                            }}
                            className={cn(
                              "w-full rounded-md border px-3 py-2 text-left text-sm transition-colors",
                              disposition === d
                                ? "border-primary bg-accent font-medium text-accent-foreground"
                                : "hover:bg-muted",
                              d === "dnc" && disposition === d
                                ? "border-destructive bg-destructive/10 text-destructive"
                                : "",
                            )}
                          >
                            {DISPOSITION_LABEL[d]}
                          </button>
                        ))}
                      </fieldset>
                      {disposition === "callback_requested" ? (
                        <div className="space-y-1">
                          <Label htmlFor="sp-cb">Callback at</Label>
                          <Input
                            id="sp-cb"
                            type="datetime-local"
                            value={callbackAt}
                            onChange={(e) => {
                              setCallbackAt(e.target.value);
                            }}
                          />
                        </div>
                      ) : null}
                      <div className="space-y-1">
                        <Label htmlFor="sp-notes">Call notes</Label>
                        <Textarea
                          id="sp-notes"
                          rows={3}
                          value={notes}
                          onChange={(e) => {
                            setNotes(e.target.value);
                            setWrapError(null);
                          }}
                          placeholder="What happened, next steps…"
                        />
                      </div>
                      {wrapError === null ? null : (
                        <p role="alert" className="text-xs font-medium text-destructive">
                          {wrapError}
                        </p>
                      )}
                      <Button className="w-full" disabled={busy} onClick={() => void submitWrap()}>
                        Save disposition
                      </Button>
                    </div>
                  ) : null}

                  {lead.linkedin_url === "" ? null : (
                    <a
                      href={
                        lead.linkedin_url.startsWith("http")
                          ? lead.linkedin_url
                          : `https://${lead.linkedin_url}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-info hover:underline"
                    >
                      <ExternalLink className="size-3.5" /> Open LinkedIn profile
                    </a>
                  )}
                </div>
              )}
            </div>
            <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">
              {sip.status === "registered"
                ? "Live SIP line · audio and call signaling through your PBX"
                : sip.status === "disconnected"
                  ? "Simulated line · connect a PBX for live calls"
                  : "SIP line not ready · live calling is paused"}
            </p>
          </aside>
        ) : null}
        {lineOpen ? (
          <SipConnectionDialog
            onClose={() => {
              setLineOpen(false);
            }}
          />
        ) : null}
      </div>
    </SoftphoneContext.Provider>
  );
}

function PhaseBadge({ phase, answered }: { phase: Phase; answered: boolean }): JSX.Element | null {
  if (phase === "idle") {
    return null;
  }
  const label =
    phase === "ringing"
      ? "Dialing"
      : phase === "live"
        ? answered
          ? "Live"
          : "Voicemail"
        : "Wrap-up";
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase",
        phase === "wrap_up"
          ? "bg-warning text-warning-foreground"
          : "bg-success text-success-foreground",
      )}
    >
      {label}
    </span>
  );
}

function Field({
  id,
  label,
  value,
  error,
  placeholder,
  readOnly,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string | undefined;
  placeholder?: string;
  readOnly?: boolean;
  onChange: (v: string) => void;
}): JSX.Element {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        readOnly={readOnly === true}
        aria-invalid={error !== undefined}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        className={cn("h-8", error === undefined ? "" : "border-destructive")}
      />
      {error === undefined ? null : <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}

function CtlButton({
  label,
  icon,
  active,
  disabled,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}): JSX.Element {
  return (
    <Button
      variant={active ? "secondary" : "outline"}
      disabled={disabled === true}
      onClick={onClick}
      className="h-14 flex-col gap-1 text-xs"
      aria-pressed={active}
    >
      {icon}
      {label}
    </Button>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

function Keypad({
  onKey,
  onClear,
}: {
  onKey: (k: string) => void;
  onClear: () => void;
}): JSX.Element {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {KEYS.map((k) => (
        <Button
          key={k}
          variant="outline"
          className="h-10 font-mono text-base"
          onClick={() => {
            onKey(k);
          }}
          aria-label={`Key ${k}`}
        >
          {k}
        </Button>
      ))}
      <Button variant="ghost" className="col-span-3 h-8 text-xs" onClick={onClear}>
        <Delete className="size-3.5" /> Clear digits
      </Button>
    </div>
  );
}
