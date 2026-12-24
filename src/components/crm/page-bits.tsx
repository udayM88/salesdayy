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
    <div className="page-header mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 border-l-2 border-primary/70 pl-4">
        <h1 className="text-[1.75rem] font-bold tracking-[-0.03em] text-foreground sm:text-3xl">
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
    <div className="rounded-xl border border-dashed bg-card/70 p-10 text-center text-sm text-muted-foreground shadow-sm">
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
    <div className="rounded-xl border border-border/80 border-l-4 border-l-primary bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint === undefined ? null : <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const STATUS_TONE: Partial<Record<LeadStatus, string>> = {
  meeting_booked: "call-campaign-chip",
  interested: "bg-success/10 text-success",
  callback: "bg-warning/20 text-warning-foreground",
  dnc: "bg-destructive/10 text-destructive",
  lost: "bg-muted text-muted-foreground",
  not_interested: "bg-muted text-muted-foreground",
};

export function LeadStatusBadge({ status }: { status: LeadStatus }): JSX.Element {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full border-transparent px-2.5 py-1 text-[11px] font-semibold",
        STATUS_TONE[status] ?? "bg-secondary text-secondary-foreground",
      )}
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
