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
  const next =
    dialQueue(
      campaignContacts(leads.data ?? [], phone.campaignId, userId),
      userId,
      Date.now(),
    )[0] ?? null;
  return (
    <section>
      <PageHeader
        title="Dialer"
        subtitle="Choose your campaign, call a number or directory contact, and fill in details while connecting."
      />
      <div className="mb-5 space-y-2 rounded-lg border bg-card p-4">
        <Label htmlFor="active-dial-campaign">Active campaign</Label>
        <Select
          value={phone.campaignId ?? ""}
          disabled={phone.locked || campaigns.isPending}
          onValueChange={phone.selectCampaign}
        >
          <SelectTrigger id="active-dial-campaign" className="h-10 w-full sm:max-w-md">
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
          <p role="alert">Campaigns could not load. Refresh and try again.</p>
        ) : null}
      </div>
      {phone.campaignId === null ? (
        <Empty>Select a campaign above to see your dial pad.</Empty>
      ) : (
        <>
          {next === null ? null : (
            <Button
              variant="outline"
              className="mb-3"
              disabled={phone.locked}
              onClick={() => {
                phone.openLead(next);
              }}
            >
              Load next contact · {fullName(next)}
            </Button>
          )}
          <div className="rounded-lg border bg-card p-4" aria-label="Dialing workspace">
            {phone.workspace}
          </div>
          <CampaignDialResources campaignId={phone.campaignId} />
        </>
      )}
    </section>
  );
}
