from rest_framework import serializers

from .models import (
    Pallet,
    Shuttle,
    ShuttleOperation,
    StockMovement,
    WarehouseLocation,
)


class PalletSummarySerializer(serializers.ModelSerializer):
    location_code = serializers.CharField(source="current_location.code", read_only=True, default=None)

    class Meta:
        model = Pallet
        fields = (
            "id",
            "pallet_id",
            "product_name",
            "sku",
            "category",
            "quantity",
            "status",
            "location_code",
            "loaded_at",
            "unloaded_at",
            "created_at",
            "updated_at",
        )


class WarehouseLocationSerializer(serializers.ModelSerializer):
    is_occupied = serializers.SerializerMethodField()
    current_pallet = serializers.SerializerMethodField()

    class Meta:
        model = WarehouseLocation
        fields = (
            "id",
            "code",
            "row",
            "column",
            "location_type",
            "is_occupied",
            "current_pallet",
            "created_at",
        )

    def get_is_occupied(self, obj: WarehouseLocation) -> bool:
        if obj.location_type == WarehouseLocation.LocationType.TRANSFER:
            return False
        pallet = getattr(obj, "current_pallet", None)
        return pallet is not None and pallet.status == Pallet.Status.STORED

    def get_current_pallet(self, obj: WarehouseLocation):
        pallet = getattr(obj, "current_pallet", None)
        if pallet is not None and pallet.status == Pallet.Status.STORED:
            return PalletSummarySerializer(pallet).data
        return None


class StockMovementSerializer(serializers.ModelSerializer):
    pallet_id = serializers.CharField(source="pallet.pallet_id", read_only=True)
    product_name = serializers.CharField(source="pallet.product_name", read_only=True)
    sku = serializers.CharField(source="pallet.sku", read_only=True)
    source_code = serializers.CharField(source="source_location.code", read_only=True)
    destination_code = serializers.CharField(source="destination_location.code", read_only=True)
    performed_by_username = serializers.CharField(source="performed_by.username", read_only=True)
    performed_by_role = serializers.CharField(source="performed_by.role", read_only=True)

    class Meta:
        model = StockMovement
        fields = (
            "id",
            "operation_id",
            "pallet_id",
            "product_name",
            "sku",
            "operation_type",
            "source_code",
            "destination_code",
            "performed_by",
            "performed_by_username",
            "performed_by_role",
            "timestamp",
            "status",
            "notes",
        )


class ShuttleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Shuttle
        fields = ("shuttle_id", "status", "current_operation", "last_operation_at")


class ShuttleOperationSerializer(serializers.ModelSerializer):
    shuttle_id = serializers.CharField(source="shuttle.shuttle_id", read_only=True)
    pallet_id = serializers.CharField(source="pallet.pallet_id", read_only=True)
    product_name = serializers.CharField(source="pallet.product_name", read_only=True)
    source_code = serializers.CharField(source="source.code", read_only=True)
    destination_code = serializers.CharField(source="destination.code", read_only=True)
    initiated_by_username = serializers.CharField(source="initiated_by.username", read_only=True)

    class Meta:
        model = ShuttleOperation
        fields = (
            "id",
            "operation_id",
            "shuttle_id",
            "pallet_id",
            "product_name",
            "operation_type",
            "source_code",
            "destination_code",
            "status",
            "initiated_by_username",
            "started_at",
            "completed_at",
        )


class LoadPalletInputSerializer(serializers.Serializer):
    pallet_id = serializers.CharField(max_length=64)
    product_name = serializers.CharField(max_length=255)
    sku = serializers.CharField(max_length=64)
    category = serializers.CharField(max_length=100)
    quantity = serializers.IntegerField(min_value=1)
    destination_code = serializers.CharField(max_length=4, required=False)
    location_code = serializers.CharField(max_length=4, required=False)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        code = attrs.get("destination_code") or attrs.get("location_code") or ""
        if not code.strip():
            raise serializers.ValidationError({"destination_code": "Destination location code is required."})
        attrs["resolved_destination_code"] = code.strip().upper()
        return attrs


class UnloadPalletInputSerializer(serializers.Serializer):
    location_code = serializers.CharField(max_length=4, required=False, allow_blank=True, default="")
    pallet_id = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("location_code", "").strip() and not attrs.get("pallet_id", "").strip():
            raise serializers.ValidationError("Provide either location_code or pallet_id.")
        return attrs
