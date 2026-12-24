import type { JSX } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Empty } from "@/components/crm/page-bits";
import { useSoftphone } from "@/components/crm/softphone";
import { useMe } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { dialQueue } from "@/lib/queue";
import { campaignContacts } from "@/lib/manual-dial";
import { fullName } from "@/lib/crm";
import { useCampaigns, useLeads } from "@/hooks/use-crm-data";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CampaignDialResources } from "@/components/crm/campaign-dial-resources";
import { ArrowRight, Headphones, Layers, PhoneCall, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/dialer")({
  head: () => ({
    meta: [
      { title: "Dialer — PulseDial" },
      {
        name: "description",
        content:
          "Dial a campaign contact, capture prospect details and read live campaign resources.",
      },
      { property: "og:title", content: "Dialer — PulseDial" },
      { property: "og:description", content: "Campaign calling and in-call prospect capture." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DialerPage,
});

function DialerPage(): JSX.Element {
  const phone = useSoftphone();
  const campaigns = useCampaigns();
  const leads = useLeads();
  const { me } = useMe();
  const userId = me?.profile.id ?? "";
  const queue = dialQueue(
    campaignContacts(leads.data ?? [], phone.campaignId, userId),
    userId,
    Date.now(),
  );
  const next = queue[0] ?? null;
  const selectedCampaign = campaigns.data?.find((campaign) => campaign.id === phone.campaignId);
  return (
    <section className="dialer-stage">
      <PageHeader
        title="Dialer"
        subtitle="Your contacts, conversations and campaign resources. All in one place."
        actions={
          <Badge
            variant="outline"
            className="gap-2 rounded-full border-info/20 bg-card px-3 py-1.5 text-info"
          >
            <Headphones className="size-3.5" /> Calling workspace
          </Badge>
        }
      />
      <div className="mb-5 grid gap-5 rounded-2xl border border-border/70 bg-card p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-info" />
            <Label htmlFor="active-dial-campaign">Active campaign</Label>
          </div>
          <Select
            value={phone.campaignId ?? ""}
            disabled={phone.locked || campaigns.isPending}
            onValueChange={phone.selectCampaign}
          >
            <SelectTrigger
              id="active-dial-campaign"
              className="h-11 w-full rounded-xl border-info/20 bg-info/5 sm:max-w-lg"
            >
              <SelectValue placeholder="Select a campaign to start" />
            </SelectTrigger>
            <SelectContent>
              {(campaigns.data ?? [])
                .filter(
                  (campaign) => campaign.status === "active" || campaign.id === phone.campaignId,
                )
                .map((campaign) => (
                  <SelectItem key={campaign.id} value={campaign.id}>
                    {campaign.name}
                    {campaign.status === "active" ? "" : " (paused)"}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            All dialing, contact details and resources stay in this campaign.
          </p>
          {campaigns.isError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 text-sm text-destructive"
            >
              Campaigns could not load.
              <Button variant="outline" size="sm" onClick={() => void campaigns.refetch()}>
                Try again
              </Button>
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3 xl:border-l xl:pl-6">
          <div className="rounded-xl bg-info/5 px-4 py-3">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Users className="size-3.5 text-info" /> In your queue
            </p>
            {leads.isPending ? (
              <Skeleton className="mt-2 h-7 w-12" />
            ) : (
              <p className="mt-1 text-2xl font-bold tabular-nums text-info">
                {phone.campaignId === null || leads.isError ? "—" : queue.length}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Badge variant="secondary" className="call-campaign-chip px-3 py-1">
              {selectedCampaign?.status === "active"
                ? "Active campaign"
                : selectedCampaign === undefined
                  ? "Choose a campaign"
                  : "Campaign inactive"}
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                "flex w-fit items-center gap-1.5 rounded-full border-transparent px-3 py-1",
                phone.phase === "live"
                  ? "bg-success/10 text-success"
                  : phone.phase === "wrap_up"
                    ? "bg-warning/20 text-warning-foreground"
                    : "bg-info/10 text-info",
              )}
            >
              <PhoneCall className="size-3" />
              {phone.phase === "live"
                ? "Call in progress"
                : phone.phase === "ringing"
                  ? "Calling contact"
                  : phone.phase === "wrap_up"
                    ? "Save call outcome"
                    : phone.campaignId === null
                      ? "Select your campaign"
                      : "Ready to dial"}
            </Badge>
          </div>
        </div>
      </div>
      {phone.campaignId === null ? (
        <Empty>Select a campaign above to see your dial pad.</Empty>
      ) : (
        <>
          {next === null ? null : (
            <Button
              variant="outline"
              className="mb-4 h-auto max-w-full justify-start whitespace-normal rounded-xl border-info/20 bg-card px-4 py-3 text-left text-info"
              disabled={phone.locked}
              onClick={() => {
                phone.openLead(next);
              }}
            >
              <ArrowRight className="size-4 shrink-0" /> Load next contact · {fullName(next)}
            </Button>
          )}
          {leads.isError ? (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-destructive/20 bg-card p-4 text-sm"
            >
              Contacts could not load.
              <Button size="sm" variant="outline" onClick={() => void leads.refetch()}>
                Retry contacts
              </Button>
            </div>
          ) : null}
          <div
            className="overflow-hidden rounded-2xl border border-border/70 bg-card"
            aria-label="Dialing workspace"
          >
            {leads.isPending && phone.lead === null ? (
              <div className="grid gap-5 p-6 sm:grid-cols-2">
                <Skeleton className="h-96 rounded-2xl" />
                <Skeleton className="h-96 rounded-2xl" />
              </div>
            ) : (
              phone.workspace
            )}
          </div>
          <CampaignDialResources campaignId={phone.campaignId} />
        </>
      )}
    </section>
  );
}
