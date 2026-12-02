import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/attendance")({
  component: AttendancePage,
});

function AttendancePage(): React.JSX.Element {
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Attendance</h1>
      <p className="text-sm text-muted-foreground">This page is being built next.</p>
    </section>
  );
}
