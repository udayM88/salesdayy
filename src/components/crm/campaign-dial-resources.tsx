import type { JSX } from "react";
import { useCampaignResources } from "@/hooks/use-campaign-resources";
import { ResourceViewer } from "@/components/crm/resource-viewer";
import { Button } from "@/components/ui/button";

export function CampaignDialResources({ campaignId }: { campaignId: string }): JSX.Element {
  const resources = useCampaignResources(campaignId);
  const active = (resources.data ?? []).filter((resource) => resource.active);
  return (
    <section className="mt-8 space-y-4" aria-label="Campaign script and collateral">
      <h2 className="text-lg font-semibold">Campaign script & collateral</h2>
      {resources.isPending ? (
        <p>Loading campaign resources…</p>
      ) : resources.isError ? (
        <div>
          <p role="alert">Campaign resources could not load.</p>
          <Button onClick={() => void resources.refetch()}>Retry resources</Button>
        </div>
      ) : active.length === 0 ? (
        <p className="rounded-lg border p-6 text-sm text-muted-foreground">
          No script or collateral has been added to this campaign.
        </p>
      ) : (
        active.map((resource) => <ResourceViewer key={resource.id} resource={resource} />)
      )}
    </section>
  );
}
