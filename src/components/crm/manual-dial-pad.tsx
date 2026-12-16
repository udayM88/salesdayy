import { useState } from "react";
import type { JSX } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Delete, Phone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fullName } from "@/lib/crm";
import type { Lead } from "@/lib/crm";
import { allContacts } from "@/lib/research";
import {
  campaignContacts,
  dialNumberError,
  matchingDialContact,
  normalizeDialNumber,
} from "@/lib/manual-dial";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#", "+"];

export function ManualDialPad({
  campaignId,
  userId,
  leads,
  locked,
  onContact,
}: {
  campaignId: string;
  userId: string;
  leads: Array<Lead>;
  locked: boolean;
  onContact: (lead: Lead) => void;
}): JSX.Element {
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [byName, setByName] = useState(false);
  const qc = useQueryClient();
  const capture = useMutation({
    mutationFn: async (): Promise<Lead> => {
      const validation = dialNumberError(number);
      if (validation !== null) {
        throw new Error(validation);
      }
      const contacts = await allContacts(null);
      const scoped = campaignContacts(contacts, campaignId, userId);
      const existing = matchingDialContact(scoped, number);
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
        .insert({
          campaign_id: campaignId,
          assigned_to: userId,
          phone: normalizeDialNumber(number),
        })
        .select("*")
        .single();
      if (error !== null) {
        throw new Error("Couldn't save this number. Check campaign access and try again.");
      }
      return data;
    },
    onSuccess: async (contact) => {
      await qc.invalidateQueries({ queryKey: ["leads"] });
      onContact(contact);
      setNumber("");
    },
  });
  const disabled = locked || capture.isPending;
  const matches = campaignContacts(leads, campaignId, userId).filter(
    (lead) =>
      name.trim() !== "" && fullName(lead).toLowerCase().includes(name.trim().toLowerCase()),
  );
  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="font-medium">Make a call</h2>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant={byName ? "outline" : "secondary"}
          disabled={disabled}
          aria-pressed={!byName}
          onClick={() => {
            setByName(false);
          }}
        >
          Dial number
        </Button>
        <Button
          variant={byName ? "secondary" : "outline"}
          disabled={disabled}
          aria-pressed={byName}
          onClick={() => {
            setByName(true);
          }}
        >
          Dial by name
        </Button>
      </div>
      {byName ? (
        <div className="space-y-2">
          <Label htmlFor="dial-name">Contact name</Label>
          <Input
            id="dial-name"
            value={name}
            disabled={disabled}
            placeholder="Search this campaign…"
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
          {matches.slice(0, 20).map((lead) => (
            <Button
              key={lead.id}
              variant="outline"
              className="h-auto w-full justify-start whitespace-normal text-left"
              disabled={disabled}
              onClick={() => {
                onContact(lead);
              }}
            >
              <span>
                {fullName(lead)}
                <span className="block text-xs text-muted-foreground">
                  {lead.company} · {lead.phone}
                  {lead.is_dnc ? " · DNC" : ""}
                </span>
              </span>
            </Button>
          ))}
          <p className="text-xs text-muted-foreground">
            {name.trim() === ""
              ? "Search your contacts in the selected campaign."
              : `${matches.length} matching contacts in this campaign.`}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <Label htmlFor="dial-number">Phone number</Label>
          <Input
            id="dial-number"
            type="tel"
            value={number}
            disabled={disabled}
            placeholder="Phone number or extension"
            onChange={(event) => {
              setNumber(event.target.value);
            }}
          />
          <div className="grid grid-cols-3 gap-2">
            {KEYS.map((key) => (
              <Button
                key={key}
                variant="outline"
                className="h-11 text-lg"
                aria-label={`Dial ${key}`}
                disabled={disabled}
                onClick={() => {
                  setNumber((current) => (current + key).slice(0, 30));
                }}
              >
                {key}
              </Button>
            ))}
            <Button
              variant="ghost"
              className="col-span-2"
              aria-label="Delete last digit"
              disabled={disabled}
              onClick={() => {
                setNumber((current) => current.slice(0, -1));
              }}
            >
              <Delete className="size-4" /> Backspace
            </Button>
          </div>
          {capture.error === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {capture.error.message}
            </p>
          )}
          <Button
            className="w-full"
            disabled={disabled || number.trim() === ""}
            onClick={() => {
              capture.mutate();
            }}
          >
            <Phone className="size-4" />
            {capture.isPending ? "Saving number…" : "Call number"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Your number is saved in this campaign. Complete prospect details before the line
            connects.
          </p>
        </div>
      )}
      {locked ? (
        <p role="status" className="text-xs text-muted-foreground">
          Disconnect and save your call outcome before dialing another record.
        </p>
      ) : null}
    </div>
  );
}
