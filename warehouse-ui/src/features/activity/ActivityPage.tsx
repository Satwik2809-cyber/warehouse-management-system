import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, Search } from "lucide-react";
import { wmsKeys } from "@/hooks/useWmsQueries";
import { wmsService } from "@/services/wmsService";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/common/States";

export function ActivityPage() {
  const [search, setSearch] = useState("");
  const [operationType, setOperationType] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [palletFilter, setPalletFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: [
      ...wmsKeys.movements,
      { search, operationType, userFilter, palletFilter, dateFrom, dateTo, page },
    ],
    queryFn: () =>
      wmsService.getMovements({
        search: search || undefined,
        operation_type: operationType || undefined,
        user: userFilter || undefined,
        pallet: palletFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        page_size: 15,
      }),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.count / 15)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-100">
          Warehouse Activity History
        </h1>
        <p className="text-xs text-slate-400">
          Immutable audit log of all pallet loading and unloading operations.
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <Input
              placeholder="Search operation or bay..."
              className="pl-8"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            aria-label="Filter by operation type"
            value={operationType}
            onChange={(e) => {
              setOperationType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Operations</option>
            <option value="LOAD">LOAD</option>
            <option value="UNLOAD">UNLOAD</option>
          </Select>
          <Input
            placeholder="Filter by operator..."
            value={userFilter}
            onChange={(e) => {
              setUserFilter(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Filter by pallet ID..."
            value={palletFilter}
            onChange={(e) => {
              setPalletFilter(e.target.value);
              setPage(1);
            }}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="date"
              aria-label="Date from"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />
            <Input
              type="date"
              aria-label="Date to"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Activity Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : !data || data.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Activity}
                title="No activity records match"
                description="Clear or adjust your date, operator, or pallet filters."
              />
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-[#111827]/70 text-slate-400">
                  <th className="px-4 py-3 font-medium">Operation ID</th>
                  <th className="px-4 py-3 font-medium">Pallet ID</th>
                  <th className="px-4 py-3 font-medium">Operation Type</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Destination</th>
                  <th className="px-4 py-3 font-medium">Performed By</th>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                  <th className="px-4 py-3 font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.results.map((mov) => (
                  <tr key={mov.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-mono text-slate-300">{mov.operation_id}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-100">
                      {mov.pallet_id}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={mov.operation_type === "LOAD" ? "success" : "cyan"}>
                        {mov.operation_type}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200">{mov.source_code}</td>
                    <td className="px-4 py-3 font-mono text-slate-200">{mov.destination_code}</td>
                    <td className="px-4 py-3 text-slate-300">
                      {mov.performed_by_username}{" "}
                      <span className="text-[10px] text-slate-500">({mov.performed_by_role})</span>
                    </td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                      {formatDateTime(mov.timestamp)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={mov.status === "COMPLETED" ? "success" : "danger"}>
                        {mov.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {data && data.count > 15 ? (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {page} of {totalPages} ({data.count} total operations)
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
    </div>
  );
}
