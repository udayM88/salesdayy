import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/calls")({
  component: CallsRedirect,
});

function CallsRedirect(): React.JSX.Element {
  return <Navigate to="/quality" replace />;
}
