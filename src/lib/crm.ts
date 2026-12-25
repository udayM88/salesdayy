import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

export type Lead = Database["public"]["Tables"]["leads"]["Row"];
export type Call = Database["public"]["Tables"]["calls"]["Row"];
export type Campaign = Database["public"]["Tables"]["campaigns"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Shift = Database["public"]["Tables"]["shifts"]["Row"];
export type Break = Database["public"]["Tables"]["breaks"]["Row"];
export type LeadStatus = Database["public"]["Enums"]["lead_status"];
export type Disposition = Database["public"]["Enums"]["call_disposition"];
export type AgentStatus = Database["public"]["Enums"]["agent_status"];
export type AppRole = Database["public"]["Enums"]["app_role"];

export const LEAD_STATUSES: ReadonlyArray<LeadStatus> = [
  "new",
  "contacted",
  "callback",
  "interested",
  "meeting_booked",
  "voicemail",
  "not_interested",
  "lost",
  "dnc",
];

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  callback: "Callback",
  interested: "Interested",
  meeting_booked: "Meeting Booked",
  voicemail: "Voicemail",
  not_interested: "Not Interested",
  lost: "Lost",
  dnc: "DNC",
};

export const DISPOSITIONS: ReadonlyArray<Disposition> = [
  "meeting_booked",
  "callback_requested",
  "voicemail",
  "not_interested",
  "lead_lost",
  "dnc",
];

export const DISPOSITION_LABEL: Record<Disposition, string> = {
  meeting_booked: "Interested / Meeting Booked",
  callback_requested: "Callback Requested",
  voicemail: "Voicemail",
  not_interested: "Not Interested",
  lead_lost: "Lead Lost",
  dnc: "DNC",
};

export const DISPOSITION_TO_STATUS: Record<Disposition, LeadStatus> = {
  meeting_booked: "meeting_booked",
  callback_requested: "callback",
  voicemail: "voicemail",
  not_interested: "not_interested",
  lead_lost: "lost",
  dnc: "dnc",
};

export const AGENT_STATUS_LABEL: Record<AgentStatus, string> = {
  offline: "Logged out",
  available: "Available",
  on_break: "On break",
  on_call: "On call",
};

// Statuses a BDR still works from the dialer queue.
export const QUEUE_STATUSES: ReadonlyArray<LeadStatus> = [
  "callback",
  "new",
  "voicemail",
  "contacted",
  "interested",
];

export const prospectSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required").max(80),
  last_name: z.string().trim().min(1, "Last name is required").max(80),
  job_title: z.string().trim().min(1, "Job title is required").max(120),
  linkedin_url: z
    .string()
    .trim()
    .min(1, "LinkedIn profile URL is required")
    .max(300)
    .regex(
      /^(https?:\/\/)?([a-z]{2,3}\.)?linkedin\.com\/(in|pub)\/[^\s/]+\/?$/iu,
      "Enter a LinkedIn profile URL like linkedin.com/in/name",
    ),
});

export type ProspectFields = z.infer<typeof prospectSchema>;
export type ProspectErrors = Partial<Record<keyof ProspectFields, string>>;

// Returns per-field errors; an empty object means the call may proceed.
export function validateProspect(fields: ProspectFields): ProspectErrors {
  const result = prospectSchema.safeParse(fields);
  const errors: ProspectErrors = {};
  if (result.success) {
    return errors;
  }
  for (const issue of result.error.issues) {
    const key = issue.path[0];
    if (
      key === "first_name" ||
      key === "last_name" ||
      key === "job_title" ||
      key === "linkedin_url"
    ) {
      errors[key] ??= issue.message;
    }
  }
  return errors;
}

