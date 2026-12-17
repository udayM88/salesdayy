import { useState } from 'react';
import type { JSX } from 'react';
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { allContacts, contactExportCsv } from "@/lib/research";
import { allQualityReviews } from "@/lib/quality-data";
import { saveDownload } from "@/lib/call-review-export";
import { dateRange } from "@/lib/operations";
import type { Campaign, Profile } from "@/lib/crm";

export function DataExport({
  campaigns,
  bdrs,
}: {
  campaigns: Array<Campaign>;
  bdrs: Array<Profile>;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [campaign, setCampaign] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const matching = (): ReturnType<typeof allContacts> => {
    const range = from !== "" && to !== "" ? dateRange("custom", from, to) : null;
    return allContacts(
      campaign === "all" ? null : campaign,
      range?.fromISO ?? null,
      range?.toISO ?? null,
    );
  };
  const preview = async (): Promise<void> => {
    setBusy(true);
    try {
      const rows = await matching();
      setCount(rows.length);
    } catch {
      toast.error("Matching contacts could not be counted.");
    } finally {
      setBusy(false);
    }
  };
  const download = async (): Promise<void> => {
    setBusy(true);
    try {
      const [contacts, quality] = await Promise.all([matching(), allQualityReviews()]);
      if (contacts.length === 0) {
        setCount(0);
        toast.error("No contacts match these export filters.");
        return;
      }
      const rows = contacts.map((contact) => {
        const latest = quality
          .filter((item) => item.lead_id === contact.id)
          .toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0];
        return {
          contact,
          campaign: campaigns.find((item) => item.id === contact.campaign_id)?.name ?? "",
          agent: bdrs.find((item) => item.id === contact.assigned_to)?.full_name ?? "Unassigned",
          quality:
            latest === undefined
              ? "Not submitted"
              : latest.status === "delivered"
                ? `Delivered · ${latest.delivery_route ?? ""}`
                : latest.status,
        };
      });
      saveDownload(
        new Blob([contactExportCsv(rows)], { type: "text/csv;charset=utf-8" }),
        `data-${campaign}-${from || "all"}-${to || "all"}.csv`,
      );
      setCount(rows.length);
      toast.success(`Exported ${rows.length} contacts.`);
      setOpen(false);
    } catch {
      toast.error("Export failed. No file was created.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setCount(null);
          setOpen(true);
        }}
      >
        <Download className="size-4" />
        Export contacts
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Export Data</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Dates filter the contact’s creation date in India time. Every matching contact is
            included, not just the visible page.
          </p>
          <div className="space-y-1.5">
            <Label>Campaign</Label>
            <Select
              value={campaign}
              onValueChange={(value) => {
                setCampaign(value);
                setCount(null);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All campaigns</SelectItem>
                {campaigns.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="export-from">Created from</Label>
              <Input
                id="export-from"
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setCount(null);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="export-to">Created through</Label>
              <Input
                id="export-to"
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                  setCount(null);
                }}
              />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            {(from === "") === (to === "")
              ? count === null
                ? "Preview the matching count before export."
                : `${count} matching contacts.`
              : "Choose both dates, or leave both empty for all dates."}
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy || (from === "") !== (to === "")}
              onClick={() => void preview()}
            >
              Preview count
            </Button>
            <Button
              disabled={busy || (from === "") !== (to === "")}
              onClick={() => void download()}
            >
              {busy ? "Working…" : "Download CSV"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
