import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowUpDown,
  Boxes,
  History,
  PackageMinus,
  PackagePlus,
  Search,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useWarehouseMutations, wmsKeys } from "@/hooks/useWmsQueries";
import { wmsService } from "@/services/wmsService";
import { extractApiError } from "@/services/api";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/common/States";
import { LoadPalletModal } from "@/features/warehouse/LoadPalletModal";
import type { Pallet } from "@/types/wms";

export function InventoryPage() {
  const { user } = useAuth();
  const canOperate = user?.role === "ADMIN" || user?.role === "TECHNICIAN";

  const [tab, setTab] = useState<"STORED" | "UNLOADED">("STORED");
  const [search, setSearch] = useState("");
  const [skuFilter, setSkuFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [ordering, setOrdering] = useState("-updated_at");
  const [page, setPage] = useState(1);
  const [selectedPalletId, setSelectedPalletId] = useState<number | null>(null);
  const [loadModalOpen, setLoadModalOpen] = useState(false);

  const { unloadMutation } = useWarehouseMutations();

  const { data: mapData } = useQuery({
    queryKey: wmsKeys.map,
    queryFn: () => wmsService.getWarehouseMap(),
  });

  const { data, isLoading } = useQuery({
    queryKey: [
      "warehouse",
      "pallets",
      { status: tab, search, skuFilter, locationFilter, ordering, page },
    ],
    queryFn: () =>
      wmsService.getPallets({
        status: tab,
        search: search || undefined,
        sku: skuFilter || undefined,
        location: locationFilter || undefined,
        ordering,
        page,
        page_size: 10,
      }),
  });

  const { data: palletDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["warehouse", "pallet", selectedPalletId],
    queryFn: () => wmsService.getPalletDetail(selectedPalletId!),
    enabled: selectedPalletId !== null,
  });

  const availableLocations =
    mapData?.locations.filter((loc) => loc.location_type === "STORAGE" && !loc.is_occupied) || [];

  const toggleSort = (field: string) => {
    setPage(1);
    setOrdering((prev) => (prev === field ? `-${field}` : field));
  };

  const handleUnloadPallet = async (pallet: Pallet) => {
    try {
      const res = await unloadMutation.mutateAsync({ pallet_id: pallet.pallet_id });
      toast.success(res.detail || `Pallet ${pallet.pallet_id} unloaded.`);
      setSelectedPalletId(null);
    } catch (err) {
      toast.error(extractApiError(err, "Failed to unload pallet."));
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.count / 10)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">
            Pallet Inventory Registry
          </h1>
          <p className="text-xs text-slate-400">
            Inspect active warehouse stock separately from historically unloaded pallet records.
          </p>
        </div>

        {canOperate ? (
          <Button
            size="sm"
            onClick={() => setLoadModalOpen(true)}
            disabled={availableLocations.length === 0}
          >
            <PackagePlus className="h-4 w-4" /> Load New Pallet
          </Button>
        ) : null}
      </div>

      {/* Active vs Historical Tabs + Filters */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab("STORED");
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium border transition-colors ${
                  tab === "STORED"
                    ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-200"
                    : "border-slate-800 bg-[#0B1120] text-slate-400 hover:text-slate-200"
                }`}
              >
                <Boxes className="h-3.5 w-3.5" /> Active Stock
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("UNLOADED");
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium border transition-colors ${
                  tab === "UNLOADED"
                    ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-200"
                    : "border-slate-800 bg-[#0B1120] text-slate-400 hover:text-slate-200"
                }`}
              >
                <History className="h-3.5 w-3.5" /> Historical Unloaded
              </button>
            </div>
            <span className="text-xs text-slate-400">
              {data?.count ?? 0} {tab === "STORED" ? "active" : "unloaded"} records
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <Input
                placeholder="Search pallet ID, product, category..."
                className="pl-8"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Input
              placeholder="Filter by SKU (e.g. SKU-SRV)"
              value={skuFilter}
              onChange={(e) => {
                setSkuFilter(e.target.value);
                setPage(1);
              }}
            />
            <Select
              aria-label="Filter by storage location"
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                setPage(1);
              }}
              disabled={tab === "UNLOADED"}
            >
              <option value="">All Locations</option>
              {mapData?.locations
                .filter((loc) => loc.location_type === "STORAGE")
                .map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    Bay {loc.code}
                  </option>
                ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Inventory Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : !data || data.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Boxes}
                title="No matching pallets found"
                description="Try adjusting your search or filter criteria."
              />
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-[#111827]/70 text-slate-400">
                  <th className="px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("pallet_id")}
                      className="inline-flex items-center gap-1 hover:text-slate-200"
                    >
                      Pallet ID <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("product_name")}
                      className="inline-flex items-center gap-1 hover:text-slate-200"
                    >
                      Product <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("quantity")}
                      className="inline-flex items-center gap-1 hover:text-slate-200"
                    >
                      Quantity <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">Location</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("updated_at")}
                      className="inline-flex items-center gap-1 hover:text-slate-200"
                    >
                      Last Updated <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.results.map((pallet) => (
                  <tr key={pallet.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-100">
                      {pallet.pallet_id}
                    </td>
                    <td className="px-4 py-3 text-slate-200">{pallet.product_name}</td>
                    <td className="px-4 py-3 font-mono text-slate-300">{pallet.sku}</td>
                    <td className="px-4 py-3 text-slate-300">{pallet.category}</td>
                    <td className="px-4 py-3 font-mono text-slate-100">{pallet.quantity}</td>
                    <td className="px-4 py-3 font-mono text-indigo-300">
                      {pallet.location_code || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={pallet.status === "STORED" ? "warning" : "neutral"}>
                        {pallet.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                      {formatDateTime(pallet.updated_at)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedPalletId(pallet.id)}
                      >
                        Details
                      </Button>
                      {canOperate && pallet.status === "STORED" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={unloadMutation.isPending}
                          onClick={() => handleUnloadPallet(pallet)}
                        >
                          Unload
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {data && data.count > 10 ? (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {page} of {totalPages}
          </span>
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
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}

      {/* Pallet Detail Modal */}
      <Dialog
        open={selectedPalletId !== null}
        onOpenChange={(open) => !open && setSelectedPalletId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pallet Record Details</DialogTitle>
            <DialogDescription>
              Stock metadata and immutable movement audit trail
            </DialogDescription>
          </DialogHeader>

          {detailLoading || !palletDetail ? (
            <Skeleton className="h-44 w-full" />
          ) : (
            <div className="space-y-4 text-xs">
              <div className="rounded-lg border border-slate-800 bg-[#0B1120]/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-slate-100">
                    {palletDetail.pallet.pallet_id}
                  </span>
                  <Badge variant={palletDetail.pallet.status === "STORED" ? "warning" : "neutral"}>
                    {palletDetail.pallet.status}
                  </Badge>
                </div>
                <p className="text-slate-200 font-medium">{palletDetail.pallet.product_name}</p>
                <div className="grid grid-cols-2 gap-2 pt-1 text-slate-400">
                  <div>SKU: <span className="font-mono text-slate-200">{palletDetail.pallet.sku}</span></div>
                  <div>Qty: <span className="font-mono text-slate-200">{palletDetail.pallet.quantity}</span></div>
                  <div>Category: <span className="text-slate-200">{palletDetail.pallet.category}</span></div>
                  <div>Location: <span className="font-mono text-indigo-300">{palletDetail.pallet.location_code || "Unloaded"}</span></div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-semibold text-slate-200">Movement History</p>
                {palletDetail.movements.map((mov) => (
                  <div
                    key={mov.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B1120]/50 px-3 py-2"
                  >
                    <div>
                      <span className="font-mono text-slate-200">{mov.operation_id}</span>{" "}
                      <Badge variant={mov.operation_type === "LOAD" ? "success" : "cyan"}>
                        {mov.operation_type}
                      </Badge>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {mov.source_code} → {mov.destination_code} by {mov.performed_by_username}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {formatDateTime(mov.timestamp)}
                    </span>
                  </div>
                ))}
              </div>

              {canOperate && palletDetail.pallet.status === "STORED" ? (
                <Button
                  variant="destructive"
                  className="w-full"
                  disabled={unloadMutation.isPending}
                  onClick={() => handleUnloadPallet(palletDetail.pallet)}
                >
                  <PackageMinus className="h-4 w-4" />
                  Unload Pallet via A1
                </Button>
              ) : null}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <LoadPalletModal
        open={loadModalOpen}
        onOpenChange={setLoadModalOpen}
        availableLocations={availableLocations}
      />
    </div>
  );
}
