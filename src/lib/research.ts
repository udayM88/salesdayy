import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { Lead } from "@/lib/crm";

export const researchSchema = z
  .object({
    first_name: z.string().trim(),
    last_name: z.string().trim(),
    job_title: z.string().trim(),
    linkedin_url: z.string().trim(),
    company: z.string().trim(),
    phone: z.string().trim(),
    email: z.string().trim(),
    notes: z.string().trim(),
    campaign_id: z.uuid("Select a campaign"),
  })
  .refine(
    (contact) =>
      [
        contact.first_name,
        contact.last_name,
        contact.phone,
        contact.email,
        contact.linkedin_url,
      ].some((value) => value !== ""),
    "Enter a name, phone, email or LinkedIn URL to identify this contact.",
  );

export function qualityDecisionError(
  previous: string,
  next: string,
  feedback: string,
): string | null {
  if (next === "delivered" && previous !== "approved" && previous !== "qualified") {
    return "Approve or qualify the lead before marking it delivered.";
  }
  if (
    (next === "returned" || next === "qualified" || next === "disqualified") &&
    feedback.trim() === ""
  ) {
    return "Add quality feedback for this decision.";
  }
  if (
    (next === "approved" || next === "qualified" || next === "disqualified") &&
    previous !== "pending" &&
    previous !== "returned"
  ) {
    return "This quality decision has already been made.";
  }
  return null;
}

function cell(value: string): string {
  return `"${(/^\s*[=+@-]/u.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
}

export function contactsCsv(rows: Array<Lead>): string {
  const columns: Array<keyof Lead> = [
    "id",
    "campaign_id",
    "assigned_to",
    "first_name",
    "last_name",
    "job_title",
    "linkedin_url",
    "company",
    "phone",
    "email",
    "status",
    "is_dnc",
    "notes",
    "last_called_at",
    "callback_at",
    "created_at",
  ];
  return (
    "\uFEFF" +
    [
      columns.join(","),
      ...rows.map((row) => columns.map((key) => cell(String(row[key] ?? ""))).join(",")),
    ].join("\r\n")
  );
}

async function contactPage(
  campaignId: string | null,
  fromISO: string | null,
  toISO: string | null,
  lastId: string | null,
  rows: Array<Lead>,
): Promise<Array<Lead>> {
  let query = supabase.from("leads").select("*").order("id").limit(500);
  if (campaignId !== null) {
    query = query.eq("campaign_id", campaignId);
  }
  if (fromISO !== null) {
    query = query.gte("created_at", fromISO);
  }
  if (toISO !== null) {
    query = query.lt("created_at", toISO);
  }
  if (lastId !== null) {
    query = query.gt("id", lastId);
  }
  const { data, error } = await query;
  if (error !== null) {
    throw error;
  }
  const last = data.at(-1);
  if (last === undefined) {
    return rows;
  }
  rows.push(...data);
  return contactPage(campaignId, fromISO, toISO, last.id, rows);
}

export function allContacts(
  campaignId: string | null,
  fromISO: string | null = null,
  toISO: string | null = null,
): Promise<Array<Lead>> {
  return contactPage(campaignId, fromISO, toISO, null, []);
}

export type ContactExportRow = { contact: Lead; campaign: string; agent: string; quality: string };

export function contactExportCsv(rows: Array<ContactExportRow>): string {
  const header = [
    "ID",
    "First name",
    "Last name",
    "Job title",
    "Company",
    "Phone",
    "Email",
    "LinkedIn",
    "Campaign",
    "Assigned BDR",
    "Lead status",
    "Quality",
    "DNC",
    "Notes",
    "Created at",
    "Last called at",
    "Callback at",
    "Callback state",
    "Callback reason",
  ];
  const lines = rows.map(({ contact, campaign, agent, quality }) =>
    [
      contact.id,
      contact.first_name,
      contact.last_name,
      contact.job_title,
      contact.company,
      contact.phone,
      contact.email,
      contact.linkedin_url,
      campaign,
      agent,
      contact.status,
      quality,
      contact.is_dnc ? "Yes" : "No",
      contact.notes,
      contact.created_at,
      contact.last_called_at ?? "",
      contact.callback_at ?? "",
      contact.callback_state,
      contact.callback_reason,
    ]
      .map((value) => cell(value))
      .join(","),
  );
  return `\uFEFF${[header.join(","), ...lines].join("\r\n")}`;
}
