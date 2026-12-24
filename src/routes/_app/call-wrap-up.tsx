import type { JSX } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSoftphone } from "@/components/crm/softphone";
import { PageHeader } from "@/components/crm/page-bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/call-wrap-up")({
  head: () => ({
    meta: [
      { title: "Call wrap-up — PulseDial" },
      {
        name: "description",
        content: "Save prospect details, call notes and disposition before the next contact.",
      },
      { property: "og:title", content: "Call wrap-up — PulseDial" },
      { property: "og:description", content: "Required call outcome and recording recovery." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CallWrapUpPage,
});
function CallWrapUpPage(): JSX.Element {
  const phone = useSoftphone();
  return (
    <section className="dialer-stage">
      <PageHeader
        title="Call wrap-up"
        subtitle="Complete the contact details, notes and disposition before moving to another contact."
      />
      {phone.phase === "wrap_up" ? (
        <div className="overflow-hidden rounded-2xl border bg-card">{phone.workspace}</div>
      ) : phone.locked ? (
        <p>End your current call to open wrap-up.</p>
      ) : (
        <div className="space-y-3">
          <p>
            No unfinished call. If you just reloaded, your last call will appear here when recovery
            completes.
          </p>
          <Button asChild>
            <Link to="/dialer">Back to Dialer</Link>
          </Button>
        </div>
      )}
    </section>
  );
}
