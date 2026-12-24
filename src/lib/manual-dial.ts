import { validateProspect } from "@/lib/crm";
import type { Lead, ProspectErrors, ProspectFields } from "@/lib/crm";

export function normalizeDialNumber(value: string): string {
  return value.trim().replaceAll(/[\s().-]/gu, "");
}

export function dialNumberError(value: string): string | null {
  return /^\+?[0-9*#]{2,30}$/u.test(normalizeDialNumber(value))
    ? null
    : "Enter a phone number or PBX extension (2–30 digits).";
}

export function appendDialKey(value: string, key: string): string {
  if (!/^[0-9*#+]$/u.test(key)) {
    return value;
  }
  const normalized = normalizeDialNumber(value);
  const current = /^\+?[0-9*#]*$/u.test(normalized) ? normalized : "";
  if (key === "+") {
    return current.startsWith("+") ? current : `+${current}`;
  }
  const limit = current.startsWith("+") ? 31 : 30;
  return (current + key).slice(0, limit);
}

export function dialProspectErrors(
  fields: ProspectFields & { company: string },
): ProspectErrors & { company?: string } {
  const errors: ProspectErrors & { company?: string } = validateProspect(fields);
  if (fields.company.trim() === "") {
    errors.company = "Company name is required";
  }
  return errors;
}

export function campaignContacts(
  leads: Array<Lead>,
  campaignId: string | null,
  userId: string,
): Array<Lead> {
  return leads.filter((lead) => lead.campaign_id === campaignId && lead.assigned_to === userId);
}

export function matchingDialContact(leads: Array<Lead>, number: string): Lead | null {
  const normalized = normalizeDialNumber(number);
  return leads.find((lead) => normalizeDialNumber(lead.phone) === normalized) ?? null;
}

export function callProgressLocked(phase: string, busy: boolean): boolean {
  return phase !== "idle" || busy;
}
