import { useEffect, useState } from "react";
import type { DragEvent, JSX, ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, GripVertical, Plus, Redo2, Save, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/crm/page-bits";
import { DashboardWidget } from "@/components/crm/dashboard-widget";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe } from "@/hooks/use-auth";
import {
  availableWidgets,
  dashboardLayoutSchema,
  defaultLayout,
  moveLayoutItem,
  nextLayoutSize,
  normalizeLayout,
  sizeClass,
  widgetDefinition,
} from "@/lib/dashboard";
import type { DashboardRole, LayoutItem } from "@/lib/dashboard";
import { useDashboardActivity, useDashboardSnapshot } from "@/lib/dashboard-data";
import type { DateRange } from "@/lib/operations";
import { cn } from "@/lib/utils";

type LayoutTarget = "personal" | "admin" | "bdr";

export function CustomDashboard({
  range,
  campaign,
  agent,
  filterBar,
}: {
  range: DateRange;
  campaign: string;
  agent: string;
  filterBar: ReactNode;
}): JSX.Element {
  const { me } = useMe();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<LayoutTarget>("personal");
  const [layout, setLayout] = useState<Array<LayoutItem>>([]);
  const [history, setHistory] = useState<Array<Array<LayoutItem>>>([]);
  const [future, setFuture] = useState<Array<Array<LayoutItem>>>([]);
  const [dragged, setDragged] = useState<string | null>(null);
  const isAdmin = me?.role === "admin";
  const ownRole: DashboardRole = isAdmin ? "admin" : "bdr";
  const targetRole: DashboardRole = target === "personal" ? ownRole : target;
  const snapshot = useDashboardSnapshot(range, campaign, agent);
  const activity = useDashboardActivity(range, campaign, agent);
  const layouts = useQuery({
    queryKey: ["dashboard-layouts", me?.profile.id],
    enabled: me !== null && me !== undefined,
    queryFn: async () => {
      const { data, error } = await supabase.from("dashboard_layouts").select("*");
      if (error !== null) {
        throw error;
      }
      return data.map((item) =>
        Object.assign(item, { layout: dashboardLayoutSchema.parse(item.layout) }),
      );
    },
  });

  useEffect(() => {
    if (editing || layouts.data === undefined || me === null || me === undefined) {
      return;
    }
    const stored =
      target === "personal"
        ? layouts.data.find((item) => item.user_id === me.profile.id)
        : layouts.data.find((item) => item.user_id === null && item.role === target);
    setLayout(normalizeLayout(stored?.layout ?? defaultLayout(targetRole), targetRole));
    setHistory([]);
    setFuture([]);
  }, [editing, layouts.data, me, target, targetRole]);

  const save = useMutation({
    mutationFn: async () => {
      if (me === null || me === undefined) {
        throw new Error("Sign in again");
      }
      const existing =
        target === "personal"
          ? layouts.data?.find((item) => item.user_id === me.profile.id)
          : layouts.data?.find((item) => item.user_id === null && item.role === target);
      const normalized = normalizeLayout(layout, targetRole);
      const result =
        existing === undefined
          ? await supabase
              .from("dashboard_layouts")
              .insert(
                target === "personal"
                  ? { user_id: me.profile.id, layout: normalized }
                  : { role: target, is_default: true, layout: normalized },
              )
          : await supabase
              .from("dashboard_layouts")
              .update({ layout: normalized, updated_at: new Date().toISOString() })
              .eq("id", existing.id);
      if (result.error !== null) {
        throw result.error;
      }
    },
    onSuccess: async () => {
      toast.success(
        target === "personal"
          ? "Your dashboard layout is saved."
          : `${target === "admin" ? "Admin" : "BDR"} default dashboard saved.`,
      );
      setEditing(false);
      await qc.invalidateQueries({ queryKey: ["dashboard-layouts"] });
    },
    onError: () => toast.error("The dashboard layout could not be saved."),
  });

  const update = (next: Array<LayoutItem>): void => {
    setHistory((items) => [...items, layout]);
    setFuture([]);
    setLayout(next);
  };
  const undo = (): void => {
    const previous = history.at(-1);
    if (previous === undefined) {
      return;
    }
    setFuture((items) => [layout, ...items]);
    setLayout(previous);
    setHistory((items) => items.slice(0, -1));
  };
  const redo = (): void => {
    const next = future[0];
    if (next === undefined) {
      return;
    }
    setHistory((items) => [...items, layout]);
    setLayout(next);
    setFuture((items) => items.slice(1));
  };
  const drop = (event: DragEvent<HTMLElement>, targetId: string): void => {
    event.preventDefault();
    if (dragged === null || dragged === targetId) {
      return;
    }
    const source = layout.find((item) => item.id === dragged);
    if (source === undefined) {
      return;
    }
    const without = layout.filter((item) => item.id !== dragged);
    const index = without.findIndex((item) => item.id === targetId);
    without.splice(index < 0 ? without.length : index, 0, source);
    update(without);
    setDragged(null);
  };

  const missing = availableWidgets(layout, targetRole);
  return (
    <section>
      <PageHeader
        title={isAdmin ? "Operations Dashboard" : "My Dashboard"}
        subtitle="Customizable, role-aware visibility into work, calling and quality."
        actions={
          <Button
            disabled={layouts.isPending}
            variant={editing ? "secondary" : "outline"}
            onClick={() => {
              setEditing(!editing);
            }}
          >
            {layouts.isPending
              ? "Loading layout…"
              : editing
                ? "Close customization"
                : "Customize dashboard"}
          </Button>
        }
      />
      <div className="mb-5 rounded-lg border bg-card p-3">{filterBar}</div>
      {layouts.isError ? (
        <div className="mb-5 rounded-lg border p-4">
          <p role="alert">Your saved layout could not load.</p>
          <Button className="mt-2" variant="outline" onClick={() => void layouts.refetch()}>
            Retry layout
          </Button>
        </div>
      ) : null}
      {editing ? (
        <div className="mb-5 space-y-3 rounded-lg border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center gap-2">
            {me?.isSuperAdmin === true ? (
              <Select
                value={target}
                onValueChange={(value) => {
                  if (value === "personal" || value === "admin" || value === "bdr") {
                    setTarget(value);
                    setEditing(false);
                  }
                }}
              >
                <SelectTrigger className="w-52">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="personal">My personal layout</SelectItem>
                  <SelectItem value="admin">Shared admin default</SelectItem>
                  <SelectItem value="bdr">Shared BDR default</SelectItem>
                </SelectContent>
              </Select>
            ) : null}
            <Button size="sm" variant="outline" disabled={history.length === 0} onClick={undo}>
              <Undo2 className="size-4" />
              Undo
            </Button>
            <Button size="sm" variant="outline" disabled={future.length === 0} onClick={redo}>
              <Redo2 className="size-4" />
              Redo
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                update(defaultLayout(targetRole));
              }}
            >
              Reset to role default
            </Button>
            <Button
              size="sm"
              disabled={save.isPending || layouts.data === undefined}
              onClick={() => {
                save.mutate();
              }}
            >
              <Save className="size-4" />
              {save.isPending ? "Saving…" : "Save layout"}
            </Button>
          </div>
          {missing.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Every available widget is on this dashboard.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {missing.map((widget) => (
                <Button
                  key={widget.id}
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    update([...layout, { id: widget.id, size: "small" }]);
                  }}
                >
                  <Plus className="size-3.5" />
                  {widget.title}
                </Button>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Drag widgets to reorder them, or use the arrow buttons. Select the size label to resize.
          </p>
        </div>
      ) : null}
      {snapshot.isPending || layouts.isPending ? (
        <div
          role="status"
          aria-label="Loading dashboard metrics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="space-y-4 rounded-xl border bg-card p-5">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ))}
        </div>
      ) : snapshot.isError ? (
        <div className="rounded-lg border p-6">
          <p role="alert">Dashboard metrics could not load.</p>
          <Button
            className="mt-3"
            variant="outline"
            onClick={() => {
              void snapshot.refetch();
              void activity.refetch();
            }}
          >
            Retry dashboard
          </Button>
        </div>
      ) : snapshot.data === undefined ? null : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {layout.map((item, index) => {
            const definition = widgetDefinition(item.id);
            if (definition === null) {
              return null;
            }
            return (
              <article
                key={item.id}
                draggable={editing}
                onDragStart={() => {
                  setDragged(item.id);
                }}
                onDragOver={(event) => {
                  if (editing) {
                    event.preventDefault();
                  }
                }}
                onDrop={(event) => {
                  drop(event, item.id);
                }}
                className={cn(
                  "min-w-0 rounded-lg border bg-card p-4",
                  sizeClass(item.size),
                  editing && "cursor-grab border-dashed",
                )}
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-medium">{definition.title}</h2>
                    <p className="text-xs text-muted-foreground">{definition.description}</p>
                  </div>
                  {editing ? (
                    <GripVertical className="size-4 shrink-0 text-muted-foreground" />
                  ) : null}
                </div>
                {editing ? (
                  <div className="mb-3 flex flex-wrap gap-1">
                    <Button
                      aria-label={`Move ${definition.title} up`}
                      size="sm"
                      variant="ghost"
                      disabled={index === 0}
                      onClick={() => {
                        update(moveLayoutItem(layout, item.id, -1));
                      }}
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      aria-label={`Move ${definition.title} down`}
                      size="sm"
                      variant="ghost"
                      disabled={index === layout.length - 1}
                      onClick={() => {
                        update(moveLayoutItem(layout, item.id, 1));
                      }}
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        update(
                          layout.map((entry) =>
                            entry.id === item.id
                              ? { ...entry, size: nextLayoutSize(entry.size) }
                              : entry,
                          ),
                        );
                      }}
                    >
                      Size: {item.size}
                    </Button>
                    <Button
                      aria-label={`Remove ${definition.title}`}
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        update(layout.filter((entry) => entry.id !== item.id));
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ) : null}
                {item.id === "activity" && activity.isPending ? (
                  <p className="text-sm text-muted-foreground">Loading activity…</p>
                ) : item.id === "activity" && activity.isError ? (
                  <Button variant="outline" size="sm" onClick={() => void activity.refetch()}>
                    Retry activity
                  </Button>
                ) : (
                  <DashboardWidget
                    id={item.id}
                    snapshot={snapshot.data}
                    activity={activity.data ?? []}
                    userId={me?.profile.id ?? ""}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
