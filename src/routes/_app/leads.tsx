import { useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { read, utils } from "xlsx";
import { Phone, Upload } from "lucide-react";
import { z } from "zod";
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
import { ScheduleCall } from "@/components/crm/schedule-call";
import { useSoftphone } from "@/components/crm/softphone";
import { Empty, LeadStatusBadge, PageHeader } from "@/components/crm/page-bits";
import { useMe } from "@/hooks/use-auth";
import { useBdrs, useCampaigns, useLeads } from "@/hooks/use-crm-data";
import { LEAD_STATUSES, LEAD_STATUS_LABEL, fullName, mapImportRows } from "@/lib/crm";
import type { ImportCell } from "@/lib/crm";
import { ResearchIntake } from "@/components/crm/research-intake";
import { LeadQuality } from "@/components/crm/lead-quality";
import { allContacts, contactsCsv } from "@/lib/research";
import { saveDownload } from "@/lib/call-review-export";

export const Route = createFileRoute("/_app/leads")({
  validateSearch: z.object({ page: z.number().optional() }),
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
  const params = Route.useSearch();
  const navigate = Route.useNavigate();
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
  const [scheduleFilter, setScheduleFilter] = useState("all");
  const [owner, setOwner] = useState(ALL);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [assignTo, setAssignTo] = useState("");
  const [importCampaign, setImportCampaign] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const nameOf = (id: string | null): string =>
    id === null ? "Unassigned" : (bdrs.data?.find((b) => b.id === id)?.full_name ?? "—");
  const campaignOf = (id: string): string => campaigns.data?.find((c) => c.id === id)?.name ?? "—";

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (leads.data ?? []).filter((l) => {
      if (campaign !== ALL && l.campaign_id !== campaign) {
        return false;
      }
      if (scheduleFilter !== "all" && l.callback_state !== scheduleFilter) {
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
      return `${l.first_name} ${l.last_name} ${l.company} ${l.phone} ${l.job_title} ${l.email} ${l.linkedin_url}`
        .toLowerCase()
        .includes(q);
    });
  }, [leads.data, search, campaign, status, owner, scheduleFilter]);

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
    const wb = read(await file.arrayBuffer(), { raw: true });
    const sheetName = wb.SheetNames[0];
    const sheet = sheetName === undefined ? undefined : wb.Sheets[sheetName];
    if (sheet === undefined) {
      toast.error("That file has no sheets.");
      return;
    }
    const raw = utils.sheet_to_json<Record<string, ImportCell>>(sheet, { defval: "" });
    const { leads: mapped, skipped } = mapImportRows(raw);
    if (mapped.length === 0) {
      toast.error("No contacts found. Include a name, phone, email or LinkedIn column.");
      return;
    }
    const { error } = await supabase.from("leads").insert(
      mapped.map((l) => ({
        ...l,
        campaign_id: importCampaign,
        assigned_to: isAdmin ? null : (me?.profile.id ?? null),
      })),
    );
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
  const pageCount = Math.max(1, Math.ceil(rows.length / 100));
  const page = Math.min(pageCount, Math.max(1, Math.floor(params.page ?? 1)));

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
          <div className="flex flex-wrap items-center gap-2">
            <ResearchIntake />
            <LeadQuality />
            {isAdmin ? (
              <>
                {[
                  { label: "Export all contacts", id: null },
                  { label: "Export campaign contacts", id: campaign === ALL ? null : campaign },
                ].map((item) => (
                  <Button
                    key={item.label}
                    variant="outline"
                    disabled={
                      exporting || (item.label === "Export campaign contacts" && campaign === ALL)
                    }
                    onClick={() => {
                      setExporting(true);
                      void allContacts(item.id)
                        .then((contacts) => {
                          saveDownload(
                            new Blob([contactsCsv(contacts)], { type: "text/csv;charset=utf-8" }),
                            item.id === null
                              ? "all-contacts.csv"
                              : `campaign-${item.id}-contacts.csv`,
                          );
                          toast.success(`Exported ${contacts.length} contacts.`);
                          return null;
                        })
                        .catch(() => {
                          toast.error("Export failed. No file was created.");
                        })
                        .finally(() => {
                          setExporting(false);
                        });
                    }}
                  >
                    {item.label}
                  </Button>
                ))}
              </>
            ) : null}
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
                  setImporting(true);
                  void importFile(f)
                    .catch(() => {
                      toast.error("Unable to read that spreadsheet. Try a CSV or Excel file.");
                    })
                    .finally(() => {
                      setImporting(false);
                    });
                }
              }}
            />
            <Button
              variant="outline"
              disabled={importing}
              onClick={() => {
                fileRef.current?.click();
              }}
            >
              <Upload className="size-4" />
              {importing ? "Importing…" : "Import CSV / Excel"}
            </Button>
          </div>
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
        {isAdmin ? null : (
          <select
            aria-label="Scheduled call filter"
            className="h-10 rounded-md border bg-background px-3 text-sm"
            value={scheduleFilter}
            onChange={(event) => {
              setScheduleFilter(event.target.value);
            }}
          >
            <option value="all">All contacts</option>
            <option value="scheduled">Scheduled calls</option>
            <option value="missed">Missed calls</option>
          </select>
        )}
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
      {leads.isError ? (
        <p role="alert">
          Contacts could not load.{" "}
          <Button
            onClick={() => {
              void leads.refetch();
            }}
          >
            Retry
          </Button>
        </p>
      ) : leads.isPending ? (
        <p className="text-sm text-muted-foreground">Loading leads…</p>
      ) : rows.length === 0 ? (
        <Empty>
          {(leads.data ?? []).length === 0
            ? isAdmin
              ? "No leads yet. Import a spreadsheet to get started."
              : "No contacts yet. Add your research or import a spreadsheet."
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
                <th className="px-3 py-2">Scheduled call</th>
                {isAdmin ? null : <th className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.slice((page - 1) * 100, page * 100).map((l) => (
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
                    {l.email === "" ? null : (
                      <p className="text-xs text-muted-foreground">{l.email}</p>
                    )}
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
                  <td className="px-3 py-2 text-xs">
                    {l.callback_at === null ? (
                      "—"
                    ) : (
                      <>
                        <p>{new Date(l.callback_at).toLocaleString()}</p>
                        <p
                          className={
                            l.callback_state === "missed"
                              ? "text-destructive"
                              : "text-muted-foreground"
                          }
                        >
                          {l.callback_state}
                        </p>
                        {l.callback_reason === "" ? null : <p>{l.callback_reason}</p>}
                      </>
                    )}
                  </td>
                  {isAdmin ? null : (
                    <td className="px-3 py-2 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (!softphone.locked) {
                            softphone.selectCampaign(l.campaign_id);
                            void softphone.dialContact(l);
                          }
                        }}
                      >
                        <Phone className="size-3.5" />
                        {l.callback_state === "missed" ? "Retry call" : "Call now"}
                      </Button>
                      <ScheduleCall
                        lead={l}
                        label={
                          ["scheduled", "missed"].includes(l.callback_state)
                            ? "Reschedule"
                            : "Schedule call"
                        }
                      />
                      {l.callback_state === "scheduled" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            void supabase
                              .from("leads")
                              .update({
                                callback_state: "cancelled",
                                callback_reason: "Cancelled by agent",
                              })
                              .eq("id", l.id)
                              .then(async ({ error }) => {
                                if (error !== null) {
                                  toast.error("Could not cancel scheduled call.");
                                }
                                await qc.invalidateQueries({ queryKey: ["leads"] });
                                return null;
                              });
                          }}
                        >
                          Cancel schedule
                        </Button>
                      ) : null}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
            <span>
              {rows.length} contacts · Page {page} of {pageCount}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => {
                  void navigate({ search: (prev) => ({ ...prev, page: page - 1 }) });
                }}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= pageCount}
                onClick={() => {
                  void navigate({ search: (prev) => ({ ...prev, page: page + 1 }) });
                }}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
