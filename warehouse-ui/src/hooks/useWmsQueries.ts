import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LoadPalletPayload, UnloadPalletPayload, wmsService } from "@/services/wmsService";

export const wmsKeys = {
  map: ["warehouse", "map"] as const,
  dashboard: ["warehouse", "dashboard"] as const,
  pallets: ["warehouse", "pallets"] as const,
  movements: ["warehouse", "movements"] as const,
  shuttle: ["shuttle"] as const,
  analytics: ["analytics"] as const,
  users: ["accounts", "users"] as const,
};

export function useWarehouseMutations() {
  const queryClient = useQueryClient();

  const invalidateWarehouse = () => {
    queryClient.invalidateQueries({ queryKey: ["warehouse"] });
    queryClient.invalidateQueries({ queryKey: ["shuttle"] });
    queryClient.invalidateQueries({ queryKey: ["analytics"] });
  };

  const loadMutation = useMutation({
    mutationFn: (payload: LoadPalletPayload) => wmsService.loadPallet(payload),
    onSuccess: invalidateWarehouse,
  });

  const unloadMutation = useMutation({
    mutationFn: (payload: UnloadPalletPayload) => wmsService.unloadPallet(payload),
    onSuccess: invalidateWarehouse,
  });

  return { loadMutation, unloadMutation };
}
