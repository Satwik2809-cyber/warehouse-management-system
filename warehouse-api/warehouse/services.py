from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone

from .models import (
    Pallet,
    Shuttle,
    ShuttleOperation,
    StockMovement,
    WarehouseLocation,
)


class WarehouseOperationError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _next_operation_id() -> str:
    last_movement_id = StockMovement.objects.aggregate(max_id=Max("id"))["max_id"] or 0
    last_shuttle_id = ShuttleOperation.objects.aggregate(max_id=Max("id"))["max_id"] or 0
    next_num = max(last_movement_id, last_shuttle_id) + 1
    candidate = f"OP-{next_num:05d}"
    while StockMovement.objects.filter(operation_id=candidate).exists() or ShuttleOperation.objects.filter(
        operation_id=candidate
    ).exists():
        next_num += 1
        candidate = f"OP-{next_num:05d}"
    return candidate


def _get_or_init_shuttle() -> Shuttle:
    shuttle, _ = Shuttle.objects.select_for_update().get_or_create(
        shuttle_id="SH-01",
        defaults={"status": Shuttle.Status.IDLE, "current_operation": ""},
    )
    return shuttle


@transaction.atomic
def load_pallet(
    *,
    user,
    pallet_id: str,
    product_name: str,
    sku: str,
    category: str,
    quantity: int,
    destination_code: str,
    notes: str = "",
):
    if not user.is_active:
        raise WarehouseOperationError("Deactivated accounts cannot perform operations.", status_code=403)

    code = (destination_code or "").strip().upper()
    clean_pallet_id = (pallet_id or "").strip().upper()
    clean_sku = (sku or "").strip().upper()

    if not code:
        raise WarehouseOperationError("Destination location code is required.", status_code=400)
    if not clean_pallet_id:
        raise WarehouseOperationError("Pallet ID is required.", status_code=400)
    if quantity is None or quantity <= 0:
        raise WarehouseOperationError("Pallet quantity must be greater than zero.", status_code=400)

    destination = (
        WarehouseLocation.objects.select_for_update()
        .filter(code=code)
        .first()
    )
    if destination is None:
        raise WarehouseOperationError(f"Location '{code}' does not exist in the 5x5 warehouse grid.", status_code=404)

    if destination.location_type == WarehouseLocation.LocationType.TRANSFER:
        raise WarehouseOperationError(
            "Transfer point A1 is reserved for pallet intake/dispatch and cannot hold stored stock.",
            status_code=400,
        )

    if Pallet.objects.select_for_update().filter(
        current_location=destination,
        status=Pallet.Status.STORED,
    ).exists():
        raise WarehouseOperationError(
            f"Storage location {destination.code} is already occupied by an active pallet.",
            status_code=409,
        )

    if Pallet.objects.filter(
        pallet_id__iexact=clean_pallet_id,
        status=Pallet.Status.STORED,
    ).exists():
        raise WarehouseOperationError(
            f"An active pallet with ID '{clean_pallet_id}' is already stored in the warehouse.",
            status_code=409,
        )

    transfer_point = WarehouseLocation.objects.filter(
        code="A1",
        location_type=WarehouseLocation.LocationType.TRANSFER,
    ).first()
    if transfer_point is None:
        raise WarehouseOperationError("Transfer point A1 is not initialized.", status_code=500)

    now = timezone.now()
    shuttle = _get_or_init_shuttle()
    operation_id = _next_operation_id()

    try:
        pallet = Pallet.objects.create(
            pallet_id=clean_pallet_id,
            product_name=product_name.strip(),
            sku=clean_sku,
            category=category.strip(),
            quantity=quantity,
            status=Pallet.Status.STORED,
            current_location=destination,
            loaded_at=now,
        )
    except IntegrityError as exc:
        raise WarehouseOperationError(
            "Unable to store pallet due to an active pallet or location conflict.",
            status_code=409,
        ) from exc

    movement = StockMovement.objects.create(
        operation_id=operation_id,
        pallet=pallet,
        operation_type=StockMovement.OperationType.LOAD,
        source_location=transfer_point,
        destination_location=destination,
        performed_by=user,
        timestamp=now,
        status=StockMovement.MovementStatus.COMPLETED,
        notes=notes.strip() if notes else f"Loaded {clean_pallet_id} from A1 to {destination.code}",
    )

    shuttle_op = ShuttleOperation.objects.create(
        operation_id=operation_id,
        shuttle=shuttle,
        pallet=pallet,
        operation_type=ShuttleOperation.OperationType.LOAD,
        source=transfer_point,
        destination=destination,
        status=ShuttleOperation.OperationStatus.COMPLETED,
        initiated_by=user,
        started_at=now,
        completed_at=now,
    )

    shuttle.status = Shuttle.Status.IDLE
    shuttle.current_operation = ""
    shuttle.last_operation_at = now
    shuttle.save(update_fields=["status", "current_operation", "last_operation_at"])

    return {
        "pallet": pallet,
        "movement": movement,
        "shuttle": shuttle,
        "shuttle_operation": shuttle_op,
        "location": destination,
    }


