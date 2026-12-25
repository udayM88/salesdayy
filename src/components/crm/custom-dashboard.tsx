import { useEffect, useState } from "react";
import type { JSX, ReactNode } from "react";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  LayoutDashboard,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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

function SortableWidget({
  item,
  index,
  editing,
  children,
}: {
  item: LayoutItem;
  index: number;
  editing: boolean;
  children: ReactNode;
}): JSX.Element {
  const { ref, handleRef, isDragging, isDropTarget } = useSortable({
    id: item.id,
    index,
    disabled: !editing,
  });
  return (
    <article
      ref={editing ? ref : undefined}
      data-widget={item.id}
      className={cn(
        "relative min-w-0 rounded-xl border border-border/80 bg-card p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5",
        sizeClass(item.size),
        editing && "border-dashed",
        isDragging && "z-10 opacity-70 shadow-xl",
        isDropTarget && "ring-2 ring-primary/50",
      )}
    >
      {editing ? (
        <button
          ref={handleRef}
          type="button"
          aria-label={`Drag ${widgetDefinition(item.id)?.title ?? "widget"} to reorder`}
          className="absolute right-4 top-4 cursor-grab rounded-md p-1 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
      ) : null}
      {children}
    </article>
  );
}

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
  const drop = (sourceId: string, targetId: string): void => {
    if (sourceId === targetId) {
      return;
    }
    const source = layout.find((item) => item.id === sourceId);
    if (source === undefined) {
      return;
    }
    const without = layout.filter((item) => item.id !== sourceId);
    const index = without.findIndex((item) => item.id === targetId);
    without.splice(index < 0 ? without.length : index, 0, source);
    update(without);
  };

  const missing = availableWidgets(layout, targetRole);
  return (
    <section className="space-y-5">
      <div className="dashboard-hero relative overflow-hidden rounded-2xl p-5 text-white sm:p-7">
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="rounded-xl border border-white/20 bg-white/10 p-3">
              <LayoutDashboard className="size-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {isAdmin ? "Operations dashboard" : "My dashboard"}
              </h1>
              <p className="mt-1 max-w-xl text-sm leading-6 text-white/75">
                {isAdmin
                  ? "Team activity, outcomes and quality in one view."
                  : "Your calling, callbacks and shift in one view."}
              </p>
              {snapshot.data === undefined ? null : (
                <p className="mt-4 text-sm font-medium tabular-nums text-white/90">
                  {snapshot.data.calls.total} calls <span className="mx-2 text-white/45">/</span>{" "}
                  {snapshot.data.calls.connected} connected{" "}
                  <span className="mx-2 text-white/45">/</span> {snapshot.data.calls.meetings}{" "}
                  meetings
                </p>
              )}
            </div>
          </div>
          <Button
            disabled={layouts.isPending}
            variant="secondary"
            className="border border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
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
        </div>
      </div>
      <div className="rounded-xl border border-border/80 bg-card p-4 shadow-sm">{filterBar}</div>
      {layouts.isError ? (
        <div className="mb-5 rounded-lg border p-4">
          <p role="alert">Your saved layout could not load.</p>
          <Button className="mt-2" variant="outline" onClick={() => void layouts.refetch()}>
            Retry layout
          </Button>
        </div>
      ) : null}
      {editing ? (
        <div className="space-y-3 rounded-xl border bg-card p-4 shadow-sm">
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
            <div key={index} className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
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
        <DragDropProvider
          onDragEnd={({ canceled, operation }) => {
            if (!canceled && operation.source !== null && operation.target !== null) {
              drop(String(operation.source.id), String(operation.target.id));
            }
          }}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {layout.map((item, index) => {
              const definition = widgetDefinition(item.id);
              if (definition === null) {
                return null;
              }
              return (
                <SortableWidget key={item.id} item={item} index={index} editing={editing}>
                  <div
                    className={cn("mb-3 flex items-start justify-between gap-2", editing && "pr-8")}
                  >
                    <div>
                      <h2 className="font-semibold tracking-tight">{definition.title}</h2>
                      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                        {definition.description}
                      </p>
                    </div>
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
                    <div role="status" aria-label="Loading activity" className="space-y-3">
                      <Skeleton className="h-10 w-full" />
                      <Skeleton className="h-10 w-full" />
                      <Skeleton className="h-10 w-3/4" />
                    </div>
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
                </SortableWidget>
              );
            })}
          </div>
        </DragDropProvider>
      )}
    </section>
  );
}
