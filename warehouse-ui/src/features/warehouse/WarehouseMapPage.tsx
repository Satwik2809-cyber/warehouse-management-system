import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowRightLeft,
  Box,
  CheckCircle2,
  Cpu,
  Layers,
  PackageMinus,
  PackagePlus,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useWarehouseMutations, wmsKeys } from "@/hooks/useWmsQueries";
import { wmsService } from "@/services/wmsService";
import { extractApiError } from "@/services/api";
import { cn, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Skeleton } from "@/components/common/States";
import { LoadPalletModal } from "@/features/warehouse/LoadPalletModal";
import type { WarehouseLocation } from "@/types/wms";

type MapFilter = "ALL" | "OCCUPIED" | "AVAILABLE" | "TRANSFER";

const COLUMNS = ["A", "B", "C", "D", "E"];
const ROWS = [1, 2, 3, 4, 5];

export function WarehouseMapPage() {
  const { user } = useAuth();
  const canOperate = user?.role === "ADMIN" || user?.role === "TECHNICIAN";
  const [filter, setFilter] = useState<MapFilter>("ALL");
  const [selectedCode, setSelectedCode] = useState<string>("A1");
  const [loadModalOpen, setLoadModalOpen] = useState(false);
  const [loadModalTarget, setLoadModalTarget] = useState<string | undefined>(undefined);
  const [transferUnloadCode, setTransferUnloadCode] = useState<string>("");

  const { unloadMutation } = useWarehouseMutations();

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: wmsKeys.map,
    queryFn: () => wmsService.getWarehouseMap(),
    refetchInterval: 30_000,
  });

  const locationsByCode = useMemo(() => {
    const map = new Map<string, WarehouseLocation>();
    data?.locations.forEach((loc) => map.set(loc.code, loc));
    return map;
  }, [data]);

  const availableLocations = useMemo(
    () =>
      (data?.locations || []).filter(
        (loc) => loc.location_type === "STORAGE" && !loc.is_occupied
      ),
    [data]
  );

  const occupiedLocations = useMemo(
    () =>
      (data?.locations || []).filter(
        (loc) => loc.location_type === "STORAGE" && loc.is_occupied
      ),
    [data]
  );

  const selectedLocation = locationsByCode.get(selectedCode) || data?.locations[0] || null;

  const matchesFilter = (loc: WarehouseLocation): boolean => {
    if (filter === "ALL") return true;
    if (filter === "TRANSFER") return loc.location_type === "TRANSFER";
    if (filter === "OCCUPIED") return loc.location_type === "STORAGE" && loc.is_occupied;
    if (filter === "AVAILABLE") return loc.location_type === "STORAGE" && !loc.is_occupied;
    return true;
  };

  const handleOpenLoad = (code?: string) => {
    setLoadModalTarget(code);
    setLoadModalOpen(true);
  };

  const handleUnload = async (code: string) => {
    try {
      const res = await unloadMutation.mutateAsync({ location_code: code });
      toast.success(res.detail || `Pallet unloaded from ${code} via A1.`);
    } catch (err) {
      toast.error(extractApiError(err, "Unable to unload pallet."));
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-6 xl:grid-cols-3">
          <Skeleton className="h-[460px] xl:col-span-2" />
          <Skeleton className="h-[460px]" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="border-red-500/30">
        <CardContent className="p-6 text-center space-y-3">
          <ShieldAlert className="mx-auto h-8 w-8 text-red-400" />
          <p className="text-sm font-medium text-slate-100">Failed to load warehouse grid</p>
          <p className="text-xs text-slate-400">{extractApiError(error)}</p>
          <Button variant="secondary" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const shuttleError = data.shuttle.status === "ERROR";

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">
            5×5 Warehouse Floor Plan
          </h1>
          <p className="text-xs text-slate-400">
            {data.summary.occupied_locations} of {data.summary.total_storage_locations} storage bays
            occupied ({data.summary.occupancy_percentage}%) · Station A1 serves as intake/dispatch
            transfer point.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
            Sync Map
          </Button>
          {canOperate ? (
            <Button
              size="sm"
              onClick={() => handleOpenLoad()}
              disabled={availableLocations.length === 0}
            >
              <PackagePlus className="h-3.5 w-3.5" />
              Load Pallet
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filters & Legend Bar */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Grid Filters">
            {(
              [
                { key: "ALL", label: `All (${data.summary.total_grid_locations})` },
                { key: "OCCUPIED", label: `Occupied (${data.summary.occupied_locations})` },
                { key: "AVAILABLE", label: `Available (${data.summary.available_locations})` },
                { key: "TRANSFER", label: "Transfer Point (1)" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border",
                  filter === item.key
                    ? "border-indigo-500/50 bg-indigo-500/20 text-indigo-200"
                    : "border-slate-800 bg-[#0B1120] text-slate-400 hover:text-slate-200"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Transfer (A1)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Occupied
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> Selected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-red-500" /> Fault / Unavailable
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Main Floor Plan + Side Inspector */}
      <div className="grid gap-6 xl:grid-cols-12 items-start">
        <Card className="min-w-0 xl:col-span-8">
          <CardHeader className="border-b border-slate-800/80 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Automated Rack Matrix (A1–E5)</CardTitle>
                <CardDescription>
                  Click any storage bay or transfer gate to inspect stock or trigger shuttle tasks.
                </CardDescription>
              </div>
              <Badge variant={shuttleError ? "danger" : "cyan"}>
                <Cpu className="h-3 w-3" /> {data.shuttle.shuttle_id}: {data.shuttle.status}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 overflow-x-auto">
            <div className="min-w-[540px]">
              {/* Column Axis Headers */}
              <div className="mb-2 grid grid-cols-[36px_repeat(5,minmax(0,1fr))] gap-2.5 text-center">
                <div />
                {COLUMNS.map((col) => (
                  <div
                    key={col}
                    className="rounded-md bg-[#0B1120] py-1 text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-400 border border-slate-800/80"
                  >
                    Bay {col}
                  </div>
                ))}
              </div>

              {/* 5x5 Rows */}
              <div className="space-y-2.5">
                {ROWS.map((row) => (
                  <div
                    key={row}
                    className="grid grid-cols-[36px_repeat(5,minmax(0,1fr))] gap-2.5 items-stretch"
                  >
                    <div className="flex items-center justify-center rounded-md bg-[#0B1120] border border-slate-800/80 text-[11px] font-mono font-semibold text-slate-400">
                      R{row}
                    </div>

                    {COLUMNS.map((col) => {
                      const code = `${col}${row}`;
                      const loc = locationsByCode.get(code);
                      if (!loc) return <div key={code} />;

                      const isSelected = selectedCode === loc.code;
                      const isTransfer = loc.location_type === "TRANSFER";
                      const isOccupied = loc.is_occupied;
                      const dimmed = !matchesFilter(loc);

                      let cellStyle =
                        "border-emerald-500/40 bg-emerald-500/10 hover:border-emerald-400/70 hover:bg-emerald-500/15";
                      let statusBadge = (
                        <span className="rounded px-1.5 py-0.5 text-[10px] font-medium bg-emerald-500/20 text-emerald-300">
                          Empty
                        </span>
                      );

                      if (shuttleError && isTransfer) {
                        cellStyle = "border-red-500/60 bg-red-500/15 hover:border-red-400";
                        statusBadge = (
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-medium bg-red-500/20 text-red-300">
                            Error
                          </span>
                        );
                      } else if (isTransfer) {
                        cellStyle =
                          "border-blue-500/50 bg-blue-500/15 hover:border-blue-400/80 hover:bg-blue-500/20";
                        statusBadge = (
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-medium bg-blue-500/25 text-blue-200">
                            Transfer
                          </span>
                        );
                      } else if (isOccupied) {
                        cellStyle =
                          "border-amber-500/50 bg-amber-500/15 hover:border-amber-400/80 hover:bg-amber-500/20";
                        statusBadge = (
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-medium bg-amber-500/25 text-amber-200">
                            Occupied
                          </span>
                        );
                      }

                      return (
                        <button
                          key={loc.code}
                          type="button"
                          data-testid={`grid-cell-${loc.code}`}
                          onClick={() => setSelectedCode(loc.code)}
                          className={cn(
                            "group relative flex min-h-[86px] flex-col justify-between rounded-xl border p-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
                            cellStyle,
                            isSelected &&
                              "ring-2 ring-indigo-500 border-indigo-400 bg-indigo-500/20 shadow-md",
                            dimmed && "opacity-30"
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-xs font-bold text-slate-100">
                              {loc.code}
                            </span>
                            {statusBadge}
                          </div>

                          {isTransfer ? (
                            <div className="mt-2">
                              <p className="text-[11px] font-medium text-blue-200 flex items-center gap-1">
                                <ArrowRightLeft className="h-3 w-3" /> Shuttle Gate
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">
                                Intake / Dispatch
                              </p>
                            </div>
                          ) : isOccupied && loc.current_pallet ? (
                            <div className="mt-2 space-y-0.5">
                              <p className="font-mono text-[11px] font-semibold text-slate-100 truncate">
                                {loc.current_pallet.pallet_id}
                              </p>
                              <p className="text-[10px] text-slate-300/90 truncate">
                                {loc.current_pallet.category}
                              </p>
                            </div>
                          ) : (
                            <div className="mt-2">
                              <p className="text-[11px] text-emerald-300/80">Available</p>
                              <p className="text-[10px] text-slate-500">Cap: 1 pallet</p>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Side Inspector Panel */}
        <Card className="min-w-0 xl:col-span-4" data-testid="location-inspector">
          {selectedLocation ? (
            <>
              <CardHeader className="border-b border-slate-800/80">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Layers className="h-4 w-4 text-indigo-400" />
                      Location {selectedLocation.code}
                    </CardTitle>
                    <CardDescription>
                      Row {selectedLocation.row} · Column {selectedLocation.column}
                    </CardDescription>
                  </div>
                  <Badge
                    variant={
                      selectedLocation.location_type === "TRANSFER"
                        ? "cyan"
                        : selectedLocation.is_occupied
                        ? "warning"
                        : "success"
                    }
                  >
                    {selectedLocation.location_type === "TRANSFER"
                      ? "Transfer Point"
                      : selectedLocation.is_occupied
                      ? "Occupied"
                      : "Available"}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-4">
                {selectedLocation.location_type === "TRANSFER" ? (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs space-y-1.5">
                      <p className="font-semibold text-blue-200">
                        Station A1 — Shuttle Transfer Point
                      </p>
                      <p className="text-slate-300 leading-relaxed">
                        Transient intake and dispatch gate. Pallets enter through A1 during loading
                        and exit through A1 when unloaded.
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-3.5 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Shuttle Unit</span>
                        <span className="font-mono font-semibold text-slate-100">
                          {data.shuttle.shuttle_id}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Shuttle State</span>
                        <Badge variant={shuttleError ? "danger" : "success"}>
                          {data.shuttle.status}
                        </Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Last Activity</span>
                        <span className="text-slate-300">
                          {formatDateTime(data.shuttle.last_operation_at)}
                        </span>
                      </div>
                      {data.last_shuttle_operation ? (
                        <div className="border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                          Last transfer:{" "}
                          <span className="font-mono text-slate-200">
                            {data.last_shuttle_operation.pallet_id}
                          </span>{" "}
                          ({data.last_shuttle_operation.source_code} →{" "}
                          {data.last_shuttle_operation.destination_code})
                        </div>
                      ) : null}
                    </div>

                    {canOperate ? (
                      <div className="space-y-3 border-t border-slate-800 pt-3">
                        <p className="text-xs font-semibold text-slate-200">
                          Transfer Point Workflows
                        </p>
                        <Button
                          className="w-full"
                          size="sm"
                          onClick={() => handleOpenLoad()}
                          disabled={availableLocations.length === 0}
                        >
                          <PackagePlus className="h-4 w-4" />
                          Load Inbound Pallet via A1
                        </Button>

                        {occupiedLocations.length > 0 ? (
                          <div className="space-y-2 rounded-lg border border-slate-800 bg-[#0B1120]/50 p-3">
                            <p className="text-[11px] font-medium text-slate-300">
                              Dispatch Occupied Bay to A1
                            </p>
                            <div className="flex gap-2">
                              <Select
                                aria-label="Select occupied bay to unload"
                                value={transferUnloadCode || occupiedLocations[0]?.code || ""}
                                onChange={(e) => setTransferUnloadCode(e.target.value)}
                              >
                                {occupiedLocations.map((loc) => (
                                  <option key={loc.code} value={loc.code}>
                                    {loc.code} — {loc.current_pallet?.pallet_id}
                                  </option>
                                ))}
                              </Select>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={unloadMutation.isPending}
                                onClick={() =>
                                  handleUnload(transferUnloadCode || occupiedLocations[0].code)
                                }
                              >
                                Unload
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        Read-only mode: Auditors cannot initiate shuttle transfers.
                      </p>
                    )}
                  </div>
                ) : selectedLocation.is_occupied && selectedLocation.current_pallet ? (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-bold text-amber-200">
                          {selectedLocation.current_pallet.pallet_id}
                        </span>
                        <Badge variant="warning">STORED</Badge>
                      </div>
                      <p className="mt-1 text-xs font-medium text-slate-100">
                        {selectedLocation.current_pallet.product_name}
                      </p>
                    </div>

                    <dl className="space-y-2.5 text-xs">
                      <div className="flex justify-between border-b border-slate-800/80 pb-2">
                        <dt className="text-slate-400">SKU</dt>
                        <dd className="font-mono text-slate-100">
                          {selectedLocation.current_pallet.sku}
                        </dd>
                      </div>
                      <div className="flex justify-between border-b border-slate-800/80 pb-2">
                        <dt className="text-slate-400">Category</dt>
                        <dd className="text-slate-100">{selectedLocation.current_pallet.category}</dd>
                      </div>
                      <div className="flex justify-between border-b border-slate-800/80 pb-2">
                        <dt className="text-slate-400">Quantity</dt>
                        <dd className="font-mono font-semibold text-slate-100">
                          {selectedLocation.current_pallet.quantity} units
                        </dd>
                      </div>
                      <div className="flex justify-between border-b border-slate-800/80 pb-2">
                        <dt className="text-slate-400">Date Loaded</dt>
                        <dd className="text-slate-200">
                          {formatDateTime(selectedLocation.current_pallet.loaded_at)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-400">Current Location</dt>
                        <dd className="font-mono font-semibold text-indigo-300">
                          {selectedLocation.code}
                        </dd>
                      </div>
                    </dl>

                    {canOperate ? (
                      <Button
                        variant="destructive"
                        className="w-full"
                        disabled={unloadMutation.isPending}
                        onClick={() => handleUnload(selectedLocation.code)}
                      >
                        <PackageMinus className="h-4 w-4" />
                        {unloadMutation.isPending
                          ? "Unloading via A1..."
                          : `Unload Pallet from ${selectedLocation.code}`}
                      </Button>
                    ) : (
                      <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-3 text-xs text-slate-400">
                        Auditor access is read-only. Stock unloading is disabled.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-center space-y-1.5">
                      <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-400" />
                      <p className="text-sm font-medium text-emerald-200">Location Available</p>
                      <p className="text-xs text-slate-400">
                        Storage bay {selectedLocation.code} is empty and ready to receive 1 pallet.
                      </p>
                    </div>

                    {canOperate ? (
                      <Button
                        className="w-full"
                        onClick={() => handleOpenLoad(selectedLocation.code)}
                      >
                        <Box className="h-4 w-4" />
                        Load Pallet into {selectedLocation.code}
                      </Button>
                    ) : (
                      <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-3 text-xs text-slate-400">
                        Auditor access is read-only. Pallet loading is disabled.
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </>
          ) : null}
        </Card>
      </div>

      <LoadPalletModal
        open={loadModalOpen}
        onOpenChange={setLoadModalOpen}
        defaultDestination={loadModalTarget}
        availableLocations={availableLocations}
      />
    </div>
  );
}
