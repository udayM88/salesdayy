import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { CustomDashboard } from "@/components/crm/custom-dashboard";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe } from "@/hooks/use-auth";
import { useBdrs, useCampaigns } from "@/hooks/use-crm-data";
import { dateRange } from "@/lib/operations";

export const Route = createFileRoute("/_app/dashboard")({
  validateSearch: z.object({
    range: z.string().default("today"),
    from: z.string().default(""),
    to: z.string().default(""),
    campaign: z.string().default("all"),
    agent: z.string().default("all"),
  }),
  head: () => ({
    meta: [
      { title: "Dashboard — PulseDial" },
      {
        name: "description",
        content:
          "Customizable role-aware dashboards for BDR work, calling, attendance and quality.",
      },
      { property: "og:title", content: "Dashboard — PulseDial" },
      {
        property: "og:description",
        content: "A complete, customizable view of SalesBridge calling operations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage(): React.JSX.Element {
  const params = Route.useSearch();
  const navigate = Route.useNavigate();
  const { me } = useMe();
  const campaigns = useCampaigns();
  const bdrs = useBdrs();
  const range = dateRange(params.range, params.from, params.to);
  const isAdmin = me?.role === "admin";
  const update = (key: "range" | "from" | "to" | "campaign" | "agent", value: string): void => {
    void navigate({ to: ".", search: (previous) => ({ ...previous, [key]: value }) });
  };
  const filterBar = (
    <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
      <Select value={params.range} onValueChange={(value) => { update("range", value); }}>
        <SelectTrigger aria-label="Date range" className="w-full lg:w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="today">Today</SelectItem>
          <SelectItem value="week">Last 7 days</SelectItem>
          <SelectItem value="month">This month</SelectItem>
          <SelectItem value="custom">Custom dates</SelectItem>
        </SelectContent>
      </Select>
      {params.range === "custom" ? (
        <>
          <Input
            aria-label="Dashboard from date"
            type="date"
            className="w-full lg:w-40"
            value={params.from}
            onChange={(event) => { update("from", event.target.value); }}
          />
          <Input
            aria-label="Dashboard through date"
            type="date"
            className="w-full lg:w-40"
            value={params.to}
            onChange={(event) => { update("to", event.target.value); }}
          />
        </>
      ) : null}
      <Select value={params.campaign} onValueChange={(value) => { update("campaign", value); }}>
        <SelectTrigger aria-label="Campaign" className="w-full lg:w-52">
          <SelectValue placeholder="All campaigns" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All campaigns</SelectItem>
          {(campaigns.data ?? []).map((campaign) => (
            <SelectItem key={campaign.id} value={campaign.id}>
              {campaign.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isAdmin ? (
        <Select value={params.agent} onValueChange={(value) => { update("agent", value); }}>
          <SelectTrigger aria-label="BDR" className="w-full lg:w-48">
            <SelectValue placeholder="All BDRs" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All BDRs</SelectItem>
            {(bdrs.data ?? []).map((bdr) => (
              <SelectItem key={bdr.id} value={bdr.id}>
                {bdr.access_status === "deleted" ? `Former user · ${bdr.full_name}` : bdr.full_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <span className="text-xs text-muted-foreground sm:col-span-2 lg:ml-auto">
        {range.from} to {range.to} · India time
      </span>
    </div>
  );
  return (
    <CustomDashboard
      range={range}
      campaign={params.campaign}
      agent={isAdmin ? params.agent : (me?.profile.id ?? "all")}
      filterBar={filterBar}
    />
  );
}
