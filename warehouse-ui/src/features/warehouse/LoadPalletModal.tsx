import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { PackagePlus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { useWarehouseMutations } from "@/hooks/useWmsQueries";
import { extractApiError } from "@/services/api";
import type { WarehouseLocation } from "@/types/wms";

const CATEGORIES = [
  "Automation",
  "Electronics",
  "Hydraulics",
  "Mechanical",
  "Packaging",
  "Power",
];

const loadPalletSchema = z.object({
  pallet_id: z.string().trim().min(2, "Pallet ID is required (e.g. PLT-2025)"),
  product_name: z.string().trim().min(2, "Product name is required"),
  sku: z.string().trim().min(2, "SKU is required"),
  category: z.string().trim().min(2, "Category is required"),
  quantity: z.coerce.number().int().positive("Quantity must be a positive whole number"),
  destination_code: z.string().trim().min(2, "Destination bay is required"),
  notes: z.string().optional(),
});

type LoadFormValues = z.infer<typeof loadPalletSchema>;

export function LoadPalletModal({
  open,
  onOpenChange,
  defaultDestination,
  availableLocations,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDestination?: string;
  availableLocations: WarehouseLocation[];
}) {
  const { loadMutation } = useWarehouseMutations();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<LoadFormValues>({
    resolver: zodResolver(loadPalletSchema),
    defaultValues: {
      pallet_id: "",
      product_name: "",
      sku: "",
      category: "Automation",
      quantity: 10,
      destination_code: defaultDestination || availableLocations[0]?.code || "",
      notes: "",
    },
  });

  useEffect(() => {
    if (open) {
      setValue(
        "destination_code",
        defaultDestination || availableLocations[0]?.code || ""
      );
    }
  }, [open, defaultDestination, availableLocations, setValue]);

  const onSubmit = async (values: LoadFormValues) => {
    try {
      const res = await loadMutation.mutateAsync(values);
      toast.success(res.detail || `Pallet ${values.pallet_id} loaded into ${values.destination_code}`);
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(extractApiError(err, "Failed to load pallet."));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus className="h-4 w-4 text-indigo-400" /> Load Pallet via Transfer Point A1
          </DialogTitle>
          <DialogDescription>
            Shuttle SH-01 transfers inbound stock from bay A1 to the target storage location.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="load-pallet-id">Pallet ID</Label>
              <Input
                id="load-pallet-id"
                placeholder="PLT-2026"
                {...register("pallet_id")}
              />
              {errors.pallet_id ? (
                <p className="text-[11px] text-red-400">{errors.pallet_id.message}</p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label htmlFor="load-destination">Destination Bay</Label>
              <Select id="load-destination" {...register("destination_code")}>
                {availableLocations.length === 0 ? (
                  <option value="">No available storage bays</option>
                ) : (
                  availableLocations.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.code} (Row {loc.row}, Col {loc.column})
                    </option>
                  ))
                )}
              </Select>
              {errors.destination_code ? (
                <p className="text-[11px] text-red-400">{errors.destination_code.message}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="load-product-name">Product Name</Label>
            <Input
              id="load-product-name"
              placeholder="Precision Actuator Module"
              {...register("product_name")}
            />
            {errors.product_name ? (
              <p className="text-[11px] text-red-400">{errors.product_name.message}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="load-sku">SKU</Label>
              <Input id="load-sku" placeholder="SKU-ACT-900" {...register("sku")} />
              {errors.sku ? <p className="text-[11px] text-red-400">{errors.sku.message}</p> : null}
            </div>
            <div className="space-y-1">
              <Label htmlFor="load-category">Category</Label>
              <Select id="load-category" {...register("category")}>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="load-quantity">Quantity</Label>
              <Input
                id="load-quantity"
                type="number"
                min={1}
                {...register("quantity")}
              />
              {errors.quantity ? (
                <p className="text-[11px] text-red-400">{errors.quantity.message}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="load-notes">Operation Notes (Optional)</Label>
            <Input
              id="load-notes"
              placeholder="Inbound dock intake batch #42"
              {...register("notes")}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loadMutation.isPending || availableLocations.length === 0}
            >
              {loadMutation.isPending ? "Executing Transfer..." : "Confirm Load"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
