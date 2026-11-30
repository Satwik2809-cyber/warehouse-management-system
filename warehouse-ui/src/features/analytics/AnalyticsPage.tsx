import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Boxes,
  Info,
  PackageCheck,
  Percent,
  Warehouse,
} from "lucide-react";
import { wmsKeys } from "@/hooks/useWmsQueries";
import { wmsService } from "@/services/wmsService";
import { extractApiError } from "@/services/api";
import { formatShortDate } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/common/States";

const RANGES = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: 90, label: "Last 90 days" },
];

export function AnalyticsPage() {
  const [days, setDays] = useState<number>(30);

  const overviewQuery = useQuery({
    queryKey: [...wmsKeys.analytics, "overview", days],
    queryFn: () => wmsService.getAnalyticsOverview(days),
  });

  const occupancyQuery = useQuery({
    queryKey: [...wmsKeys.analytics, "occupancy", days],
    queryFn: () => wmsService.getAnalyticsOccupancy(days),
  });

  const activityQuery = useQuery({
    queryKey: [...wmsKeys.analytics, "activity", days],
    queryFn: () => wmsService.getAnalyticsActivity(days),
  });

  const isLoading =
    overviewQuery.isLoading || occupancyQuery.isLoading || activityQuery.isLoading;
  const isError = overviewQuery.isError || occupancyQuery.isError || activityQuery.isError;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  if (isError || !overviewQuery.data || !occupancyQuery.data || !activityQuery.data) {
    return (
      <Card className="border-red-500/30">
        <CardContent className="p-6 text-center space-y-2">
          <p className="text-sm font-medium text-slate-100">Unable to load analytics data</p>
          <p className="text-xs text-slate-400">
            {extractApiError(overviewQuery.error || occupancyQuery.error || activityQuery.error)}
          </p>
        </CardContent>
      </Card>
    );
  }

  const ov = overviewQuery.data;
  const occ = occupancyQuery.data;
  const act = activityQuery.data;

  const summaryCards = [
    { label: "Total Capacity", value: `${ov.total_capacity} bays`, icon: Warehouse, color: "text-indigo-400" },
    { label: "Current Occupancy", value: `${ov.current_occupancy} pallets`, icon: Boxes, color: "text-amber-400" },
    { label: "Available Capacity", value: `${ov.available_capacity} bays`, icon: PackageCheck, color: "text-emerald-400" },
    { label: "Occupancy Percentage", value: `${ov.occupancy_percentage}%`, icon: Percent, color: "text-cyan-400" },
    { label: `Loading Activity (${days}d)`, value: ov.loading_activity, icon: ArrowDownToLine, color: "text-emerald-400" },
    { label: `Unloading Activity (${days}d)`, value: ov.unloading_activity, icon: ArrowUpFromLine, color: "text-cyan-400" },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Date Range Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">
            Historical Occupancy & Audit Analytics
          </h1>
          <p className="text-xs text-slate-400">
            Auditor and Administrator intelligence across capacity, throughput, and stock history.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#111827] p-1">
          {RANGES.map((range) => (
            <Button
              key={range.days}
              type="button"
              size="sm"
              variant={days === range.days ? "default" : "ghost"}
              onClick={() => setDays(range.days)}
            >
              {range.label}
            </Button>
          ))}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-400">{card.label}</p>
                  <p className="mt-1.5 text-2xl font-semibold text-slate-100">{card.value}</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
                  <Icon className={`h-5 w-5 ${card.color}`} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Reconstructed Occupancy Disclosure Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-xs text-cyan-100">
        <Info className="h-4 w-4 shrink-0 text-cyan-400 mt-0.5" />
        <div>
          <p className="font-semibold text-cyan-200">
            Reconstructed Occupancy History (Operation-Derived)
          </p>
          <p className="mt-0.5 text-cyan-100/80 leading-relaxed">{occ.methodology_note}</p>
        </div>
      </div>

      {/* Historical Occupancy Chart */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-indigo-400" />
                Daily Closing Occupancy ({days}-Day Window)
              </CardTitle>
              <CardDescription>
                Reconstructed from persisted movement records · Days with zero operations carry
                forward prior closing occupancy
              </CardDescription>
            </div>
            <Badge variant="cyan">Reconstructed History</Badge>
          </div>
        </CardHeader>
        <CardContent className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={occ.series} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="occupancyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDate}
                stroke="#94A3B8"
                fontSize={11}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={[0, occ.total_capacity]}
                stroke="#94A3B8"
                fontSize={11}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                labelFormatter={(label) => `Date: ${label}`}
                contentStyle={{
                  backgroundColor: "#111827",
                  borderColor: "#1E293B",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Area
                type="stepAfter"
                dataKey="occupied"
                name="Closing Occupied Bays"
                stroke="#6366F1"
                strokeWidth={2}
                fill="url(#occupancyGrad)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Daily Activity + Top Operators */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-8">
          <CardHeader>
            <CardTitle>Daily Load vs. Unload Throughput</CardTitle>
            <CardDescription>Operation volume across the selected {days}-day window</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={act.daily_activity} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  stroke="#94A3B8"
                  fontSize={11}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#111827",
                    borderColor: "#1E293B",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="loads" name="Loads" fill="#22C55E" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="unloads" name="Unloads" fill="#06B6D4" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-4">
          <CardHeader>
            <CardTitle>Operator Activity Breakdown</CardTitle>
            <CardDescription>Completed movements by operator ({days}d)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {act.top_operators.length === 0 ? (
              <p className="text-xs text-slate-400">No operations in this date window.</p>
            ) : (
              act.top_operators.map((op) => (
                <div
                  key={op.username}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B1120]/60 px-3 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-100">{op.username}</p>
                    <p className="text-[11px] text-slate-400">{op.role}</p>
                  </div>
                  <Badge variant="default">{op.operations} ops</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
