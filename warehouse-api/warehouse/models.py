from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone


class WarehouseLocation(models.Model):
    class LocationType(models.TextChoices):
        TRANSFER = "TRANSFER", "Transfer Point"
        STORAGE = "STORAGE", "Storage Location"

    code = models.CharField(max_length=4, unique=True, db_index=True)
    row = models.PositiveSmallIntegerField()
    column = models.CharField(max_length=1)
    location_type = models.CharField(
        max_length=16,
        choices=LocationType.choices,
        default=LocationType.STORAGE,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["row", "column"]
        constraints = [
            models.UniqueConstraint(fields=["row", "column"], name="unique_location_row_col"),
        ]

    def __str__(self) -> str:
        return f"{self.code} ({self.location_type})"


class Pallet(models.Model):
    class Status(models.TextChoices):
        STORED = "STORED", "Stored"
        UNLOADED = "UNLOADED", "Unloaded"

    pallet_id = models.CharField(max_length=64, db_index=True)
    product_name = models.CharField(max_length=255)
    sku = models.CharField(max_length=64, db_index=True)
    category = models.CharField(max_length=100, db_index=True)
    quantity = models.PositiveIntegerField()
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.STORED,
        db_index=True,
    )
    current_location = models.OneToOneField(
        WarehouseLocation,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="current_pallet",
    )
    loaded_at = models.DateTimeField(default=timezone.now)
    unloaded_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["pallet_id"],
                condition=Q(status="STORED"),
                name="unique_active_pallet_id",
            ),
            models.CheckConstraint(
                condition=Q(quantity__gt=0),
                name="pallet_quantity_gt_zero",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.pallet_id} - {self.product_name} ({self.status})"


class StockMovement(models.Model):
    class OperationType(models.TextChoices):
        LOAD = "LOAD", "Load"
        UNLOAD = "UNLOAD", "Unload"

    class MovementStatus(models.TextChoices):
        COMPLETED = "COMPLETED", "Completed"
        FAILED = "FAILED", "Failed"

    operation_id = models.CharField(max_length=32, unique=True, db_index=True)
    pallet = models.ForeignKey(
        Pallet,
        on_delete=models.PROTECT,
        related_name="movements",
    )
    operation_type = models.CharField(
        max_length=16,
        choices=OperationType.choices,
        db_index=True,
    )
    source_location = models.ForeignKey(
        WarehouseLocation,
        on_delete=models.PROTECT,
        related_name="outgoing_movements",
    )
    destination_location = models.ForeignKey(
        WarehouseLocation,
        on_delete=models.PROTECT,
        related_name="incoming_movements",
    )
    performed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="stock_movements",
    )
    timestamp = models.DateTimeField(default=timezone.now, db_index=True)
    status = models.CharField(
        max_length=16,
        choices=MovementStatus.choices,
        default=MovementStatus.COMPLETED,
    )
    notes = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["-timestamp", "-id"]

    def __str__(self) -> str:
        return f"{self.operation_id} {self.operation_type} {self.pallet.pallet_id}"


class Shuttle(models.Model):
    class Status(models.TextChoices):
        IDLE = "IDLE", "Idle"
        BUSY = "BUSY", "Busy"
        ERROR = "ERROR", "Error"

    shuttle_id = models.CharField(max_length=32, unique=True, default="SH-01")
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.IDLE,
    )
    current_operation = models.CharField(max_length=128, blank=True, default="")
    last_operation_at = models.DateTimeField(null=True, blank=True)

    def __str__(self) -> str:
        return f"{self.shuttle_id} ({self.status})"


class ShuttleOperation(models.Model):
    class OperationType(models.TextChoices):
        LOAD = "LOAD", "Load"
        UNLOAD = "UNLOAD", "Unload"

    class OperationStatus(models.TextChoices):
        COMPLETED = "COMPLETED", "Completed"
        FAILED = "FAILED", "Failed"

    operation_id = models.CharField(max_length=32, unique=True, db_index=True)
    shuttle = models.ForeignKey(
        Shuttle,
        on_delete=models.PROTECT,
        related_name="operations",
    )
    pallet = models.ForeignKey(
        Pallet,
        on_delete=models.PROTECT,
        related_name="shuttle_operations",
    )
    operation_type = models.CharField(
        max_length=16,
        choices=OperationType.choices,
    )
    source = models.ForeignKey(
        WarehouseLocation,
        on_delete=models.PROTECT,
        related_name="shuttle_sources",
    )
    destination = models.ForeignKey(
        WarehouseLocation,
        on_delete=models.PROTECT,
        related_name="shuttle_destinations",
    )
    status = models.CharField(
        max_length=16,
        choices=OperationStatus.choices,
        default=OperationStatus.COMPLETED,
    )
    initiated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="shuttle_operations",
    )
    started_at = models.DateTimeField(default=timezone.now)
    completed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-completed_at", "-id"]

    def __str__(self) -> str:
        return f"{self.operation_id} ({self.operation_type})"
