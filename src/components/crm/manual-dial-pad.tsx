import { useState } from "react";
import { TOUCH_KEYS, directoryMatch } from "@/lib/touch-tone";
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
  const matches = campaignContacts(leads, campaignId, userId).filter((lead) =>
    directoryMatch(fullName(lead), lead.phone, number),
  );
  return (
    <div className="max-w-lg space-y-3 rounded-lg border bg-card p-4">
      <h2 className="font-medium">Make a call</h2>
      <div className="space-y-3">
        <Label htmlFor="dial-number">Number or name</Label>
        <Input
          id="dial-number"
          type="text"
          value={number}
          disabled={disabled}
          placeholder="Number, extension or contact name"
          onChange={(event) => {
            setNumber(event.target.value);
          }}
        />
        <div className="grid grid-cols-3 gap-2">
          {TOUCH_KEYS.map(({ digit: key, letters }) => (
            <Button
              key={key}
              variant="outline"
              className="h-16 flex-col gap-0 text-xl"
              aria-label={`Dial ${key}`}
              disabled={disabled}
              onClick={() => {
                setNumber((current) => (current + key).slice(0, 30));
              }}
            >
              <span>{key}</span>
              <span className="text-[10px] tracking-widest text-muted-foreground">
                {letters || " "}
              </span>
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
          disabled={disabled || dialNumberError(number) !== null}
          onClick={() => {
            capture.mutate();
          }}
        >
          <Phone className="size-4" />
          {capture.isPending ? "Saving number…" : "Call number"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Start calling now and complete contact details while the line connects.
        </p>
      </div>
      {matches.length === 0 ? null : (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Campaign directory · {matches.length} matches
          </p>
          {matches.slice(0, 20).map((contact) => (
            <Button
              key={contact.id}
              variant="outline"
              className="h-auto w-full justify-start whitespace-normal text-left"
              disabled={disabled}
              onClick={() => {
                onContact(contact);
              }}
            >
              <span>
                {fullName(contact)}
                <span className="block text-xs text-muted-foreground">
                  {contact.company} · {contact.phone}
                  {contact.is_dnc ? " · DNC" : ""}
                </span>
              </span>
            </Button>
          ))}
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
