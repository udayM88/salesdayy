import { useEffect, useState } from "react";
import type { JSX, ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BarChart3,
  BookOpen,
  LibraryBig,
  Clock,
  Coffee,
  Headphones,
  LayoutDashboard,
  ListChecks,
  LogIn,
  LogOut,
  Menu,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  PhoneCall,
  Repeat,
  Search,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { Me } from "@/hooks/use-auth";
import { useAttendance, useNow } from "@/hooks/use-attendance";
import { formatHours, shiftWorkSeconds } from "@/lib/crm";
import { isPreviewHost } from "@/lib/preview-host";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { useSoftphone } from "./softphone";
import { cn } from "@/lib/utils";

type NavItem = {
  to:
    | "/dashboard"
    | "/leads"
    | "/campaigns"
    | "/calls"
    | "/quality"
    | "/attendance"
    | "/monitor"
    | "/dialer"
    | "/playbooks"
    | "/campaign-library"
    | "/team";
  label: string;
  icon: ReactNode;
};

const ADMIN_NAV: Array<NavItem> = [
  { to: "/dashboard", label: "Dashboard", icon: <LayoutDashboard className="size-4" /> },
  { to: "/team", label: "Team", icon: <Users className="size-4" /> },
  { to: "/leads", label: "Data", icon: <ListChecks className="size-4" /> },
  { to: "/campaigns", label: "Campaigns", icon: <Megaphone className="size-4" /> },
  { to: "/campaign-library", label: "Campaign Library", icon: <LibraryBig className="size-4" /> },
  { to: "/quality", label: "Quality", icon: <PhoneCall className="size-4" /> },
  { to: "/attendance", label: "Attendance", icon: <Clock className="size-4" /> },
  { to: "/monitor", label: "Live Monitor", icon: <Headphones className="size-4" /> },
  { to: "/playbooks", label: "Calling Playbooks", icon: <BookOpen className="size-4" /> },
];

const BDR_NAV: Array<NavItem> = [
  { to: "/dashboard", label: "Dashboard", icon: <LayoutDashboard className="size-4" /> },
  { to: "/dialer", label: "Dialer", icon: <Phone className="size-4" /> },
  { to: "/leads", label: "My Data", icon: <ListChecks className="size-4" /> },
  { to: "/quality", label: "My Quality", icon: <BarChart3 className="size-4" /> },
  { to: "/campaign-library", label: "Campaign Library", icon: <LibraryBig className="size-4" /> },
  { to: "/playbooks", label: "Calling Playbooks", icon: <BookOpen className="size-4" /> },
];

export function AppShell({ me, children }: { me: Me; children: ReactNode }): JSX.Element {
  const nav = me.role === "admin" ? ADMIN_NAV : BDR_NAV;
  const [collapsed, setCollapsed] = useState(
    () =>
      typeof window !== "undefined" &&
      window.localStorage.getItem("pulse-sidebar-collapsed") === "true",
  );
  useEffect(() => {
    window.localStorage.setItem("pulse-sidebar-collapsed", String(collapsed));
  }, [collapsed]);
  const toggleSidebar = (): void => {
    setCollapsed((current) => !current);
  };
  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 motion-reduce:transition-none md:flex",
          collapsed ? "w-[4.5rem]" : "w-60",
        )}
      >
        <SidebarContent me={me} nav={nav} collapsed={collapsed} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <Header me={me} nav={nav} collapsed={collapsed} onToggleSidebar={toggleSidebar} />
        {children}
      </div>
    </div>
  );
}

