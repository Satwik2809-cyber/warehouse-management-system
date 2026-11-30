import React, { useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  ChevronRight,
  Cpu,
  Grid3x3,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { wmsService } from "@/services/wmsService";
import { cn, formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { UserRole } from "@/types/wms";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", to: "/", icon: LayoutDashboard },
  { label: "Warehouse Map", to: "/warehouse", icon: Grid3x3 },
  { label: "Inventory", to: "/inventory", icon: Boxes },
  { label: "Shuttle Operations", to: "/shuttle", icon: Cpu },
  { label: "Analytics", to: "/analytics", icon: BarChart3, roles: ["ADMIN", "AUDITOR"] },
  { label: "User Management", to: "/users", icon: Users, roles: ["ADMIN"] },
  { label: "Activity History", to: "/activity", icon: Activity },
  { label: "Settings", to: "/settings", icon: Settings },
];

const ROUTE_TITLES: Record<string, string> = {
  "/": "Overview",
  "/warehouse": "Warehouse Map",
  "/inventory": "Inventory",
  "/shuttle": "Shuttle Operations",
  "/analytics": "Analytics",
  "/users": "User Management",
  "/activity": "Activity History",
  "/settings": "Settings",
};

function roleBadgeVariant(role: UserRole) {
  if (role === "ADMIN") return "default";
  if (role === "AUDITOR") return "cyan";
  return "success";
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const { data: recentActivity } = useQuery({
    queryKey: ["warehouse", "movements", "notifications"],
    queryFn: () => wmsService.getMovements({ page: 1, page_size: 5 }),
    staleTime: 20_000,
  });

  const visibleNav = useMemo(() => {
    if (!user) return [];
    return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));
  }, [user]);

  const currentPageTitle = ROUTE_TITLES[location.pathname] || "Workspace";

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex h-full flex-col bg-[#111827] border-r border-slate-800/90">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800/80">
        <Link to="/" onClick={onNavigate} className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
            <Warehouse className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-slate-100">AegisWMS</p>
            <p className="text-[11px] text-slate-400">Grid Control v2.4</p>
          </div>
        </Link>
        {onNavigate ? (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <nav aria-label="Primary Navigation" className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/25"
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 border border-transparent"
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-4">
        <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Active Role
            </span>
            <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-slate-200">{user?.username}</span>
            {user ? <Badge variant={roleBadgeVariant(user.role)}>{user.role}</Badge> : null}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#0B1120] text-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0B1120]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-800 bg-[#111827] p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs sm:text-sm">
              <Link to="/" className="text-slate-400 hover:text-slate-200 truncate">
                AegisWMS
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-600" />
              <span className="font-medium text-slate-100 truncate">{currentPageTitle}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notification Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="Recent notifications"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-[#111827] text-slate-300 hover:bg-slate-800 hover:text-slate-100"
              >
                <Bell className="h-4 w-4" />
                {recentActivity && recentActivity.results.length > 0 ? (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-cyan-400" />
                ) : null}
              </button>

              {notifOpen ? (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-800 bg-[#172033] p-3 shadow-panel">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-semibold text-slate-100">Recent Operations</span>
                    <Link
                      to="/activity"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] text-indigo-400 hover:text-indigo-300"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {recentActivity?.results.map((mov) => (
                      <div
                        key={mov.id}
                        className="rounded-lg border border-slate-800/80 bg-[#0B1120]/60 p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-medium text-slate-200">{mov.pallet_id}</span>
                          <Badge variant={mov.operation_type === "LOAD" ? "success" : "cyan"}>
                            {mov.operation_type}
                          </Badge>
                        </div>
                        <p className="mt-1 text-slate-400">
                          {mov.source_code} → {mov.destination_code} by {mov.performed_by_username}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatDateTime(mov.timestamp)}
                        </p>
                      </div>
                    )) || <p className="py-4 text-center text-xs text-slate-400">No recent movements.</p>}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="User profile menu"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-[#111827] px-2.5 py-1.5 text-left hover:bg-slate-800"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-500/20 text-xs font-semibold text-indigo-300">
                  {(user?.username?.[0] || "U").toUpperCase()}
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-medium text-slate-100 leading-tight">{user?.full_name}</p>
                  <p className="text-[10px] text-slate-400 leading-tight">{user?.role}</p>
                </div>
              </button>

              {profileOpen ? (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-800 bg-[#172033] p-2 shadow-panel">
                  <div className="border-b border-slate-800 px-2.5 py-2">
                    <p className="text-xs font-semibold text-slate-100">{user?.full_name}</p>
                    <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
                  </div>
                  <div className="mt-1 space-y-1">
                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-slate-100"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Account & Session
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-red-400 hover:bg-red-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
