import { useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { read, utils } from "xlsx";
import { Phone, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSoftphone } from "@/components/crm/softphone";
import { Empty, LeadStatusBadge, PageHeader } from "@/components/crm/page-bits";
import { useMe } from "@/hooks/use-auth";
import { useBdrs, useCampaigns, useLeads } from "@/hooks/use-crm-data";
import { LEAD_STATUSES, LEAD_STATUS_LABEL, fullName, mapImportRows } from "@/lib/crm";
import type { ImportCell } from "@/lib/crm";

export const Route = createFileRoute("/_app/leads")({
  head: () => ({
    meta: [
      { title: "Leads — PulseDial" },
      { name: "description", content: "Manage prospects, campaigns and assigned lead batches." },
      { property: "og:title", content: "Leads — PulseDial" },
      {
        property: "og:description",
        content: "Manage prospects, campaigns and assigned lead batches.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LeadsPage,
});

const ALL = "all";
const UNASSIGNED = "unassigned";

function LeadsPage(): React.JSX.Element {
  const { me } = useMe();
  const isAdmin = me?.role === "admin";
  const qc = useQueryClient();
  const softphone = useSoftphone();
  const leads = useLeads();
  const campaigns = useCampaigns();
  const bdrs = useBdrs();
  const [search, setSearch] = useState("");
  const [campaign, setCampaign] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [owner, setOwner] = useState(ALL);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [assignTo, setAssignTo] = useState("");
  const [importCampaign, setImportCampaign] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const nameOf = (id: string | null): string =>
    id === null ? "Unassigned" : (bdrs.data?.find((b) => b.id === id)?.full_name ?? "—");
  const campaignOf = (id: string): string => campaigns.data?.find((c) => c.id === id)?.name ?? "—";

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (leads.data ?? []).filter((l) => {
      if (campaign !== ALL && l.campaign_id !== campaign) {
        return false;
      }
      if (status !== ALL && l.status !== status) {
        return false;
      }
      if (owner === UNASSIGNED && l.assigned_to !== null) {
        return false;
      }
      if (owner !== ALL && owner !== UNASSIGNED && l.assigned_to !== owner) {
        return false;
      }
      if (q === "") {
        return true;
      }
      return `${l.first_name} ${l.last_name} ${l.company} ${l.phone} ${l.job_title}`
        .toLowerCase()
        .includes(q);
    });
  }, [leads.data, search, campaign, status, owner]);

  const toggle = (id: string): void => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const assign = async (): Promise<void> => {
    if (assignTo === "" || selected.size === 0) {
      return;
    }
    const { error } = await supabase
      .from("leads")
      .update({ assigned_to: assignTo === UNASSIGNED ? null : assignTo })
      .in("id", [...selected]);
    if (error !== null) {
      toast.error("Couldn't update the assignment.");
      return;
    }
    toast.success(
      `${selected.size} lead${selected.size === 1 ? "" : "s"} ${assignTo === UNASSIGNED ? "unassigned" : `assigned to ${nameOf(assignTo)}`}.`,
    );
    setSelected(new Set());
    await qc.invalidateQueries({ queryKey: ["leads"] });
  };

  const importFile = async (file: File): Promise<void> => {
    if (importCampaign === "") {
      toast.error("Pick a campaign for the imported leads first.");
      return;
    }
    const wb = read(await file.arrayBuffer());
    const sheetName = wb.SheetNames[0];
    const sheet = sheetName === undefined ? undefined : wb.Sheets[sheetName];
    if (sheet === undefined) {
      toast.error("That file has no sheets.");
      return;
    }
    const raw = utils.sheet_to_json<Record<string, ImportCell>>(sheet, { defval: "" });
    const { leads: mapped, skipped } = mapImportRows(raw);
    if (mapped.length === 0) {
      toast.error("No leads found. Check the file has First Name, Last Name or Phone columns.");
      return;
    }
    const { error } = await supabase
      .from("leads")
      .insert(mapped.map((l) => ({ ...l, campaign_id: importCampaign })));
    if (error !== null) {
      toast.error("Import failed. Nothing was added.");
      return;
    }
    toast.success(
      `Imported ${mapped.length} leads${skipped > 0 ? `, skipped ${skipped} empty rows` : ""}.`,
    );
    await qc.invalidateQueries({ queryKey: ["leads"] });
  };

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));

  return (
    <section>
      <PageHeader
        title={isAdmin ? "Leads" : "My Leads"}
        subtitle={
          isAdmin
            ? "Filter, import and assign leads to your BDRs."
            : "Every lead assigned to you, including ones you've finished."
        }
        actions={
          isAdmin ? (
            <div className="flex items-center gap-2">
              <Select value={importCampaign} onValueChange={setImportCampaign}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Import into campaign…" />
                </SelectTrigger>
                <SelectContent>
                  {(campaigns.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                aria-label="Lead spreadsheet"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f !== undefined) {
                    void importFile(f);
                  }
                }}
              />
              <Button
                variant="outline"
                onClick={() => {
                  fileRef.current?.click();
                }}
              >
                <Upload className="size-4" />
                Import CSV / Excel
              </Button>
            </div>
          ) : null
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          placeholder="Search name, company, phone…"
          className="w-64"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
          }}
        />
        <Select value={campaign} onValueChange={setCampaign}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All campaigns</SelectItem>
            {(campaigns.data ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {LEAD_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {LEAD_STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isAdmin ? (
          <Select value={owner} onValueChange={setOwner}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Everyone</SelectItem>
              <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
              {(bdrs.data ?? []).map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      {isAdmin && selected.size > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border bg-secondary px-3 py-2 text-sm">
          <span className="font-medium">{selected.size} selected</span>
          <Select value={assignTo} onValueChange={setAssignTo}>
            <SelectTrigger className="h-8 w-48 bg-card">
              <SelectValue placeholder="Assign to…" />
            </SelectTrigger>
            <SelectContent>
              {(bdrs.data ?? []).map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.full_name}
                </SelectItem>
              ))}
              <SelectItem value={UNASSIGNED}>Remove assignment</SelectItem>
            </SelectContent>
          </Select>
          <Button size="sm" disabled={assignTo === ""} onClick={() => void assign()}>
            Apply
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setSelected(new Set());
            }}
          >
            Clear
          </Button>
        </div>
      ) : null}
      {leads.isPending ? (
        <p className="text-sm text-muted-foreground">Loading leads…</p>
      ) : rows.length === 0 ? (
        <Empty>
          {(leads.data ?? []).length === 0
            ? isAdmin
              ? "No leads yet. Import a spreadsheet to get started."
              : "No leads are assigned to you yet."
            : "No leads match these filters."}
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                {isAdmin ? (
                  <th className="w-10 px-3 py-2">
                    <Checkbox
                      aria-label="Select all"
                      checked={allChecked}
                      onCheckedChange={() => {
                        setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)));
                      }}
                    />
                  </th>
                ) : null}
                <th className="px-3 py-2">Prospect</th>
                <th className="px-3 py-2">Company</th>
                <th className="px-3 py-2">Phone</th>
                <th className="px-3 py-2">Campaign</th>
                {isAdmin ? <th className="px-3 py-2">Assigned</th> : null}
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Last called</th>
                {isAdmin ? null : <th className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.slice(0, 300).map((l) => (
                <tr key={l.id} className="hover:bg-muted/30">
                  {isAdmin ? (
                    <td className="px-3 py-2">
                      <Checkbox
                        aria-label={`Select ${fullName(l)}`}
                        checked={selected.has(l.id)}
                        onCheckedChange={() => {
                          toggle(l.id);
                        }}
                      />
                    </td>
                  ) : null}
                  <td className="px-3 py-2">
                    <p className="font-medium">{fullName(l)}</p>
                    <p className="text-xs text-muted-foreground">
                      {l.job_title === "" ? "No job title" : l.job_title}
                    </p>
                  </td>
                  <td className="px-3 py-2">{l.company === "" ? "—" : l.company}</td>
                  <td className="px-3 py-2 tabular-nums">{l.phone}</td>
                  <td className="px-3 py-2">{campaignOf(l.campaign_id)}</td>
                  {isAdmin ? <td className="px-3 py-2">{nameOf(l.assigned_to)}</td> : null}
                  <td className="px-3 py-2">
                    <LeadStatusBadge status={l.is_dnc ? "dnc" : l.status} />
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {l.last_called_at === null
                      ? "Never"
                      : new Date(l.last_called_at).toLocaleString()}
                  </td>
                  {isAdmin ? null : (
                    <td className="px-3 py-2 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          softphone.openLead(l);
                        }}
                      >
                        <Phone className="size-3.5" />
                        Open
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 300 ? (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground">
              Showing 300 of {rows.length}. Narrow the filters to see the rest.
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