function SidebarContent({
  me,
  nav,
  onNavigate,
  collapsed = false,
}: {
  me: Me;
  nav: Array<NavItem>;
  onNavigate?: () => void;
  collapsed?: boolean;
}): JSX.Element {
  return (
    <div className="flex h-full w-full flex-col">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-border",
          collapsed ? "justify-center px-2" : "px-5",
        )}
      >
        <span className="grid size-8 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
          <Phone className="size-4" />
        </span>
        {collapsed ? null : (
          <span className="font-semibold tracking-tight text-sidebar-accent-foreground">
            PulseDial
          </span>
        )}
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <nav
          aria-label="Main navigation"
          className={cn("space-y-1 py-4", collapsed ? "px-2" : "px-3")}
        >
          <TooltipProvider delayDuration={150}>
            {nav.map((item) => (
              <Tooltip key={item.to}>
                <TooltipTrigger asChild>
                  <Link
                    to={item.to}
                    onClick={onNavigate}
                    aria-label={collapsed ? item.label : undefined}
                    className={cn(
                      "flex min-h-10 items-center gap-3 rounded-lg border border-transparent text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                      collapsed ? "justify-center px-2" : "px-3",
                    )}
                    activeProps={{
                      className:
                        "border-sidebar-primary/25 bg-sidebar-primary/15 text-sidebar-primary font-semibold",
                    }}
                  >
                    {item.icon}
                    {collapsed ? null : item.label}
                  </Link>
                </TooltipTrigger>
                {collapsed ? <TooltipContent side="right">{item.label}</TooltipContent> : null}
              </Tooltip>
            ))}
          </TooltipProvider>
        </nav>
      </ScrollArea>
      <div
        className={cn(
          "shrink-0 border-t border-sidebar-border py-4 text-xs",
          collapsed ? "grid place-items-center px-2" : "px-5",
        )}
      >
        {collapsed ? (
          <Avatar className="size-9">
            <AvatarFallback className="bg-sidebar-accent text-sidebar-accent-foreground">
              {me.profile.full_name.charAt(0)}
            </AvatarFallback>
          </Avatar>
        ) : (
          <>
            <p className="truncate font-semibold text-sidebar-accent-foreground">
              {me.profile.full_name}
            </p>
            <p className="mt-1 opacity-70">
              {me.isSuperAdmin === true
                ? "Super Admin"
                : me.role === "admin"
                  ? "Admin · Operations Director"
                  : "BDR · Sales Executive"}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Header({
  me,
  nav,
  collapsed,
  onToggleSidebar,
}: {
  me: Me;
  nav: Array<NavItem>;
  collapsed: boolean;
  onToggleSidebar: () => void;
}): JSX.Element {
  const softphone = useSoftphone();
  const [preview, setPreview] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const currentPage = nav.find((item) => location.pathname === item.to)?.label ?? "Workspace";
  useEffect(() => {
    setPreview(isPreviewHost(window.location.hostname));
  }, []);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent): void => {
      if (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const switchRole = async (): Promise<void> => {
    if (softphone.phase !== "idle") {
      toast.warning("Finish your current call before switching.");
      return;
    }
    const target = me.role === "admin" ? DEMO_ACCOUNTS.bdr : DEMO_ACCOUNTS.admin;
    await supabase.auth.signOut();
    qc.clear();
    const { error } = await supabase.auth.signInWithPassword({
      email: target.email,
      password: target.password,
    });
    if (error !== null) {
      toast.error("Couldn't switch accounts. Sign in again.");
      await navigate({ to: "/" });
      return;
    }
    await navigate({ to: me.role === "admin" ? "/dialer" : "/dashboard" });
  };

  const signOut = async (): Promise<void> => {
    if (softphone.phase !== "idle") {
      toast.warning("Finish your current call before signing out.");
      return;
    }
    await supabase.auth.signOut();
    qc.clear();
    await navigate({ to: "/" });
  };

  return (
    <header className="sticky top-0 z-20 flex min-h-14 flex-wrap items-center gap-3 border-b bg-card/95 px-4 py-2 backdrop-blur xl:h-14 xl:flex-nowrap xl:py-0">
      <Button
        variant="ghost"
        size="icon"
        className="hidden md:inline-flex"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed}
        onClick={onToggleSidebar}
      >
        {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
      </Button>
      <Sheet open={navigationOpen} onOpenChange={setNavigationOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation">
            <Menu className="size-5" />
          </Button>
        </SheetTrigger>
        <SheetContent
          side="left"
          className="w-72 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground sm:max-w-72"
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarContent
            me={me}
            nav={nav}
            onNavigate={() => {
              setNavigationOpen(false);
            }}
          />
        </SheetContent>
      </Sheet>
      {me.role === "bdr" ? (
        <AttendanceControls userId={me.profile.id} />
      ) : (
        <p className="hidden text-sm font-semibold text-foreground sm:block">{currentPage}</p>
      )}
      <div className="ml-auto flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="hidden gap-3 text-muted-foreground sm:inline-flex"
          onClick={() => {
            setSearchOpen(true);
          }}
          aria-label="Search pages"
        >
          <Search className="size-4" /> <span className="hidden lg:inline">Search pages</span>
          <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 text-[10px] lg:inline">
            Ctrl K
          </kbd>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="sm:hidden"
          onClick={() => {
            setSearchOpen(true);
          }}
          aria-label="Search pages"
        >
          <Search className="size-4" />
        </Button>
        <Button
          variant={softphone.open ? "secondary" : "outline"}
          size="sm"
          onClick={() => {
            softphone.setOpen(!softphone.open);
          }}
        >
          <Phone className="size-4" /> Softphone
          {softphone.phase === "idle" ? null : (
            <span className="size-2 animate-pulse rounded-full bg-success" />
          )}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Account menu for ${me.profile.full_name}`}
            >
              <Avatar className="size-8">
                <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
                  {me.profile.full_name
                    .split(" ")
                    .map((p) => p.charAt(0))
                    .join("")
                    .slice(0, 2)}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>
              <p>{me.profile.full_name}</p>
              <p className="text-xs font-normal text-muted-foreground">{me.profile.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {preview ? (
              <DropdownMenuItem onSelect={() => void switchRole()}>
                <Repeat className="size-4" /> Switch to {me.role === "admin" ? "BDR" : "Admin"} demo
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => void signOut()}>
              <LogOut className="size-4" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
        <CommandInput placeholder="Go to a page…" />
        <CommandList>
          <CommandEmpty>No matching page.</CommandEmpty>
          <CommandGroup heading="Pages">
            {nav.map((item) => (
              <CommandItem
                key={item.to}
                value={item.label}
                onSelect={() => {
                  setSearchOpen(false);
                  void navigate({ to: item.to });
                }}
              >
                {item.icon}
                {item.label}
                {location.pathname === item.to ? <CommandShortcut>Current</CommandShortcut> : null}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </header>
  );
}

function AttendanceControls({ userId }: { userId: string }): JSX.Element {
  const { attendance, loading, pending, clockIn, clockOut, startBreak, endBreak } =
    useAttendance(userId);
  const softphone = useSoftphone();
  const now = useNow();
  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading shift…</p>;
  }
  if (attendance.shift === null) {
    return (
      <div className="flex items-center gap-3">
        <StatusDot tone="muted" label="Clocked out" />
        <Button size="sm" disabled={pending} onClick={clockIn}>
          <LogIn className="size-4" /> Clock In
        </Button>
      </div>
    );
  }
  const { worked, onBreak } = shiftWorkSeconds(attendance.shift, attendance.breaks, now);
  const brk = attendance.openBreak;
  const onCall = softphone.phase !== "idle";
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      {brk === null ? (
        <StatusDot tone={onCall ? "info" : "success"} label={onCall ? "On call" : "Available"} />
      ) : (
        <StatusDot
          tone="warning"
          label={`${brk.kind === "lunch" ? "Lunch" : "Rest break"} · ${formatHours(Math.round((now - new Date(brk.started_at).getTime()) / 1000))}`}
        />
      )}
      <span
        className="font-mono text-xs tabular-nums text-muted-foreground"
        title="Worked time, excluding breaks"
      >
        Shift {formatHours(worked)} · Breaks {formatHours(onBreak)}
      </span>
      {brk === null ? (
        <>
          <Button
            size="sm"
            variant="outline"
            disabled={pending || onCall}
            onClick={() => {
              startBreak("lunch");
            }}
          >
            <UtensilsCrossed className="size-4" /> Lunch
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending || onCall}
            onClick={() => {
              startBreak("rest");
            }}
          >
            <Coffee className="size-4" /> Rest Break
          </Button>
        </>
      ) : (
        <Button size="sm" variant="secondary" disabled={pending} onClick={endBreak}>
          End break
        </Button>
      )}
      <Button size="sm" variant="ghost" disabled={pending || onCall} onClick={clockOut}>
        <LogOut className="size-4" /> Clock Out
      </Button>
    </div>
  );
}

export function StatusDot({
  tone,
  label,
}: {
  tone: "success" | "warning" | "info" | "muted";
  label: string;
}): JSX.Element {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      <span
        className={cn(
          "size-2 rounded-full",
          tone === "success"
            ? "bg-success"
            : tone === "warning"
              ? "bg-warning"
              : tone === "info"
                ? "bg-info"
                : "bg-muted-foreground/50",
        )}
      />
      {label}
    </span>
  );
}
