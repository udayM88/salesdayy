import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/calls")({
  component: CallsPage,
});

function CallsPage(): React.JSX.Element {
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Calls & Recordings</h1>
      <p className="text-sm text-muted-foreground">This page is being built next.</p>
    </section>
  );
}
