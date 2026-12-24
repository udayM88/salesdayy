import type { JSX } from "react";
import { useCampaignResources } from "@/hooks/use-campaign-resources";
import { ResourceViewer } from "@/components/crm/resource-viewer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen } from "lucide-react";

export function CampaignDialResources({ campaignId }: { campaignId: string }): JSX.Element {
  const resources = useCampaignResources(campaignId);
  const active = (resources.data ?? []).filter((resource) => resource.active);
  return (
    <section
      className="mt-5 space-y-4 rounded-2xl border border-border/70 bg-card p-5 sm:p-6"
      aria-label="Campaign script and collateral"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-warning/15 text-warning-foreground">
          <BookOpen className="size-5" />
        </span>
        <div className="flex-1">
          <h2 className="font-semibold">Campaign script & collateral</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Your talking points and resources, close at hand.
          </p>
        </div>
        {resources.isPending || resources.isError ? null : (
          <Badge variant="secondary" className="call-campaign-chip">
            {active.length}
          </Badge>
        )}
      </div>
      {resources.isPending ? (
        <div role="status" aria-label="Loading campaign resources" className="space-y-3">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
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
