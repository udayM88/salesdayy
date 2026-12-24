import { supabase } from "@/integrations/supabase/client";
import { allContacts } from "@/lib/research";
import { campaignContacts, matchingDialContact, normalizeDialNumber } from "@/lib/manual-dial";
import type { Lead } from "@/lib/crm";

export interface DialContactStore {
  resolve: (campaignId: string, userId: string, number: string) => Promise<Lead>;
}

async function resolveContact(campaignId: string, userId: string, number: string): Promise<Lead> {
  const contacts = await allContacts(null);
  const existing = matchingDialContact(campaignContacts(contacts, campaignId, userId), number);
  if (existing !== null) {
    return existing;
  }
  const dnc = contacts.find(
    (contact) =>
      contact.is_dnc && normalizeDialNumber(contact.phone) === normalizeDialNumber(number),
  );
  if (dnc !== undefined) {
    throw new Error(
      "This number is on the Do Not Call list. Open its existing contact to review consent; do not create a duplicate.",
    );
  }
  const { data, error } = await supabase
    .from("leads")
    .insert({ campaign_id: campaignId, assigned_to: userId, phone: normalizeDialNumber(number) })
    .select("*")
    .single();
  if (error !== null) {
    throw new Error("Couldn't save this number. Check campaign access and try again.");
  }
  return data;
}

export const dialContactStore: DialContactStore = { resolve: resolveContact };