export const wrapUpSchema = z.object({
  disposition: z.enum([
    "meeting_booked",
    "lead_lost",
    "dnc",
    "voicemail",
    "not_interested",
    "callback_requested",
  ]),
  notes: z.string().trim().min(3, "Add a short note about the call").max(2000),
});

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatHours(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function fullName(lead: Pick<Lead, "first_name" | "last_name">): string {
  const n = `${lead.first_name} ${lead.last_name}`.trim();
  return n === "" ? "Unnamed prospect" : n;
}

export function secondsBetween(start: string, end: string | null, now: number): number {
  const endMs = end === null ? now : new Date(end).getTime();
  return Math.max(0, Math.round((endMs - new Date(start).getTime()) / 1000));
}

export type ShiftTotals = { total: number; onBreak: number; worked: number };

// Worked seconds in a shift, excluding break time.
export function shiftWorkSeconds(
  shift: Pick<Shift, "clock_in" | "clock_out">,
  breaks: Array<Pick<Break, "started_at" | "ended_at">>,
  now: number,
): ShiftTotals {
  const start = new Date(shift.clock_in).getTime();
  const end = Math.min(now, shift.clock_out === null ? now : new Date(shift.clock_out).getTime());
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return { total: 0, onBreak: 0, worked: 0 };
  }
  const total = Math.round((end - start) / 1000);
  const windows = breaks
    .flatMap((item) => {
      const from = Math.max(start, new Date(item.started_at).getTime());
      const to = Math.min(end, item.ended_at === null ? end : new Date(item.ended_at).getTime());
      return Number.isFinite(from) && Number.isFinite(to) && to > from
        ? [{ start: from, end: to }]
        : [];
    })
    .toSorted((a, b) => a.start - b.start);
  let milliseconds = 0;
  let previousEnd = start;
  for (const item of windows) {
    milliseconds += Math.max(0, item.end - Math.max(item.start, previousEnd));
    previousEnd = Math.max(previousEnd, item.end);
  }
  const onBreak = Math.min(total, Math.round(milliseconds / 1000));
  return { total, onBreak, worked: Math.max(0, total - onBreak) };
}

export type CallStats = {
  calls: number;
  connected: number;
  connectRate: number;
  avgTalk: number;
  meetings: number;
};

export function callStats(
  calls: Array<Pick<Call, "connected" | "talk_seconds" | "disposition">>,
): CallStats {
  const connected = calls.filter((c) => c.connected);
  const talk = connected.reduce((sum, c) => sum + c.talk_seconds, 0);
  return {
    calls: calls.length,
    connected: connected.length,
    connectRate: calls.length === 0 ? 0 : connected.length / calls.length,
    avgTalk: connected.length === 0 ? 0 : talk / connected.length,
    meetings: calls.filter((c) => c.disposition === "meeting_booked").length,
  };
}

const HEADER_ALIASES = new Map<string, keyof ImportedLead>([
  ["firstname", "first_name"],
  ["first", "first_name"],
  ["lastname", "last_name"],
  ["last", "last_name"],
  ["surname", "last_name"],
  ["jobtitle", "job_title"],
  ["title", "job_title"],
  ["jt", "job_title"],
  ["role", "job_title"],
  ["linkedin", "linkedin_url"],
  ["linkedinurl", "linkedin_url"],
  ["linkedinprofile", "linkedin_url"],
  ["company", "company"],
  ["companyname", "company"],
  ["account", "company"],
  ["phone", "phone"],
  ["phonenumber", "phone"],
  ["mobile", "phone"],
  ["email", "email"],
  ["emailaddress", "email"],
  ["notes", "notes"],
]);

export type ImportedLead = {
  first_name: string;
  last_name: string;
  job_title: string;
  linkedin_url: string;
  company: string;
  phone: string;
  email: string;
  notes: string;
};

// Maps spreadsheet rows to contacts; research may contain only an email or LinkedIn URL.
export type ImportCell = string | number | boolean | Date | null | undefined;
export type ImportResult = { leads: Array<ImportedLead>; skipped: number };

export function mapImportRows(rows: Array<Record<string, ImportCell>>): ImportResult {
  const leads: Array<ImportedLead> = [];
  let skipped = 0;
  for (const row of rows) {
    const lead: ImportedLead = {
      first_name: "",
      last_name: "",
      job_title: "",
      linkedin_url: "",
      company: "",
      phone: "",
      email: "",
      notes: "",
    };
    for (const [header, value] of Object.entries(row)) {
      const key = HEADER_ALIASES.get(header.toLowerCase().replaceAll(/[^a-z]/gu, ""));
      if (key !== undefined && value !== null && value !== undefined) {
        lead[key] = String(value).trim().slice(0, 300);
      }
    }
    if (
      lead.first_name === "" &&
      lead.last_name === "" &&
      lead.phone === "" &&
      lead.email === "" &&
      lead.linkedin_url === ""
    ) {
      skipped += 1;
      continue;
    }
    leads.push(lead);
  }
  return { leads, skipped };
}
