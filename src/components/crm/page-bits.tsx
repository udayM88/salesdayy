import type { JSX, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { LEAD_STATUS_LABEL } from "@/lib/crm";
import type { AgentStatus, LeadStatus } from "@/lib/crm";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}): JSX.Element {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        {subtitle === undefined ? null : (
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

export function AdminOnly(): JSX.Element {
  return <Empty>This page is for admins only.</Empty>;
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}): JSX.Element {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint === undefined ? null : <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const STATUS_TONE: Partial<Record<LeadStatus, string>> = {
  meeting_booked: "bg-primary text-primary-foreground",
  interested: "bg-primary/15 text-primary",
  callback: "bg-accent text-accent-foreground",
  dnc: "bg-destructive text-destructive-foreground",
  lost: "bg-muted text-muted-foreground",
  not_interested: "bg-muted text-muted-foreground",
};

export function LeadStatusBadge({ status }: { status: LeadStatus }): JSX.Element {
  return (
    <Badge
      variant="outline"
      className={cn("border-transparent", STATUS_TONE[status] ?? "bg-secondary")}
    >
      {LEAD_STATUS_LABEL[status]}
    </Badge>
  );
}

export const AGENT_TONE: Record<AgentStatus, "success" | "warning" | "info" | "muted"> = {
  available: "success",
  on_break: "warning",
  on_call: "info",
  offline: "muted",
};
