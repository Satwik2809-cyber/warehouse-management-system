from datetime import datetime, time, timedelta

from django.db.models import Count
from django.db.models.functions import TruncDate
from django.utils import timezone

from warehouse.models import Pallet, StockMovement, WarehouseLocation


def _get_capacity() -> int:
    return WarehouseLocation.objects.filter(
        location_type=WarehouseLocation.LocationType.STORAGE
    ).count() or 24


def get_analytics_overview(days: int = 30) -> dict:
    capacity = _get_capacity()
    current_occupied = Pallet.objects.filter(
        status=Pallet.Status.STORED,
        current_location__location_type=WarehouseLocation.LocationType.STORAGE,
    ).count()
    available = max(capacity - current_occupied, 0)
    occupancy_pct = round((current_occupied / capacity) * 100, 1) if capacity else 0.0

    now = timezone.now()
    start_dt = timezone.make_aware(
        datetime.combine(now.date() - timedelta(days=days - 1), time.min),
        timezone.get_current_timezone(),
    )

    period_movements = StockMovement.objects.filter(
        timestamp__gte=start_dt,
        status=StockMovement.MovementStatus.COMPLETED,
    )
    loading_count = period_movements.filter(operation_type=StockMovement.OperationType.LOAD).count()
    unloading_count = period_movements.filter(operation_type=StockMovement.OperationType.UNLOAD).count()

    total_all_time_loads = StockMovement.objects.filter(
        operation_type=StockMovement.OperationType.LOAD,
        status=StockMovement.MovementStatus.COMPLETED,
    ).count()
    total_all_time_unloads = StockMovement.objects.filter(
        operation_type=StockMovement.OperationType.UNLOAD,
        status=StockMovement.MovementStatus.COMPLETED,
    ).count()

    category_distribution = list(
        Pallet.objects.filter(status=Pallet.Status.STORED)
        .values("category")
        .annotate(count=Count("id"))
        .order_by("-count", "category")
    )

    return {
        "days": days,
        "total_capacity": capacity,
        "current_occupancy": current_occupied,
        "available_capacity": available,
        "occupancy_percentage": occupancy_pct,
        "loading_activity": loading_count,
        "unloading_activity": unloading_count,
        "total_operations": loading_count + unloading_count,
        "all_time_loads": total_all_time_loads,
        "all_time_unloads": total_all_time_unloads,
        "category_distribution": category_distribution,
    }


def get_reconstructed_occupancy_history(days: int = 30) -> dict:
    capacity = _get_capacity()
    today = timezone.now().date()
    start_date = today - timedelta(days=days - 1)
    start_dt = timezone.make_aware(datetime.combine(start_date, time.min), timezone.get_current_timezone())

    prior_loads = StockMovement.objects.filter(
        status=StockMovement.MovementStatus.COMPLETED,
        operation_type=StockMovement.OperationType.LOAD,
        timestamp__lt=start_dt,
    ).count()
    prior_unloads = StockMovement.objects.filter(
        status=StockMovement.MovementStatus.COMPLETED,
        operation_type=StockMovement.OperationType.UNLOAD,
        timestamp__lt=start_dt,
    ).count()
    running_occupied = max(0, min(capacity, prior_loads - prior_unloads))

    daily_counts = (
        StockMovement.objects.filter(
            status=StockMovement.MovementStatus.COMPLETED,
            timestamp__gte=start_dt,
        )
        .annotate(day=TruncDate("timestamp"))
        .values("day", "operation_type")
        .annotate(total=Count("id"))
    )

    by_day: dict = {}
    for row in daily_counts:
        day_key = row["day"]
        if day_key not in by_day:
            by_day[day_key] = {"LOAD": 0, "UNLOAD": 0}
        by_day[day_key][row["operation_type"]] += row["total"]

    series = []
    for offset in range(days):
        current_day = start_date + timedelta(days=offset)
        day_ops = by_day.get(current_day, {"LOAD": 0, "UNLOAD": 0})
        loads = day_ops["LOAD"]
        unloads = day_ops["UNLOAD"]
        running_occupied = max(0, min(capacity, running_occupied + loads - unloads))
        series.append(
            {
                "date": current_day.isoformat(),
                "occupied": running_occupied,
                "available": max(capacity - running_occupied, 0),
                "occupancy_percentage": round((running_occupied / capacity) * 100, 1) if capacity else 0.0,
                "loads": loads,
                "unloads": unloads,
            }
        )

    return {
        "days": days,
        "total_capacity": capacity,
        "reconstructed": True,
        "methodology_note": (
            "Reconstructed occupancy history calculated from persisted LOAD and UNLOAD stock movement records. "
            "Days without operations carry forward the prior day's closing occupancy; this is not independently "
            "collected physical sensor telemetry."
        ),
        "series": series,
    }


def get_activity_breakdown(days: int = 30) -> dict:
    today = timezone.now().date()
    start_date = today - timedelta(days=days - 1)
    start_dt = timezone.make_aware(datetime.combine(start_date, time.min), timezone.get_current_timezone())

    daily_counts = (
        StockMovement.objects.filter(
            status=StockMovement.MovementStatus.COMPLETED,
            timestamp__gte=start_dt,
        )
        .annotate(day=TruncDate("timestamp"))
        .values("day", "operation_type")
        .annotate(total=Count("id"))
    )

    by_day: dict = {}
    for row in daily_counts:
        day_key = row["day"]
        if day_key not in by_day:
            by_day[day_key] = {"LOAD": 0, "UNLOAD": 0}
        by_day[day_key][row["operation_type"]] += row["total"]

    daily_activity = []
    for offset in range(days):
        current_day = start_date + timedelta(days=offset)
        counts = by_day.get(current_day, {"LOAD": 0, "UNLOAD": 0})
        daily_activity.append(
            {
                "date": current_day.isoformat(),
                "loads": counts["LOAD"],
                "unloads": counts["UNLOAD"],
                "total": counts["LOAD"] + counts["UNLOAD"],
            }
        )

    top_operators = list(
        StockMovement.objects.filter(
            status=StockMovement.MovementStatus.COMPLETED,
            timestamp__gte=start_dt,
        )
        .values("performed_by__username", "performed_by__role")
        .annotate(operations=Count("id"))
        .order_by("-operations")[:5]
    )

    return {
        "days": days,
        "daily_activity": daily_activity,
        "top_operators": [
            {
                "username": item["performed_by__username"],
                "role": item["performed_by__role"],
                "operations": item["operations"],
            }
            for item in top_operators
        ],
    }
