import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Cpu,
  Grid3x3,
  PackageCheck,
  Warehouse,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { wmsKeys } from "@/hooks/useWmsQueries";
import { wmsService } from "@/services/wmsService";
import { extractApiError } from "@/services/api";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/common/States";

const CATEGORY_COLORS = ["#6366F1", "#06B6D4", "#22C55E", "#F59E0B", "#EC4899", "#8B5CF6"];

export function DashboardPage() {
  const { user } = useAuth();
  const canOperate = user?.role === "ADMIN" || user?.role === "TECHNICIAN";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: wmsKeys.dashboard,
    queryFn: () => wmsService.getDashboard(),
    refetchInterval: 30_000,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="border-red-500/30">
        <CardContent className="p-6 text-center space-y-2">
          <p className="text-sm font-medium text-slate-100">Unable to load dashboard metrics</p>
          <p className="text-xs text-slate-400">{extractApiError(error)}</p>
          <Button size="sm" variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { kpis } = data;
  const kpiCards = [
    {
      label: "Total Storage Locations",
      value: kpis.total_storage_locations,
      sub: "5×5 grid excluding A1 gate",
      icon: Warehouse,
      accent: "text-indigo-400",
    },
    {
      label: "Occupied Locations",
      value: kpis.occupied_locations,
      sub: `${kpis.occupancy_percentage}% utilized`,
      icon: Boxes,
      accent: "text-amber-400",
    },
    {
      label: "Available Locations",
      value: kpis.available_locations,
      sub: "Ready for inbound stock",
      icon: PackageCheck,
      accent: "text-emerald-400",
    },
    {
      label: "Occupancy Rate",
      value: `${kpis.occupancy_percentage}%`,
      sub: `${kpis.occupied_locations}/${kpis.total_storage_locations} bays`,
      icon: Grid3x3,
      accent: "text-cyan-400",
    },
    {
      label: "Total Active Pallets",
      value: kpis.total_active_pallets,
      sub: "Currently stored",
      icon: Boxes,
      accent: "text-indigo-400",
    },
    {
      label: "Today's Loads",
      value: kpis.today_loading_operations,
      sub: "Inbound via A1",
      icon: ArrowDownToLine,
      accent: "text-emerald-400",
    },
    {
      label: "Today's Unloads",
      value: kpis.today_unloading_operations,
      sub: "Outbound via A1",
      icon: ArrowUpFromLine,
      accent: "text-cyan-400",
    },
    {
      label: "Shuttle Status",
      value: kpis.shuttle_status,
      sub: `${data.shuttle.shuttle_id} controller`,
      icon: Cpu,
      accent: kpis.shuttle_status === "ERROR" ? "text-red-400" : "text-emerald-400",
    },
  ];

  const occupancySummaryData = [
    { name: "Occupied", value: kpis.occupied_locations, color: "#F59E0B" },
    { name: "Available", value: kpis.available_locations, color: "#22C55E" },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">
            Warehouse Operations Overview
          </h1>
          <p className="text-xs text-slate-400">
            Live database telemetry across storage bays, shuttle transfers, and inventory stock.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/warehouse">Open Floor Plan</Link>
          </Button>
          {canOperate ? (
            <Button asChild size="sm">
              <Link to="/shuttle">Shuttle Dispatch</Link>
            </Button>
          ) : null}
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="hover:border-slate-700 transition-colors">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">{item.label}</span>
                  <Icon className={`h-4 w-4 ${item.accent}`} />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-100">
                  {item.value}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">{item.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts + Overview Widget */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-5">
          <CardHeader>
            <CardTitle>Warehouse Occupancy Split</CardTitle>
            <CardDescription>
              Occupied vs. available storage capacity ({kpis.total_storage_locations} bays total)
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row items-center gap-4">
            <div className="h-48 w-full sm:w-48 shrink-0">
              <ResponsiveContainer width="100%" height={192}>
                <PieChart>
                  <Pie
                    data={occupancySummaryData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={4}
                    isAnimationActive={false}
                  >
                    {occupancySummaryData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111827",
                      borderColor: "#1E293B",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-full sm:w-1/2 space-y-3 text-xs">
              <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Occupied
                  </span>
                  <span className="font-mono font-semibold text-slate-100">
                    {kpis.occupied_locations} bays
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Available
                  </span>
                  <span className="font-mono font-semibold text-slate-100">
                    {kpis.available_locations} bays
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-slate-400">Active Stock by Category</p>
                <div className="flex flex-wrap gap-1.5">
                  {data.category_breakdown.map((cat, idx) => (
                    <Badge key={cat.category} variant="neutral">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                      />
                      {cat.category}: {cat.count}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-7">
          <CardHeader>
            <CardTitle>Location Utilization by Rack Row</CardTitle>
            <CardDescription>
              Occupied vs. open storage bays per horizontal rack row (Row 1 excludes transfer gate A1)
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.row_utilization} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="row" stroke="#94A3B8" fontSize={12} tickLine={false} />
                <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#111827",
                    borderColor: "#1E293B",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="occupied" name="Occupied" stackId="a" fill="#6366F1" isAnimationActive={false} />
                <Bar dataKey="available" name="Available" stackId="a" fill="#1E293B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-cyan-400" /> Recent Stock Movements
            </CardTitle>
            <CardDescription>Latest recorded shuttle load and unload operations</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/activity">Full History</Link>
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="pb-2.5 pr-4 font-medium">Operation</th>
                <th className="pb-2.5 pr-4 font-medium">Pallet</th>
                <th className="pb-2.5 pr-4 font-medium">Type</th>
                <th className="pb-2.5 pr-4 font-medium">Route</th>
                <th className="pb-2.5 pr-4 font-medium">Operator</th>
                <th className="pb-2.5 font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.recent_activity.map((mov) => (
                <tr key={mov.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4 font-mono text-slate-300">{mov.operation_id}</td>
                  <td className="py-2.5 pr-4">
                    <span className="font-mono font-medium text-slate-100">{mov.pallet_id}</span>
                    <span className="ml-2 text-slate-400 hidden sm:inline">{mov.product_name}</span>
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={mov.operation_type === "LOAD" ? "success" : "cyan"}>
                      {mov.operation_type}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-slate-200">
                    {mov.source_code} → {mov.destination_code}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-300">{mov.performed_by_username}</td>
                  <td className="py-2.5 text-slate-400 whitespace-nowrap">
                    {formatDateTime(mov.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
