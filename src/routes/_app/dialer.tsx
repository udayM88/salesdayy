import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarClock, Phone, PhoneForwarded } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSoftphone } from "@/components/crm/softphone";
import { Empty, LeadStatusBadge, PageHeader, Stat } from "@/components/crm/page-bits";
import { useMe } from "@/hooks/use-auth";
import { useAttendance } from "@/hooks/use-attendance";
import { useCalls, useCampaigns, useLeads, startOfToday } from "@/hooks/use-crm-data";
import { callStats, formatDuration, fullName } from "@/lib/crm";
import { dialQueue } from "@/lib/queue";

export const Route = createFileRoute("/_app/dialer")({
  head: () => ({
    meta: [
      { title: "Dialer — PulseDial" },
      {
        name: "description",
        content: "Work assigned leads, callbacks and validated prospect calls.",
      },
      { property: "og:title", content: "Dialer — PulseDial" },
      {
        property: "og:description",
        content: "Work assigned leads, callbacks and validated prospect calls.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DialerPage,
});

function DialerPage(): React.JSX.Element {
  const { me } = useMe();
  const userId = me?.profile.id ?? "";
  const softphone = useSoftphone();
  const { attendance } = useAttendance(userId);
  const leads = useLeads();
  const campaigns = useCampaigns();
  const calls = useCalls(startOfToday());
  const queue = dialQueue(leads.data ?? [], userId, Date.now());
  const upcoming = (leads.data ?? [])
    .filter(
      (l) =>
        l.assigned_to === userId &&
        l.status === "callback" &&
        l.callback_at !== null &&
        new Date(l.callback_at).getTime() > Date.now(),
    )
    .toSorted((a, b) => (a.callback_at ?? "").localeCompare(b.callback_at ?? ""));
  const mine = (calls.data ?? []).filter((c) => c.user_id === userId);
  const stats = callStats(mine);
  const next = queue[0] ?? null;
  const campaignName = (id: string): string =>
    campaigns.data?.find((c) => c.id === id)?.name ?? "—";

  const { setAfterWrap } = softphone;
  // After each disposition, line up the next lead automatically.
  useEffect(() => {
    setAfterWrap(() => {
      const follow = dialQueue(leads.data ?? [], userId, Date.now()).find(
        (l) => l.id !== softphone.lead?.id,
      );
      if (follow !== undefined) {
        softphone.openLead(follow);
      }
    });
    return () => {
      setAfterWrap(null);
    };
  }, [setAfterWrap, leads.data, userId, softphone]);

  const blocked =
    attendance.shift === null
      ? "Clock in from the top bar to start dialing."
      : attendance.openBreak === null
        ? null
        : "You're on a break. End it from the top bar to keep dialing.";

  return (
    <section>
      <PageHeader
        title="Dialer"
        subtitle="Work your assigned queue. Each call needs a disposition and notes before the next."
        actions={
          <Button
            size="lg"
            disabled={next === null || blocked !== null || softphone.phase !== "idle"}
            onClick={() => {
              if (next !== null) {
                softphone.openLead(next);
              }
            }}
          >
            <PhoneForwarded className="size-4" />
            Load next lead
          </Button>
        }
      />
      {blocked === null ? null : (
        <p className="mb-4 rounded-md border border-accent bg-accent/40 px-4 py-2 text-sm">
          {blocked}
        </p>
      )}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Calls today" value={String(stats.calls)} />
        <Stat label="Connected" value={String(stats.connected)} />
        <Stat label="Connect rate" value={`${Math.round(stats.connectRate * 100)}%`} />
        <Stat label="Avg talk" value={formatDuration(stats.avgTalk)} />
        <Stat label="Meetings booked" value={String(stats.meetings)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-lg border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="font-medium">Queue</h2>
            <span className="text-sm text-muted-foreground">{queue.length} to dial</span>
          </div>
          {leads.isPending ? (
            <p className="p-6 text-sm text-muted-foreground">Loading your leads…</p>
          ) : queue.length === 0 ? (
            <div className="p-4">
              <Empty>
                Your queue is empty. Ask your admin to assign a campaign batch, or check{" "}
                <Link to="/leads" className="underline">
                  My Leads
                </Link>
                .
              </Empty>
            </div>
          ) : (
            <ul className="divide-y">
              {queue.slice(0, 50).map((l) => (
                <li
                  key={l.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {fullName(l)}
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {l.job_title === "" ? "No title" : l.job_title}
                      </span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {l.company === "" ? "—" : l.company} · {campaignName(l.campaign_id)} ·{" "}
                      {l.phone}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <LeadStatusBadge status={l.status} />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={blocked !== null || softphone.phase !== "idle"}
                      onClick={() => {
                        softphone.openLead(l);
                      }}
                    >
                      <Phone className="size-3.5" />
                      Open
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-lg border bg-card">
          <div className="flex items-center gap-2 border-b px-4 py-3">
            <CalendarClock className="size-4" />
            <h2 className="font-medium">Scheduled callbacks</h2>
          </div>
          {upcoming.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No callbacks scheduled.</p>
          ) : (
            <ul className="divide-y">
              {upcoming.map((l) => (
                <li key={l.id} className="px-4 py-3 text-sm">
                  <p className="font-medium">{fullName(l)}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(l.callback_at ?? "").toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
