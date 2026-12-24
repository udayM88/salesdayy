import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { JSX, ReactNode } from "react";
import { Link, useNavigate, useLocation, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { analyzeCall } from "@/lib/call-review.functions";
import { recordConversation, recordingPreflight } from "@/lib/call-recorder";
import type { CallRecorder, RecordedCall } from "@/lib/call-recorder";
import { TOUCH_KEYS } from "@/lib/touch-tone";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  BookOpen,
  Cable,
  Delete,
  Ear,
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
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
  dialContact: (lead: Lead) => Promise<boolean>;
  workspace: ReactNode;
  callId: string | null;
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
  const navigate = useNavigate();
  const location = useLocation();
  const analyze = useServerFn(analyzeCall);
  const recorderRef = useRef<CallRecorder | null>(null);
  const recordedRef = useRef<RecordedCall | null>(null);
  const recordingPathRef = useRef<string | null>(null);
  const [recordingStatus, setRecordingStatus] = useState("unavailable");
  const [saveStatus, setSaveStatus] = useState("Saved");
  const [dirty, setDirty] = useState(false);
  const fieldsRef = useRef(emptyFields);
  useEffect(() => {
    fieldsRef.current = fields;
  });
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
    setDigits("");
    setDisposition(null);
    setNotes("");
    setCallbackAt("");
    setWrapError(null);
    recorderRef.current = null;
    recordedRef.current = null;
    recordingPathRef.current = null;
    setRecordingStatus("unavailable");
  }, []);

  const loadLead = useCallback((l: Lead) => {
    setCampaignId(l.campaign_id);
    setLead(l);
    fieldsRef.current = fieldsFrom(l);
    setFields(fieldsRef.current);
    setDirty(false);
    setSaveStatus("Saved");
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
            recording_seconds: 0,
          })
          .eq("id", pending.id);
      }
      loadLead(l);
      callIdRef.current = pending.id;
      setCallId(pending.id);
      setAnswered(pending.connected);
      setStartedAt(new Date(pending.started_at).getTime());
      const { data: savedReview } = await supabase
        .from("call_reviews")
        .select("recording_status,recording_source")
        .eq("call_id", pending.id)
        .maybeSingle();
      setRecordingStatus(savedReview?.recording_status ?? "unavailable");
      if (
        savedReview?.recording_source === "sip" &&
        ["recording", "uploading", "failed"].includes(savedReview.recording_status)
      ) {
        await supabase
          .from("call_reviews")
          .update({
            recording_status: "unavailable",
            recording_error:
              "Browser session ended before recording reached Cloud; missing audio cannot be recovered.",
          })
          .eq("call_id", pending.id);
        setRecordingStatus("unavailable");
        toast.error(
          "The previous recording was not saved before the browser closed. Missing audio cannot be recovered.",
        );
      }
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
  const dialBlockedReason =
    gate ??
    (sip.status === "connecting"
      ? "Waiting for PBX registration. You can prepare your number below."
      : sip.status === "failed"
        ? "Reconnect your PBX line, or switch to the simulated line before calling."
        : null);

  const saveDetails = useCallback(async (): Promise<boolean> => {
    setSaveStatus("Saving…");
    if (lead === null) {
      return false;
    }
    const { data, error } = await supabase
      .from("leads")
      .update({
        first_name: fieldsRef.current.first_name.trim(),
        last_name: fieldsRef.current.last_name.trim(),
        job_title: fieldsRef.current.job_title.trim(),
        linkedin_url: fieldsRef.current.linkedin_url.trim(),
        phone: fieldsRef.current.phone.trim(),
        company: fieldsRef.current.company.trim(),
      })
      .eq("id", lead.id)
      .select("*")
      .maybeSingle();
    if (error !== null || data === null) {
      setSaveStatus("Save failed — retry");
      toast.error("Couldn't save prospect details. Try again.");
      return false;
    }
    setLead(data);
    const current = fieldsRef.current;
    const unchanged =
      current.first_name.trim() === data.first_name &&
      current.last_name.trim() === data.last_name &&
      current.job_title.trim() === data.job_title &&
      current.company.trim() === data.company &&
      current.linkedin_url.trim() === data.linkedin_url;
    setSaveStatus(unchanged ? "Saved" : "Unsaved changes");
    setDirty(!unchanged);
    await qc.invalidateQueries({ queryKey: ["leads"] });
    return true;
  }, [lead, qc]);

  const uploadRecording = async (id: string): Promise<boolean> => {
    const recording = recordedRef.current;
    if (recording === null) {
      return true;
    }
    setRecordingStatus("uploading");
    recordingPathRef.current ??= `${id}/${crypto.randomUUID()}.${recording.extension}`;
    const path = recordingPathRef.current;
    try {
      await supabase
        .from("call_reviews")
        .update({ recording_status: "uploading", recording_error: null })
        .eq("call_id", id);
      const { error: uploadError } = await supabase.storage
        .from("call-recordings")
        .upload(path, recording.blob, { contentType: recording.blob.type });
      if (uploadError !== null && !uploadError.message.toLowerCase().includes("already exists")) {
        throw uploadError;
      }
      const { error: metadataError } = await supabase
        .from("call_reviews")
        .update({
          recording_path: path,
          recording_status: "ready",
          recording_source: "sip",
          recording_error: null,
        })
        .eq("call_id", id);
      if (metadataError !== null) {
        throw metadataError;
      }
      await supabase.from("calls").update({ recording_seconds: recording.seconds }).eq("id", id);
      setRecordingStatus("ready");
      return true;
    } catch {
      setRecordingStatus("failed");
      await supabase
        .from("call_reviews")
        .update({
          recording_status: "failed",
          recording_error: "Automatic upload failed. Keep this page open and retry.",
        })
        .eq("call_id", id);
      toast.error("Recording upload failed. Keep this page open and retry before moving on.");
      return false;
    }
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
        recording_seconds: 0,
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
    if (recorderRef.current !== null) {
      try {
        recordedRef.current = await recorderRef.current.stop();
      } catch {
        await supabase
          .from("call_reviews")
          .update({
            recording_status: "unavailable",
            recording_error: "No recoverable audio was captured.",
          })
          .eq("call_id", activeCallId);
        setRecordingStatus("unavailable");
        toast.error("The browser could not recover this recording.");
      }
      recorderRef.current = null;
      await uploadRecording(activeCallId);
    }
    void qc.invalidateQueries({ queryKey: ["calls"] });
    void qc.invalidateQueries({ queryKey: ["shift-metrics"] });
    void qc.invalidateQueries({ queryKey: ["live-calls"] });
  };

  const startCall = async (target: Lead | null = lead, values = fields): Promise<boolean> => {
    if (target === null || userId === null) {
      return false;
    }
    if (callProgressLocked(phase, busy)) {
      return false;
    }
    const phoneError = dialNumberError(values.phone);
    if (phoneError !== null) {
      toast.error(phoneError);
      return false;
    }
    if (target.is_dnc && !dncAck) {
      toast.error("Confirm the DNC override before dialing.");
      return false;
    }
    if (gate !== null) {
      toast.error(gate);
      return false;
    }
    if (sip.status === "connecting") {
      toast.error("Wait for the PBX registration to finish before calling.");
      return false;
    }
    if (sip.status === "failed") {
      toast.error("Reconnect the PBX, or explicitly switch back to the simulated line.");
      return false;
    }
    setBusy(true);
    if (sip.status === "registered") {
      try {
        await recordingPreflight();
      } catch (error) {
        setBusy(false);
        toast.error(
          error instanceof Error ? error.message : "Allow microphone and recording before calling.",
        );
        return false;
      }
    }
    const { data: call, error } = await supabase
      .from("calls")
      .insert({
        lead_id: target.id,
        user_id: userId,
        phone: values.phone.trim(),
        dnc_override: target.is_dnc && dncAck,
      })
      .select("id, started_at")
      .single();
    if (error !== null) {
      setBusy(false);
      toast.error(error.message);
      return false;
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
    const { error: reviewError } = await supabase.from("call_reviews").insert({
      call_id: call.id,
      recording_source: callKindRef.current,
      recording_status: "unavailable",
    });
    if (reviewError !== null) {
      toast.error("Could not prepare recording storage.");
      await endCall();
      setBusy(false);
      return false;
    }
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
      void qc.invalidateQueries({ queryKey: ["calls"] });
      void qc.invalidateQueries({ queryKey: ["shift-metrics"] });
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
        const activeSipCall = await sip.dial(values.phone.trim(), {
          onMedia: (local, remote) => {
            if (recorderRef.current !== null || endingRef.current) {
              return;
            }
            try {
              recorderRef.current = recordConversation(local, remote);
              setRecordingStatus("recording");
              void supabase
                .from("call_reviews")
                .update({ recording_status: "recording" })
                .eq("call_id", call.id)
                .then(({ error: mediaError }) => {
                  if (mediaError !== null) {
                    toast.error("Could not update recording status.");
                  }
                  return null;
                });
            } catch {
              toast.error(
                "Recording could not start. Ending the call to avoid an unrecorded conversation.",
              );
              void endCall();
            }
          },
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
          return false;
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
    return true;
  };

  const submitWrap = async (): Promise<void> => {
    if (callId === null || lead === null || phase !== "wrap_up" || busy) {
      return;
    }
    const detailsErrors = dialProspectErrors(fields);
    setErrors(detailsErrors);
    if (Object.keys(detailsErrors).length > 0) {
      setWrapError("Complete all five prospect details before finishing.");
      return;
    }
    if (["recording", "uploading", "failed"].includes(recordingStatus)) {
      setWrapError("Save the automatic recording before continuing.");
      return;
    }
    if (!(await saveDetails())) {
      return;
    }
    const parsed = wrapUpSchema.safeParse({ disposition, notes });
    if (!parsed.success) {
      setWrapError(parsed.error.issues[0]?.message ?? "Choose a disposition");
      return;
    }
    if (
      parsed.data.disposition === "callback_requested" &&
      (callbackAt === "" || new Date(callbackAt).getTime() <= Date.now())
    ) {
      setWrapError("Pick a future callback date and time");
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
        callback_state:
          d === "callback_requested"
            ? "scheduled"
            : ["scheduled", "claimed", "missed"].includes(lead.callback_state)
              ? "completed"
              : lead.callback_state,
        callback_reason: "",
        callback_claimed_at: null,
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
    const finishedId = callId;
    if (recordingStatus === "ready") {
      void (async () => {
        try {
          const transcribed = await analyze({ data: { callId: finishedId, stage: "transcribe" } });
          if (transcribed.error !== null) {
            toast.error(transcribed.error);
            return;
          }
          const audited = await analyze({ data: { callId: finishedId, stage: "audit" } });
          if (audited.error !== null) {
            toast.error(audited.error);
          }
        } catch {
          toast.error("Automatic analysis could not finish. Retry from My Calls.");
        } finally {
          await qc.invalidateQueries({ queryKey: ["call-reviews"] });
        }
      })();
    }
    toast.success(`Logged: ${DISPOSITION_LABEL[d]}`);
    resetCall();
    setPhase("idle");
    setLead(null);
    setOpen(false);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["leads"] }),
      qc.invalidateQueries({ queryKey: ["calls"] }),
      qc.invalidateQueries({ queryKey: ["shift-metrics"] }),
      qc.invalidateQueries({ queryKey: ["queue"] }),
    ]);
    afterWrap.current?.();
    await navigate({ to: "/dialer" });
  };

  const elapsed = connectedAt === null ? 0 : Math.round((now - connectedAt) / 1000);
  const ringing = startedAt === null ? 0 : Math.round((now - startedAt) / 1000);
  const mode = supervision.data?.supervisor_mode ?? null;
  const supName = supervision.data?.supervisor?.full_name ?? "A supervisor";
  const locked = callProgressLocked(phase, busy);

  const setField = (key: keyof typeof emptyFields, value: string): void => {
    fieldsRef.current = { ...fieldsRef.current, [key]: value };
    setFields(fieldsRef.current);
    setDirty(true);
    setSaveStatus("Unsaved changes");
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

  const dialContact = async (contact: Lead): Promise<boolean> => {
    if (callProgressLocked(phase, busy)) {
      toast.warning("Finish your current call and disposition first.");
      return false;
    }
    resetCall();
    loadLead(contact);
    setOpen(true);
    if (contact.is_dnc) {
      toast.warning("Review the DNC warning and confirm documented consent before calling.");
      return false;
    }
    const started = await startCall(contact, fieldsFrom(contact));
    return started;
  };

  useEffect(() => {
    if (phase === "wrap_up" && callId !== null && location.pathname !== "/call-wrap-up") {
      void navigate({ to: "/call-wrap-up" });
    }
  }, [phase, callId, location.pathname, navigate]);
  useBlocker({
    shouldBlockFn: ({ next }) =>
      locked && next.pathname !== "/call-wrap-up" && next.pathname !== "/dialer",
    enableBeforeUnload: locked || dirty,
  });
  useEffect(() => {
    let timer: number | null = null;
    if (
      dirty &&
      lead !== null &&
      saveStatus !== "Save failed — retry" &&
      saveStatus !== "Saving…"
    ) {
      timer = window.setTimeout(() => {
        void saveDetails();
      }, 600);
    }
    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [dirty, lead, fields, saveStatus, saveDetails]);

  const workspace = (
    <div className="call-workspace">
      <div className="call-workspace-toolbar">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Headphones className="size-4" /> Your calling line
        </span>
        <Button
          variant="outline"
          className="gap-2 rounded-full bg-card text-xs"
          disabled={locked}
          onClick={() => {
            setLineOpen(true);
          }}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-2 rounded-full",
              sip.status === "registered"
                ? "bg-success"
                : sip.status === "failed"
                  ? "bg-destructive"
                  : sip.status === "connecting"
                    ? "bg-warning"
                    : "bg-muted-foreground",
            )}
          />
          <Cable className="size-3.5" />
          {sipStatusLabel(sip.status)}
        </Button>
      </div>
      {lead === null ? (
        <div>
          {campaignId === null || userId === null ? (
            <div className="space-y-3 p-5 text-sm">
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
              <ManualDialPad
                key={campaignId}
                campaignId={campaignId}
                userId={userId}
                leads={contacts.data ?? []}
                locked={locked}
                blockedReason={dialBlockedReason}
                liveLine={sip.status === "registered"}
                onContact={dialContact}
                onReview={openLead}
              />
            </>
          )}
        </div>
      ) : (
        <div className="call-contact-layout items-start p-4 sm:p-5">
          <div className="call-contact-header col-span-full min-w-0 rounded-2xl border border-info/15 bg-info/5 p-4">
            <Avatar className="size-12 rounded-xl">
              <AvatarFallback className="contact-avatar rounded-xl font-semibold">
                {fullName(lead)
                  .split(" ")
                  .slice(0, 2)
                  .map((part) => part.charAt(0))
                  .join("")}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="break-words text-lg font-semibold leading-tight">{fullName(lead)}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {lead.company === "" ? "Unknown company" : lead.company}
              </p>
              <Badge
                variant="secondary"
                className="call-campaign-chip mt-2 max-w-full whitespace-normal"
              >
                {campaigns.data?.find((campaign) => campaign.id === lead.campaign_id)?.name ??
                  "Selected campaign"}
              </Badge>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="call-contact-resource rounded-xl bg-card"
              asChild
            >
              <Link to="/campaign-library" search={{ campaign: lead.campaign_id }}>
                <BookOpen className="size-4" /> Campaign script & collateral
              </Link>
            </Button>
          </div>

          {lead.is_dnc && phase === "idle" ? (
            <div
              role="alert"
              className="col-span-full rounded-xl border-2 border-destructive bg-destructive/10 p-4"
            >
              <div className="flex items-center gap-2 font-semibold text-destructive">
                <ShieldAlert className="size-5" /> Do Not Call
              </div>
              <p className="mt-1 text-xs">
                This prospect asked not to be contacted. Calling may breach compliance rules.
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
                      I have documented consent to call this prospect and accept responsibility.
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

          {lead === null ? null : (
            <div className="space-y-3 rounded-2xl border border-border/70 bg-card p-4">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <BookOpen className="size-4 text-info" /> Contact details
              </p>
              <p className="text-xs text-muted-foreground">
                Complete these before saving your call outcome.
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
                  <AlertTriangle className="size-3.5" /> Complete all five prospect fields before
                  saving the disposition.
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
              <p role="status" className="text-xs text-muted-foreground">
                {saveStatus}
              </p>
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
                {phase === "idle" ? (
                  <Button
                    className="flex-[2] bg-success text-success-foreground hover:bg-success/90"
                    disabled={busy || dialBlockedReason !== null}
                    onClick={() => void startCall()}
                  >
                    <Phone className="size-4" />
                    {sip.status === "registered" ? "Call via PBX" : "Call"}
                  </Button>
                ) : null}
              </div>
            </div>
          )}

          {phase === "idle" ? (
            <section
              className="space-y-5 rounded-2xl border border-info/15 bg-info/5 p-5"
              aria-label="Contact overview"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-card text-info">
                  <Phone className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold">Next conversation</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Review your contact before dialing
                  </p>
                </div>
              </div>
              <p className="break-all text-xl font-semibold tracking-tight text-info">
                {fields.phone}
              </p>
              <dl className="space-y-4 border-t border-info/15 pt-4 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Contact</dt>
                  <dd className="mt-1 font-medium">{fullName(lead)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Company</dt>
                  <dd className="mt-1 break-words font-medium">
                    {fields.company === "" ? "Not added yet" : fields.company}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Job title</dt>
                  <dd className="mt-1 break-words font-medium">
                    {fields.job_title === "" ? "Not added yet" : fields.job_title}
                  </dd>
                </div>
              </dl>
              {lead.linkedin_url === "" ? null : (
                <a
                  href={
                    lead.linkedin_url.startsWith("http")
                      ? lead.linkedin_url
                      : `https://${lead.linkedin_url}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 text-xs font-medium text-info hover:underline"
                >
                  <ExternalLink className="size-3.5" /> Open LinkedIn profile
                </a>
              )}
              <p className="border-t border-info/15 pt-4 text-xs leading-5 text-muted-foreground">
                Your call, notes and outcome stay linked to this contact and campaign.
              </p>
            </section>
          ) : null}

          {phase === "ringing" || phase === "live" ? (
            <div className="space-y-4">
              <div className="call-session-summary">
                <p className="text-sm font-medium">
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
                <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums">
                  {formatDuration(phase === "ringing" ? ringing : elapsed)}
                </p>
                <p className="mt-2 text-sm text-white/90">{fields.phone}</p>
                {digits === "" ? null : <p className="mt-1 font-mono text-xs">{digits}</p>}
              </div>
              <p role="status" className="text-xs text-muted-foreground">
                Recording: {recordingStatus}
                {callKindRef.current === "simulation"
                  ? " · simulated line has no conversation recording"
                  : ""}
              </p>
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
              <div className="grid grid-cols-2 gap-2">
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
              </div>
              {phase === "ringing" || phase === "live" ? (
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
                className="h-12 w-full rounded-full"
                onClick={() => void endCall()}
              >
                <PhoneOff className="size-4" /> End call
              </Button>
            </div>
          ) : null}

          {phase === "wrap_up" ? (
            <div className="space-y-3 rounded-2xl border border-border/70 bg-card p-4">
              <div className="rounded-md bg-warning/20 px-3 py-2 text-xs font-medium text-warning-foreground">
                Call ended. Complete contact details, notes and disposition to continue.
              </div>
              <p role="status" className="text-sm">
                Recording: {recordingStatus}
                {recordingStatus === "unavailable" ? " — no conversation audio available" : ""}
              </p>
              {recordingStatus === "failed" && callId !== null ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    void uploadRecording(callId);
                  }}
                >
                  Retry recording upload
                </Button>
              ) : null}
              <fieldset className="space-y-1.5">
                <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Disposition
                </legend>
                <RadioGroup
                  value={disposition ?? ""}
                  onValueChange={(value) => {
                    const selected = DISPOSITIONS.find((option) => option === value);
                    if (selected !== undefined) {
                      setDisposition(selected);
                      setWrapError(null);
                    }
                  }}
                  aria-label="Disposition"
                  className="gap-1.5"
                >
                  {DISPOSITIONS.map((d) => (
                    <Label
                      key={d}
                      htmlFor={`disposition-${d}`}
                      className={cn(
                        "flex min-h-10 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted",
                        disposition === d &&
                          "border-primary bg-accent font-medium text-accent-foreground",
                        d === "dnc" &&
                          disposition === d &&
                          "border-destructive bg-destructive/10 text-destructive",
                      )}
                    >
                      <RadioGroupItem id={`disposition-${d}`} value={d} />
                      {DISPOSITION_LABEL[d]}
                    </Label>
                  ))}
                </RadioGroup>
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

          {phase === "idle" || lead.linkedin_url === "" ? null : (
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
  );
  const api: SoftphoneApi = {
    open,
    phase,
    locked,
    campaignId,
    lead,
    callId,
    workspace,
    dialContact,
    openLead,
    setOpen: (value) => {
      if (!value && locked) {
        toast.warning("Disconnect and save the disposition before closing.");
        return;
      }
      setOpen(value);
    },
    selectCampaign: (id) => {
      if (locked) {
        toast.warning("Finish this call first.");
        return;
      }
      if (id !== campaignId) {
        setCampaignId(id);
        setLead(null);
        resetCall();
      }
    },
    setAfterWrap: (fn) => {
      afterWrap.current = fn;
    },
  };
  const inline = location.pathname === "/dialer" || location.pathname === "/call-wrap-up";
  return (
    <SoftphoneContext.Provider value={api}>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">{children}</div>
        {inline ? null : (
          <aside
            aria-label="Softphone"
            aria-hidden={!open}
            inert={!open}
            className={cn(
              "softphone-panel fixed right-0 top-14 z-30 h-[calc(100dvh-3.5rem)] w-[380px] max-w-full overflow-y-auto border-l bg-card shadow-2xl",
              open
                ? "pointer-events-auto translate-x-0 opacity-100"
                : "pointer-events-none translate-x-full opacity-0",
            )}
          >
            <div className="flex items-center justify-between border-b p-4">
              <span className="font-semibold">Softphone</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close softphone"
                disabled={locked}
                onClick={() => {
                  setOpen(false);
                }}
              >
                <X className="size-4" />
              </Button>
            </div>
            {workspace}
          </aside>
        )}
      </div>
      {lineOpen ? (
        <SipConnectionDialog
          onClose={() => {
            setLineOpen(false);
          }}
        />
      ) : null}
    </SoftphoneContext.Provider>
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
        className={cn("h-11", error === undefined ? "" : "border-destructive")}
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
      className="call-control flex-col gap-2 text-xs"
      aria-pressed={active}
    >
      {icon}
      {label}
    </Button>
  );
}

function Keypad({
  onKey,
  onClear,
}: {
  onKey: (k: string) => void;
  onClear: () => void;
}): JSX.Element {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {TOUCH_KEYS.map(({ digit: k, letters }) => (
        <Button
          key={k}
          variant="outline"
          className="dial-key h-14 flex-col gap-0 text-base"
          onClick={() => {
            onKey(k);
          }}
          aria-label={`Key ${k}`}
        >
          <span>{k}</span>
          <span className="text-[10px] tracking-widest">{letters || " "}</span>
        </Button>
      ))}
      <Button variant="ghost" className="col-span-3 h-8 text-xs" onClick={onClear}>
        <Delete className="size-3.5" /> Clear digits
      </Button>
    </div>
  );
}
