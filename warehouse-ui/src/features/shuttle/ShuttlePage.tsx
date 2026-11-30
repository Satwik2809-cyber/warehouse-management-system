import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, Cpu, PackageMinus, PackagePlus } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useWarehouseMutations, wmsKeys } from "@/hooks/useWmsQueries";
import { wmsService } from "@/services/wmsService";
import { extractApiError } from "@/services/api";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/common/States";
import { LoadPalletModal } from "@/features/warehouse/LoadPalletModal";

export function ShuttlePage() {
  const { user } = useAuth();
  const canOperate = user?.role === "ADMIN" || user?.role === "TECHNICIAN";

  const [loadModalOpen, setLoadModalOpen] = useState(false);
  const [selectedUnloadCode, setSelectedUnloadCode] = useState("");
  const [page, setPage] = useState(1);

  const { unloadMutation } = useWarehouseMutations();

  const { data: statusData, isLoading: statusLoading } = useQuery({
    queryKey: [...wmsKeys.shuttle, "status"],
    queryFn: () => wmsService.getShuttleStatus(),
  });

  const { data: mapData } = useQuery({
    queryKey: wmsKeys.map,
    queryFn: () => wmsService.getWarehouseMap(),
  });

  const { data: historyData, isLoading: historyLoading } = useQuery({
    queryKey: [...wmsKeys.shuttle, "history", page],
    queryFn: () => wmsService.getShuttleHistory({ page, page_size: 10 }),
  });

  const availableLocations =
    mapData?.locations.filter((loc) => loc.location_type === "STORAGE" && !loc.is_occupied) || [];
  const occupiedLocations =
    mapData?.locations.filter((loc) => loc.location_type === "STORAGE" && loc.is_occupied) || [];

  const handleDispatchUnload = async () => {
    const target = selectedUnloadCode || occupiedLocations[0]?.code;
    if (!target) return;
    try {
      const res = await unloadMutation.mutateAsync({ location_code: target });
      toast.success(res.detail || `Shuttle unloaded ${target} to A1.`);
    } catch (err) {
      toast.error(extractApiError(err, "Shuttle unload failed."));
    }
  };

  if (statusLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const shuttle = statusData?.shuttle;
  const lastOp = statusData?.last_operation;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">
            Shuttle Operations Console
          </h1>
          <p className="text-xs text-slate-400">
            Immediate atomic pallet transfers between bay A1 and storage cells. Shuttle resets to
            IDLE upon completion.
          </p>
        </div>

        {canOperate ? (
          <Button
            size="sm"
            onClick={() => setLoadModalOpen(true)}
            disabled={availableLocations.length === 0}
          >
            <PackagePlus className="h-4 w-4" /> Execute Load Transfer
          </Button>
        ) : null}
      </div>

      {/* Shuttle Status + Dispatch Controls */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-7">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-cyan-400" />
                  Unit {shuttle?.shuttle_id || "SH-01"} Telemetry
                </CardTitle>
                <CardDescription>Live persisted shuttle controller state</CardDescription>
              </div>
              <Badge
                variant={
                  shuttle?.status === "ERROR"
                    ? "danger"
                    : shuttle?.status === "BUSY"
                    ? "warning"
                    : "success"
                }
              >
                {shuttle?.status || "IDLE"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-3.5 space-y-2">
              <p className="text-slate-400">Current Operation</p>
              <p className="font-mono text-sm font-medium text-slate-100">
                {shuttle?.current_operation || "None (Standing by at A1)"}
              </p>
              <p className="text-[11px] text-slate-500">
                Last completed: {formatDateTime(shuttle?.last_operation_at)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-3.5 space-y-2">
              <p className="text-slate-400">Last Transfer Route</p>
              {lastOp ? (
                <>
                  <div className="flex items-center gap-2 font-mono text-sm font-semibold text-slate-100">
                    <span>{lastOp.source_code}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-cyan-400" />
                    <span>{lastOp.destination_code}</span>
                    <Badge variant={lastOp.operation_type === "LOAD" ? "success" : "cyan"}>
                      {lastOp.operation_type}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Pallet {lastOp.pallet_id} · By {lastOp.initiated_by_username}
                  </p>
                </>
              ) : (
                <p className="text-slate-400">No operations recorded yet.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-5">
          <CardHeader>
            <CardTitle>Shuttle Dispatch Controls</CardTitle>
            <CardDescription>
              {canOperate
                ? "Initiate immediate load or unload shuttle transfers"
                : "Read-only monitoring for Auditor accounts"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canOperate ? (
              <>
                <Button
                  className="w-full"
                  onClick={() => setLoadModalOpen(true)}
                  disabled={availableLocations.length === 0}
                >
                  <PackagePlus className="h-4 w-4" />
                  Load Pallet (A1 → Storage Bay)
                </Button>

                <div className="space-y-2 rounded-lg border border-slate-800 bg-[#0B1120]/60 p-3.5">
                  <p className="text-xs font-medium text-slate-300">
                    Unload Pallet (Storage Bay → A1)
                  </p>
                  <div className="flex gap-2">
                    <Select
                      aria-label="Occupied bay to unload"
                      value={selectedUnloadCode || occupiedLocations[0]?.code || ""}
                      onChange={(e) => setSelectedUnloadCode(e.target.value)}
                      disabled={occupiedLocations.length === 0}
                    >
                      {occupiedLocations.length === 0 ? (
                        <option value="">No occupied bays</option>
                      ) : (
                        occupiedLocations.map((loc) => (
                          <option key={loc.code} value={loc.code}>
                            {loc.code} — {loc.current_pallet?.pallet_id}
                          </option>
                        ))
                      )}
                    </Select>
                    <Button
                      variant="destructive"
                      disabled={occupiedLocations.length === 0 || unloadMutation.isPending}
                      onClick={handleDispatchUnload}
                    >
                      <PackageMinus className="h-4 w-4" /> Unload
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-4 text-xs text-slate-400">
                Auditors can inspect live shuttle status and operation logs, but cannot execute
                loading or unloading transfers.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Operation History */}
      <Card>
        <CardHeader>
          <CardTitle>Shuttle Operation History</CardTitle>
          <CardDescription>Completed shuttle transfer cycles recorded in PostgreSQL / SQLite</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {historyLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : !historyData || historyData.results.length === 0 ? (
            <EmptyState
              icon={Cpu}
              title="No shuttle operations yet"
              description="Operations will appear here after pallets are loaded or unloaded."
            />
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-2.5 pr-4 font-medium">Operation ID</th>
                  <th className="pb-2.5 pr-4 font-medium">Pallet</th>
                  <th className="pb-2.5 pr-4 font-medium">Type</th>
                  <th className="pb-2.5 pr-4 font-medium">Source</th>
                  <th className="pb-2.5 pr-4 font-medium">Destination</th>
                  <th className="pb-2.5 pr-4 font-medium">Initiated By</th>
                  <th className="pb-2.5 pr-4 font-medium">Status</th>
                  <th className="pb-2.5 font-medium">Completed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {historyData.results.map((op) => (
                  <tr key={op.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-4 font-mono text-slate-300">{op.operation_id}</td>
                    <td className="py-2.5 pr-4 font-mono font-medium text-slate-100">
                      {op.pallet_id}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge variant={op.operation_type === "LOAD" ? "success" : "cyan"}>
                        {op.operation_type}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-200">{op.source_code}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-200">{op.destination_code}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{op.initiated_by_username}</td>
                    <td className="py-2.5 pr-4">
                      <Badge variant="success">{op.status}</Badge>
                    </td>
                    <td className="py-2.5 text-slate-400 whitespace-nowrap">
                      {formatDateTime(op.completed_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {historyData && historyData.count > 10 ? (
            <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
              <span>Page {page}</span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!historyData.next}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <LoadPalletModal
        open={loadModalOpen}
        onOpenChange={setLoadModalOpen}
        availableLocations={availableLocations}
      />
    </div>
  );
}
