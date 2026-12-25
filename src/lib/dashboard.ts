import { z } from "zod";
import type { AppRole } from "@/lib/crm";

export const layoutSizes = ["small", "medium", "large", "full"] as const;
export const layoutItemSchema = z.object({
  id: z.string(),
  size: z.enum(layoutSizes),
});
export const dashboardLayoutSchema = z.array(layoutItemSchema).max(30);
export type LayoutSize = z.infer<typeof layoutItemSchema>["size"];
export type LayoutItem = z.infer<typeof layoutItemSchema>;
export type DashboardRole = Extract<AppRole, "admin" | "bdr">;

export type WidgetDefinition = {
  id: string;
  title: string;
  description: string;
  roles: Array<DashboardRole>;
};

export const WIDGETS: Array<WidgetDefinition> = [
  {
    id: "overview",
    title: "Calling overview",
    description: "Calls, connections, talk time and meetings.",
    roles: ["admin", "bdr"],
  },
  {
    id: "live_agents",
    title: "Live BDR states",
    description: "Current availability, account access and shift state.",
    roles: ["admin"],
  },
  {
    id: "attendance",
    title: "Attendance today",
    description: "Clock-ins, lateness, worked time and breaks.",
    roles: ["admin"],
  },
  {
    id: "shift",
    title: "Shift performance",
    description: "Real calling metrics, working time and break activity for your selected shift.",
    roles: ["bdr"],
  },
  {
    id: "dispositions",
    title: "Call outcomes",
    description: "Disposition distribution for the selected period.",
    roles: ["admin", "bdr"],
  },
  {
    id: "data_activity",
    title: "Data activity",
    description: "Contacts researched, assigned and not yet dialed.",
    roles: ["admin", "bdr"],
  },
  {
    id: "callbacks",
    title: "Scheduled callbacks",
    description: "Scheduled, due, completed and missed calls.",
    roles: ["admin", "bdr"],
  },
  {
    id: "quality",
    title: "Lead quality",
    description: "Review decisions and human quality ratings.",
    roles: ["admin", "bdr"],
  },
  {
    id: "recordings",
    title: "Recordings & AI",
    description: "Recording, transcription and audit readiness.",
    roles: ["admin", "bdr"],
  },
  {
    id: "campaigns",
    title: "Campaign performance",
    description: "Calls, connections and meetings by campaign.",
    roles: ["admin", "bdr"],
  },
  {
    id: "leaderboard",
    title: "BDR leaderboard",
    description: "Calling output and conversion by agent.",
    roles: ["admin"],
  },
  {
    id: "activity",
    title: "Recent activity",
    description: "A timeline of attendance, data, calls and quality.",
    roles: ["admin", "bdr"],
  },
];

export const ADMIN_DEFAULT: Array<LayoutItem> = [
  { id: "overview", size: "full" },
  { id: "live_agents", size: "medium" },
  { id: "attendance", size: "medium" },
  { id: "dispositions", size: "medium" },
  { id: "quality", size: "medium" },
  { id: "callbacks", size: "small" },
  { id: "data_activity", size: "small" },
  { id: "recordings", size: "small" },
  { id: "campaigns", size: "large" },
  { id: "leaderboard", size: "large" },
  { id: "activity", size: "full" },
];

export const BDR_DEFAULT: Array<LayoutItem> = [
  { id: "overview", size: "full" },
  { id: "shift", size: "medium" },
  { id: "callbacks", size: "medium" },
  { id: "dispositions", size: "medium" },
  { id: "quality", size: "medium" },
  { id: "data_activity", size: "small" },
  { id: "recordings", size: "small" },
  { id: "campaigns", size: "small" },
  { id: "activity", size: "full" },
];

export function widgetDefinition(id: string): WidgetDefinition | null {
  return WIDGETS.find((widget) => widget.id === id) ?? null;
}

export function defaultLayout(role: DashboardRole): Array<LayoutItem> {
  return role === "admin" ? ADMIN_DEFAULT : BDR_DEFAULT;
}

export function normalizeLayout(value: Array<LayoutItem>, role: DashboardRole): Array<LayoutItem> {
  const seen = new Set<string>();
  return value.filter((item) => {
    const widget = widgetDefinition(item.id);
    if (widget === null || !widget.roles.includes(role) || seen.has(item.id)) {
      return false;
    }
    seen.add(item.id);
    return true;
  });
}

export function availableWidgets(
  layout: Array<LayoutItem>,
  role: DashboardRole,
): Array<WidgetDefinition> {
  const used = new Set(layout.map((item) => item.id));
  return WIDGETS.filter((widget) => widget.roles.includes(role) && !used.has(widget.id));
}

export function moveLayoutItem(
  layout: Array<LayoutItem>,
  id: string,
  direction: -1 | 1,
): Array<LayoutItem> {
  const index = layout.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= layout.length) {
    return layout;
  }
  const next = [...layout];
  const current = next[index];
  const replacement = next[target];
  if (current === undefined || replacement === undefined) {
    return layout;
  }
  next[index] = replacement;
  next[target] = current;
  return next;
}

export function nextLayoutSize(size: LayoutSize): LayoutSize {
  const index = layoutSizes.indexOf(size);
  return layoutSizes[(index + 1) % layoutSizes.length] ?? "small";
}

export function sizeClass(size: LayoutSize): string {
  if (size === "full") {
    return "sm:col-span-2 xl:col-span-4";
  }
  if (size === "large") {
    return "sm:col-span-2 xl:col-span-2";
  }
  if (size === "medium") {
    return "sm:col-span-2 xl:col-span-2";
  }
  return "sm:col-span-1 xl:col-span-1";
}
