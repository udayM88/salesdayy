import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AdminOnly, Empty, PageHeader } from "@/components/crm/page-bits";
import { useMe } from "@/hooks/use-auth";
import { useBdrs, useCampaigns, useLeads } from "@/hooks/use-crm-data";
import type { Campaign } from "@/lib/crm";
import { splitBatch } from "@/lib/queue";

export const Route = createFileRoute("/_app/campaigns")({
  head: () => ({
    meta: [
      { title: "Campaigns — PulseDial" },
      {
        name: "description",
        content: "Manage outbound campaigns and distribute leads across your team.",
      },
      { property: "og:title", content: "Campaigns — PulseDial" },
      {
        property: "og:description",
        content: "Manage outbound campaigns and distribute leads across your team.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CampaignsPage,
});

function CampaignsPage(): React.JSX.Element {
  const { me } = useMe();
  const qc = useQueryClient();
  const campaigns = useCampaigns();
  const leads = useLeads();
  const bdrs = useBdrs();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [batchFor, setBatchFor] = useState<Campaign | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [size, setSize] = useState("50");
  const [saving, setSaving] = useState(false);

  if (me?.role !== "admin") {
    return <AdminOnly />;
  }

  const unassignedIn = (id: string): Array<string> =>
    (leads.data ?? [])
      .filter((l) => l.campaign_id === id && l.assigned_to === null && !l.is_dnc)
      .map((l) => l.id);

  const create = async (): Promise<void> => {
    if (name.trim() === "") {
      toast.error("Give the campaign a name.");
      return;
    }
    const { error } = await supabase
      .from("campaigns")
      .insert({ name: name.trim(), description: desc.trim() });
    if (error !== null) {
      toast.error("Couldn't create the campaign.");
      return;
    }
    setCreating(false);
    setName("");
    setDesc("");
    await qc.invalidateQueries({ queryKey: ["campaigns"] });
  };

  const toggleStatus = async (c: Campaign): Promise<void> => {
    await supabase
      .from("campaigns")
      .update({ status: c.status === "active" ? "paused" : "active" })
      .eq("id", c.id);
    await qc.invalidateQueries({ queryKey: ["campaigns"] });
  };

  const assignBatch = async (): Promise<void> => {
    if (batchFor === null) {
      return;
    }
    const n = Math.trunc(Number(size));
    if (!Number.isFinite(n) || n < 1) {
      toast.error("Enter how many leads to assign.");
      return;
    }
    if (picked.size === 0) {
      toast.error("Pick at least one BDR.");
      return;
    }
    setSaving(true);
    const plan = splitBatch(unassignedIn(batchFor.id), [...picked], n);
    const results = await Promise.all(
      [...plan].map(async ([bdr, ids]) => {
        if (ids.length === 0) {
          return 0;
        }
        const { error } = await supabase.from("leads").update({ assigned_to: bdr }).in("id", ids);
        return error === null ? ids.length : -1;
      }),
    );
    const total = results.reduce((a, b) => a + Math.max(0, b), 0);
    if (results.includes(-1)) {
      toast.error("Some leads couldn't be assigned.");
    }
    setSaving(false);
    setBatchFor(null);
    toast.success(
      `Assigned ${total} leads across ${picked.size} BDR${picked.size === 1 ? "" : "s"}.`,
    );
    await qc.invalidateQueries({ queryKey: ["leads"] });
  };

  const list = campaigns.data ?? [];

  return (
    <section>
      <PageHeader
        title="Campaigns"
        subtitle="Create campaigns and hand out lead batches to BDRs."
        actions={
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            <Plus className="size-4" />
            New campaign
          </Button>
        }
      />
      {campaigns.isPending ? (
        <p className="text-sm text-muted-foreground">Loading campaigns…</p>
      ) : list.length === 0 ? (
        <Empty>No campaigns yet. Create one, then import leads into it.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            const all = (leads.data ?? []).filter((l) => l.campaign_id === c.id);
            const free = unassignedIn(c.id).length;
            const worked = all.filter((l) => l.last_called_at !== null).length;
            const meetings = all.filter((l) => l.status === "meeting_booked").length;
            const owners = new Set(all.map((l) => l.assigned_to).filter((x) => x !== null));
            return (
              <div key={c.id} className="flex flex-col rounded-lg border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">{c.name}</h2>
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {c.description === "" ? "No description" : c.description}
                    </p>
                  </div>
                  <Badge variant={c.status === "active" ? "default" : "secondary"}>
                    {c.status === "active" ? "Active" : "Paused"}
                  </Badge>
                </div>
                <dl className="my-4 grid grid-cols-4 gap-2 text-center text-xs">
                  {[
                    ["Leads", all.length],
                    ["Unassigned", free],
                    ["Dialed", worked],
                    ["Meetings", meetings],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="rounded-md bg-muted/50 py-2">
                      <dd className="text-lg font-semibold tabular-nums">{v}</dd>
                      <dt className="text-muted-foreground">{k}</dt>
                    </div>
                  ))}
                </dl>
                <p className="mb-3 text-xs text-muted-foreground">
                  {owners.size} BDR{owners.size === 1 ? "" : "s"} working this campaign
                </p>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/campaign-library" search={{ campaign: c.id }}>
                      Resources
                    </Link>
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1"
                    disabled={free === 0 || c.status !== "active"}
                    onClick={() => {
                      setBatchFor(c);
                      setPicked(new Set());
                      setSize(String(Math.min(50, free)));
                    }}
                  >
                    Assign batch
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void toggleStatus(c)}>
                    {c.status === "active" ? "Pause" : "Activate"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New campaign</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="cname">Name</Label>
              <Input
                id="cname"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cdesc">Description</Label>
              <Textarea
                id="cdesc"
                value={desc}
                onChange={(e) => {
                  setDesc(e.target.value);
                }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void create()}>Create campaign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={batchFor !== null}
        onOpenChange={(o) => {
          if (!o) {
            setBatchFor(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign batch · {batchFor?.name}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {batchFor === null ? 0 : unassignedIn(batchFor.id).length} unassigned leads available.
            They're split evenly between the BDRs you pick.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="bsize">Leads to assign</Label>
            <Input
              id="bsize"
              type="number"
              min={1}
              value={size}
              onChange={(e) => {
                setSize(e.target.value);
              }}
            />
          </div>
          <div className="space-y-2">
            <Label>BDRs</Label>
            {(bdrs.data ?? []).map((b) => (
              <label key={b.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={picked.has(b.id)}
                  onCheckedChange={() => {
                    setPicked((prev) => {
                      const next = new Set(prev);
                      if (next.has(b.id)) {
                        next.delete(b.id);
                      } else {
                        next.add(b.id);
                      }
                      return next;
                    });
                  }}
                />
                {b.full_name}
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button disabled={saving} onClick={() => void assignBatch()}>
              {saving ? "Assigning…" : "Assign"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
