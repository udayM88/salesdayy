import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-auth";
import { useCampaigns } from "@/hooks/use-crm-data";
import { researchSchema } from "@/lib/research";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const fields = [
  { key: "first_name", label: "First name" },
  { key: "last_name", label: "Last name" },
  { key: "job_title", label: "Job title" },
  { key: "linkedin_url", label: "LinkedIn URL" },
  { key: "company", label: "Company" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email" },
];

export function ResearchIntake(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const campaigns = useCampaigns();
  const { me } = useMe();
  const qc = useQueryClient();
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
          setError(null);
        }}
      >
        Add researched contact
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) {
            setOpen(value);
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add researched contact</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Save research now, even if incomplete. First name, last name, job title and LinkedIn
            must be completed before finishing call wrap-up.
          </p>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const result = researchSchema.safeParse(
                Object.fromEntries(new FormData(event.currentTarget)),
              );
              if (!result.success) {
                setError(result.error.issues[0]?.message ?? "Check the contact details.");
                return;
              }
              if (me === null || me === undefined) {
                return;
              }
              setBusy(true);
              setError(null);
              void supabase
                .from("leads")
                .insert({ ...result.data, assigned_to: me.role === "bdr" ? me.profile.id : null })
                .then(async ({ error: saveError }) => {
                  setBusy(false);
                  if (saveError !== null) {
                    setError(
                      "Contact could not be saved. Check the campaign is active and try again.",
                    );
                    return null;
                  }
                  await qc.invalidateQueries({ queryKey: ["leads"] });
                  setOpen(false);
                  toast.success("Researched contact saved.");
                  return null;
                });
            }}
          >
            <Label htmlFor="research-campaign">Campaign</Label>
            <Select name="campaign_id" required disabled={busy}>
              <SelectTrigger id="research-campaign" className="h-10 w-full">
                <SelectValue placeholder="Select a campaign" />
              </SelectTrigger>
              <SelectContent>
                {(campaigns.data ?? [])
                  .filter((c) => c.status === "active")
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((field) => (
                <div key={field.key} className="space-y-1">
                  <Label htmlFor={`research-${field.key}`}>{field.label}</Label>
                  <Input id={`research-${field.key}`} name={field.key} maxLength={300} />
                </div>
              ))}
            </div>
            <Label htmlFor="research-notes">Research notes</Label>
            <Textarea id="research-notes" name="notes" maxLength={2000} />
            {error === null ? null : (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save contact"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