@transaction.atomic
def unload_pallet(
    *,
    user,
    location_code: str = "",
    pallet_id: str = "",
    notes: str = "",
):
    if not user.is_active:
        raise WarehouseOperationError("Deactivated accounts cannot perform operations.", status_code=403)

    code = (location_code or "").strip().upper()
    clean_pallet_id = (pallet_id or "").strip().upper()

    if not code and not clean_pallet_id:
        raise WarehouseOperationError(
            "Provide either a location_code or pallet_id to unload.",
            status_code=400,
        )

    if code:
        source = WarehouseLocation.objects.select_for_update().filter(code=code).first()
        if source is None:
            raise WarehouseOperationError(f"Location '{code}' does not exist.", status_code=404)
        if source.location_type == WarehouseLocation.LocationType.TRANSFER:
            raise WarehouseOperationError(
                "Transfer point A1 is transient and does not hold stored pallets to unload.",
                status_code=400,
            )
        pallet = (
            Pallet.objects.select_for_update()
            .filter(current_location=source, status=Pallet.Status.STORED)
            .first()
        )
        if pallet is None:
            raise WarehouseOperationError(f"Location {source.code} is currently empty.", status_code=400)
    else:
        pallet = (
            Pallet.objects.select_for_update()
            .select_related("current_location")
            .filter(pallet_id__iexact=clean_pallet_id, status=Pallet.Status.STORED)
            .first()
        )
        if pallet is None or pallet.current_location is None:
            raise WarehouseOperationError(
                f"No active stored pallet found with ID '{clean_pallet_id}'.",
                status_code=404,
            )
        source = WarehouseLocation.objects.select_for_update().get(pk=pallet.current_location.pk)

    transfer_point = WarehouseLocation.objects.filter(
        code="A1",
        location_type=WarehouseLocation.LocationType.TRANSFER,
    ).first()
    if transfer_point is None:
        raise WarehouseOperationError("Transfer point A1 is not initialized.", status_code=500)

    now = timezone.now()
    shuttle = _get_or_init_shuttle()
    operation_id = _next_operation_id()

    pallet.status = Pallet.Status.UNLOADED
    pallet.current_location = None
    pallet.unloaded_at = now
    pallet.save(update_fields=["status", "current_location", "unloaded_at", "updated_at"])

    movement = StockMovement.objects.create(
        operation_id=operation_id,
        pallet=pallet,
        operation_type=StockMovement.OperationType.UNLOAD,
        source_location=source,
        destination_location=transfer_point,
        performed_by=user,
        timestamp=now,
        status=StockMovement.MovementStatus.COMPLETED,
        notes=notes.strip() if notes else f"Unloaded {pallet.pallet_id} from {source.code} via A1",
    )

    shuttle_op = ShuttleOperation.objects.create(
        operation_id=operation_id,
        shuttle=shuttle,
        pallet=pallet,
        operation_type=ShuttleOperation.OperationType.UNLOAD,
        source=source,
        destination=transfer_point,
        status=ShuttleOperation.OperationStatus.COMPLETED,
        initiated_by=user,
        started_at=now,
        completed_at=now,
    )

    shuttle.status = Shuttle.Status.IDLE
    shuttle.current_operation = ""
    shuttle.last_operation_at = now
    shuttle.save(update_fields=["status", "current_operation", "last_operation_at"])

    return {
        "pallet": pallet,
        "movement": movement,
        "shuttle": shuttle,
        "shuttle_operation": shuttle_op,
        "location": source,
    }
