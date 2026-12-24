import { useState } from "react";
import { TOUCH_KEYS, directoryMatch } from "@/lib/touch-tone";
import type { JSX } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Delete,
  LoaderCircle,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LeadStatusBadge } from "@/components/crm/page-bits";
import { fullName } from "@/lib/crm";
import type { Lead } from "@/lib/crm";
import { dialContactStore } from "@/lib/dial-contact-store";
import type { DialContactStore } from "@/lib/dial-contact-store";
import { campaignContacts, appendDialKey, dialNumberError } from "@/lib/manual-dial";

export function ManualDialPad({
  campaignId,
  userId,
  leads,
  locked,
  blockedReason = null,
  liveLine = false,
  contactStore = dialContactStore,
  onReview,
  onContact,
}: {
  campaignId: string;
  userId: string;
  leads: Array<Lead>;
  locked: boolean;
  blockedReason?: string | null;
  liveLine?: boolean;
  contactStore?: DialContactStore;
  onReview?: (lead: Lead) => void;
  onContact: (lead: Lead) => Promise<boolean>;
}): JSX.Element {
  const [number, setNumber] = useState("");
  const [directoryTab, setDirectoryTab] = useState("all");
  const qc = useQueryClient();
  const beginCall = async (contact: Lead): Promise<Lead> => {
    const started = await onContact(contact);
    if (!started) {
      throw new Error("Call did not start. Check your line and calling status, then retry.");
    }
    return contact;
  };
  const capture = useMutation({
    mutationFn: async (): Promise<Lead> => {
      const validation = dialNumberError(number);
      if (validation !== null) {
        throw new Error(validation);
      }
      if (blockedReason !== null) {
        throw new Error(blockedReason);
      }
      const contact = await contactStore.resolve(campaignId, userId, number);
      return beginCall(contact);
    },
    onSuccess: () => {
      setNumber("");
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["leads"] });
    },
  });
  const disabled = locked || capture.isPending;
  const matches = campaignContacts(leads, campaignId, userId).filter(
    (lead) => number.trim() === "" || directoryMatch(fullName(lead), lead.phone, number),
  );
  const visibleContacts = matches.filter((contact) => directoryTab !== "ready" || !contact.is_dnc);
  return (
    <div className="manual-dial-layout">
      <section className="dial-pad-surface" aria-label="Phone dial pad">
        <div className="dial-pad-header flex items-center gap-3 px-5 py-4">
          <span className="grid size-10 place-items-center rounded-xl border border-white/25 bg-white/15">
            <PhoneCall className="size-5" />
          </span>
          <div>
            <h2 className="font-semibold">Make a call</h2>
            <p className="text-xs text-white/85">Your campaign calling line</p>
          </div>
        </div>
        <form
          aria-label="Dial a phone number"
          className="space-y-4 p-4 sm:p-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!disabled && blockedReason === null && dialNumberError(number) === null) {
              capture.mutate();
            }
          }}
          onKeyDown={(event) => {
            if (
              disabled ||
              event.ctrlKey ||
              event.metaKey ||
              event.altKey ||
              event.target === event.currentTarget.querySelector("input")
            ) {
              return;
            }
            if (/^[0-9*#+]$/u.test(event.key)) {
              event.preventDefault();
              setNumber((current) => appendDialKey(current, event.key));
            } else if (event.key === "Backspace") {
              event.preventDefault();
              setNumber((current) => current.slice(0, -1));
            } else if (event.key === "Escape") {
              event.preventDefault();
              setNumber("");
            }
          }}
        >
          <Label htmlFor="dial-number" className="text-xs font-semibold">
            Number or contact name
          </Label>
          <Input
            id="dial-number"
            type="text"
            value={number}
            disabled={disabled}
            placeholder="Type a number or name"
            autoComplete="off"
            spellCheck={false}
            aria-describedby="dial-help"
            className="h-12 rounded-xl bg-card text-base shadow-none"
            onChange={(event) => {
              setNumber(event.target.value);
            }}
          />
          <div className="grid grid-cols-3 gap-2">
            {TOUCH_KEYS.map(({ digit: key, letters }) => (
              <Button
                key={key}
                type="button"
                variant="outline"
                className="dial-key flex-col gap-0 text-xl"
                aria-label={`Dial ${key}`}
                disabled={disabled}
                onClick={() => {
                  setNumber((current) => appendDialKey(current, key));
                }}
              >
                <span>{key}</span>
                <span className="text-[10px] tracking-widest text-muted-foreground">
                  {letters || " "}
                </span>
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-9 px-2 text-xs text-muted-foreground"
              aria-label="Add international prefix"
              disabled={disabled || number.startsWith("+")}
              onClick={() => {
                setNumber((current) => appendDialKey(current, "+"));
              }}
            >
              <Plus className="size-3.5" /> Prefix
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9 px-2 text-xs text-muted-foreground"
              aria-label="Delete last digit"
              disabled={disabled || number === ""}
              onClick={() => {
                setNumber((current) => current.slice(0, -1));
              }}
            >
              <Delete className="size-4" /> Delete
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9 px-2 text-xs text-muted-foreground"
              aria-label="Clear dialed number"
              disabled={disabled || number === ""}
              onClick={() => {
                setNumber("");
              }}
            >
              <X className="size-3.5" /> Clear
            </Button>
          </div>
          {capture.error === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {capture.error.message}
            </p>
          )}
          {blockedReason === null ? null : (
            <p
              role="status"
              className="rounded-xl border border-warning/25 bg-warning/15 px-3 py-2 text-xs leading-5 text-warning-foreground"
            >
              {blockedReason}
            </p>
          )}
          <Button
            type="submit"
            className="h-12 w-full rounded-full bg-info text-info-foreground shadow-none hover:bg-info/90"
            disabled={disabled || blockedReason !== null || dialNumberError(number) !== null}
          >
            {capture.isPending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Phone className="size-4" />
            )}
            {capture.isPending ? "Starting call…" : "Call number"}
          </Button>
          <p id="dial-help" className="text-center text-xs leading-5 text-muted-foreground">
            {liveLine
              ? "Connected PBX line. Enter a number and press Call or Enter."
              : "Simulated line. Connect a PBX for external calls."}
          </p>
        </form>
        {locked ? (
          <p role="status" className="px-5 pb-5 text-xs text-muted-foreground">
            Disconnect and save your call outcome before dialing another record.
          </p>
        ) : null}
      </section>
      <section className="call-directory" aria-label="Campaign contact directory">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground">
              <Users className="size-5" />
            </span>
            <div>
              <h2 className="font-semibold">Campaign contacts</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Find someone and start a conversation
              </p>
            </div>
          </div>
          <Badge variant="secondary" className="rounded-full tabular-nums">
            {matches.length}
          </Badge>
        </div>
        <Tabs value={directoryTab} onValueChange={setDirectoryTab}>
          <TabsList
            className="call-directory-tabs mb-4 grid h-11 w-full grid-cols-2 rounded-xl"
            aria-label="Filter contacts"
          >
            <TabsTrigger value="all" className="h-9 rounded-lg">
              Directory
            </TabsTrigger>
            <TabsTrigger value="ready" className="h-9 rounded-lg">
              Without DNC
            </TabsTrigger>
          </TabsList>
          <TabsContent value={directoryTab} className="mt-0">
            <p role="status" className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
              <Search className="size-3.5 shrink-0" />
              {number === ""
                ? `${visibleContacts.length} contacts in this campaign`
                : `${visibleContacts.length} matching contacts`}
            </p>
            {visibleContacts.length === 0 ? (
              <div className="grid min-h-56 place-items-center rounded-xl border border-dashed p-6 text-center">
                <div>
                  <Users className="mx-auto mb-3 size-7 text-muted-foreground" />
                  <p className="text-sm font-medium">
                    {number === "" ? "No contacts here yet" : "No matching contacts"}
                  </p>
                  <p className="mt-2 max-w-xs text-xs leading-5 text-muted-foreground">
                    {number === ""
                      ? "Use the dial pad to call a number, or add contacts to this campaign."
                      : "Try a different name or number in the dial pad."}
                  </p>
                </div>
              </div>
            ) : (
              <ScrollArea className="h-[400px] pr-3">
                <div className="space-y-2">
                  {visibleContacts.slice(0, 20).map((contact, index) => (
                    <Button
                      key={contact.id}
                      variant="ghost"
                      className="h-auto w-full justify-start gap-3 rounded-xl border border-border/70 bg-secondary/30 p-3 text-left hover:border-info/30 hover:bg-info/10"
                      aria-label={`${blockedReason === null ? "Call" : "Review"} ${fullName(contact)}`}
                      disabled={disabled || (blockedReason !== null && onReview === undefined)}
                      onClick={() => {
                        if (blockedReason !== null && onReview !== undefined) {
                          onReview(contact);
                          return;
                        }
                        void onContact(contact);
                      }}
                    >
                      <Avatar className="size-11 rounded-xl">
                        <AvatarFallback
                          data-tone={index % 2 === 0 ? "blue" : "violet"}
                          className="contact-avatar rounded-xl text-sm"
                        >
                          {fullName(contact)
                            .split(" ")
                            .slice(0, 2)
                            .map((part) => part.charAt(0))
                            .join("")}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {fullName(contact)}
                        </span>
                        <span className="mt-1 block truncate text-xs font-normal text-muted-foreground">
                          {contact.company === "" ? contact.phone : contact.company}
                        </span>
                        {contact.company === "" ? null : (
                          <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">
                            {contact.phone}
                          </span>
                        )}
                        <span className="mt-2 block">
                          <LeadStatusBadge status={contact.is_dnc ? "dnc" : contact.status} />
                        </span>
                      </span>
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-info">
                        {blockedReason === null ? (
                          <Phone className="size-4" />
                        ) : (
                          <ArrowUpRight className="size-4" />
                        )}
                      </span>
                    </Button>
                  ))}
                </div>
              </ScrollArea>
            )}
            {visibleContacts.length > 20 ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Showing the first 20 contacts. Search by name or number to narrow the list.
              </p>
            ) : null}
          </TabsContent>
        </Tabs>
      </section>
    </div>
  );
}
