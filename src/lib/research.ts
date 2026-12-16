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
  if (next === "delivered" && previous !== "approved") {
    return "Approve the lead before marking it delivered.";
  }
  if (next === "returned" && feedback.trim() === "") {
    return "Add quality feedback before returning a lead.";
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
  lastId: string | null,
  rows: Array<Lead>,
): Promise<Array<Lead>> {
  let query = supabase.from("leads").select("*").order("id").limit(500);
  if (campaignId !== null) {
    query = query.eq("campaign_id", campaignId);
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
  return contactPage(campaignId, last.id, rows);
}

export function allContacts(campaignId: string | null): Promise<Array<Lead>> {
  return contactPage(campaignId, null, []);
}
