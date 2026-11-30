from datetime import datetime, time, timedelta

from django.db.models import Count, Q
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsActiveUser, IsAdminOrTechnician

from .models import (
    Pallet,
    Shuttle,
    ShuttleOperation,
    StockMovement,
    WarehouseLocation,
)
from .serializers import (
    LoadPalletInputSerializer,
    PalletSummarySerializer,
    ShuttleOperationSerializer,
    ShuttleSerializer,
    StockMovementSerializer,
    UnloadPalletInputSerializer,
    WarehouseLocationSerializer,
)
from .services import WarehouseOperationError, load_pallet, unload_pallet

ALLOWED_PALLET_ORDERING = {
    "pallet_id",
    "-pallet_id",
    "product_name",
    "-product_name",
    "sku",
    "-sku",
    "category",
    "-category",
    "quantity",
    "-quantity",
    "updated_at",
    "-updated_at",
    "loaded_at",
    "-loaded_at",
}


class WarehouseMapView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request):
        locations = WarehouseLocation.objects.select_related("current_pallet").order_by("row", "column")
        storage_total = locations.filter(location_type=WarehouseLocation.LocationType.STORAGE).count()
        occupied = Pallet.objects.filter(
            status=Pallet.Status.STORED,
            current_location__location_type=WarehouseLocation.LocationType.STORAGE,
        ).count()
        available = max(storage_total - occupied, 0)
        occupancy_pct = round((occupied / storage_total) * 100, 1) if storage_total else 0.0

        shuttle, _ = Shuttle.objects.get_or_create(
            shuttle_id="SH-01",
            defaults={"status": Shuttle.Status.IDLE, "current_operation": ""},
        )
        last_op = ShuttleOperation.objects.select_related("pallet", "source", "destination", "initiated_by").first()

        return Response(
            {
                "summary": {
                    "total_grid_locations": locations.count(),
                    "total_storage_locations": storage_total,
                    "occupied_locations": occupied,
                    "available_locations": available,
                    "occupancy_percentage": occupancy_pct,
                },
                "shuttle": ShuttleSerializer(shuttle).data,
                "last_shuttle_operation": ShuttleOperationSerializer(last_op).data if last_op else None,
                "locations": WarehouseLocationSerializer(locations, many=True).data,
            }
        )


class WarehouseDashboardView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request):
        now = timezone.now()
        today_start = timezone.make_aware(datetime.combine(now.date(), time.min), timezone.get_current_timezone())

        storage_total = WarehouseLocation.objects.filter(
            location_type=WarehouseLocation.LocationType.STORAGE
        ).count()
        occupied = Pallet.objects.filter(
            status=Pallet.Status.STORED,
            current_location__location_type=WarehouseLocation.LocationType.STORAGE,
        ).count()
        available = max(storage_total - occupied, 0)
        occupancy_pct = round((occupied / storage_total) * 100, 1) if storage_total else 0.0

        today_loads = StockMovement.objects.filter(
            operation_type=StockMovement.OperationType.LOAD,
            timestamp__gte=today_start,
            status=StockMovement.MovementStatus.COMPLETED,
        ).count()
        today_unloads = StockMovement.objects.filter(
            operation_type=StockMovement.OperationType.UNLOAD,
            timestamp__gte=today_start,
            status=StockMovement.MovementStatus.COMPLETED,
        ).count()

        shuttle, _ = Shuttle.objects.get_or_create(
            shuttle_id="SH-01",
            defaults={"status": Shuttle.Status.IDLE, "current_operation": ""},
        )

        # Row-by-row utilization (Rows 1-5)
        row_utilization = []
        storage_locs = WarehouseLocation.objects.select_related("current_pallet").filter(
            location_type=WarehouseLocation.LocationType.STORAGE
        )
        by_row: dict[int, dict[str, int]] = {r: {"total": 0, "occupied": 0} for r in range(1, 6)}
        for loc in storage_locs:
            by_row[loc.row]["total"] += 1
            pallet = getattr(loc, "current_pallet", None)
            if pallet and pallet.status == Pallet.Status.STORED:
                by_row[loc.row]["occupied"] += 1

        for row_num in range(1, 6):
            total_r = by_row[row_num]["total"]
            occ_r = by_row[row_num]["occupied"]
            row_utilization.append(
                {
                    "row": f"Row {row_num}",
                    "occupied": occ_r,
                    "available": total_r - occ_r,
                    "capacity": total_r,
                    "utilization_pct": round((occ_r / total_r) * 100, 1) if total_r else 0.0,
                }
            )

        category_breakdown = list(
            Pallet.objects.filter(status=Pallet.Status.STORED)
            .values("category")
            .annotate(count=Count("id"))
            .order_by("-count", "category")
        )

        recent_movements = StockMovement.objects.select_related(
            "pallet", "source_location", "destination_location", "performed_by"
        )[:8]

        return Response(
            {
                "kpis": {
                    "total_storage_locations": storage_total,
                    "occupied_locations": occupied,
                    "available_locations": available,
                    "occupancy_percentage": occupancy_pct,
                    "total_active_pallets": occupied,
                    "today_loading_operations": today_loads,
                    "today_unloading_operations": today_unloads,
                    "shuttle_status": shuttle.status,
                },
                "shuttle": ShuttleSerializer(shuttle).data,
                "row_utilization": row_utilization,
                "category_breakdown": category_breakdown,
                "recent_activity": StockMovementSerializer(recent_movements, many=True).data,
            }
        )


class LocationListView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request):
        queryset = WarehouseLocation.objects.select_related("current_pallet").order_by("row", "column")
        location_type = request.query_params.get("location_type", "").strip().upper()
        occupied = request.query_params.get("occupied", "").strip().lower()

        if location_type in {
            WarehouseLocation.LocationType.TRANSFER,
            WarehouseLocation.LocationType.STORAGE,
        }:
            queryset = queryset.filter(location_type=location_type)
        if occupied == "true":
            queryset = queryset.filter(current_pallet__status=Pallet.Status.STORED)
        elif occupied == "false":
            queryset = queryset.filter(
                location_type=WarehouseLocation.LocationType.STORAGE,
                current_pallet__isnull=True,
            )

        return Response(WarehouseLocationSerializer(queryset, many=True).data)


class LocationDetailView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request, code: str):
        location = (
            WarehouseLocation.objects.select_related("current_pallet")
            .filter(code__iexact=code.strip())
            .first()
        )
        if location is None:
            return Response({"detail": f"Location '{code}' not found."}, status=status.HTTP_404_NOT_FOUND)

        recent_movements = StockMovement.objects.select_related(
            "pallet", "source_location", "destination_location", "performed_by"
        ).filter(Q(source_location=location) | Q(destination_location=location))[:10]

        return Response(
            {
                "location": WarehouseLocationSerializer(location).data,
                "recent_movements": StockMovementSerializer(recent_movements, many=True).data,
            }
        )


class PalletListView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request):
        queryset = Pallet.objects.select_related("current_location").all()

        pallet_status = request.query_params.get("status", "").strip().upper()
        search = request.query_params.get("search", "").strip()
        sku = request.query_params.get("sku", "").strip()
        category = request.query_params.get("category", "").strip()
        location = request.query_params.get("location", "").strip().upper()
        ordering = request.query_params.get("ordering", "-updated_at").strip()

        if pallet_status in {Pallet.Status.STORED, Pallet.Status.UNLOADED}:
            queryset = queryset.filter(status=pallet_status)
        if search:
            queryset = queryset.filter(
                Q(pallet_id__icontains=search)
                | Q(product_name__icontains=search)
                | Q(sku__icontains=search)
                | Q(category__icontains=search)
            )
        if sku:
            queryset = queryset.filter(sku__icontains=sku)
        if category:
            queryset = queryset.filter(category__iexact=category)
        if location:
            queryset = queryset.filter(current_location__code=location)

        if ordering in ALLOWED_PALLET_ORDERING:
            queryset = queryset.order_by(ordering, "-id")
        else:
            queryset = queryset.order_by("-updated_at", "-id")

        paginator = PageNumberPagination()
        paginator.page_size = min(int(request.query_params.get("page_size", 20) or 20), 100)
        page = paginator.paginate_queryset(queryset, request)
        serializer = PalletSummarySerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class PalletDetailView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request, pk: str):
        pallet = None
        if pk.isdigit():
            pallet = Pallet.objects.select_related("current_location").filter(pk=int(pk)).first()
        if pallet is None:
            pallet = Pallet.objects.select_related("current_location").filter(pallet_id__iexact=pk).first()
        if pallet is None:
            return Response({"detail": f"Pallet '{pk}' not found."}, status=status.HTTP_404_NOT_FOUND)

        movements = StockMovement.objects.select_related(
            "pallet", "source_location", "destination_location", "performed_by"
        ).filter(pallet=pallet)

        return Response(
            {
                "pallet": PalletSummarySerializer(pallet).data,
                "movements": StockMovementSerializer(movements, many=True).data,
            }
        )


class LoadPalletView(APIView):
    permission_classes = [IsAdminOrTechnician]

    def post(self, request):
        serializer = LoadPalletInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            result = load_pallet(
                user=request.user,
                pallet_id=data["pallet_id"],
                product_name=data["product_name"],
                sku=data["sku"],
                category=data["category"],
                quantity=data["quantity"],
                destination_code=data["resolved_destination_code"],
                notes=data.get("notes", ""),
            )
        except WarehouseOperationError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)

        return Response(
            {
                "detail": f"Pallet {result['pallet'].pallet_id} loaded into {result['location'].code}.",
                "pallet": PalletSummarySerializer(result["pallet"]).data,
                "movement": StockMovementSerializer(result["movement"]).data,
                "shuttle": ShuttleSerializer(result["shuttle"]).data,
                "location": WarehouseLocationSerializer(result["location"]).data,
            },
            status=status.HTTP_201_CREATED,
        )


class UnloadPalletView(APIView):
    permission_classes = [IsAdminOrTechnician]

    def post(self, request):
        serializer = UnloadPalletInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            result = unload_pallet(
                user=request.user,
                location_code=data.get("location_code", ""),
                pallet_id=data.get("pallet_id", ""),
                notes=data.get("notes", ""),
            )
        except WarehouseOperationError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)

        return Response(
            {
                "detail": f"Pallet {result['pallet'].pallet_id} unloaded from {result['location'].code} via A1.",
                "pallet": PalletSummarySerializer(result["pallet"]).data,
                "movement": StockMovementSerializer(result["movement"]).data,
                "shuttle": ShuttleSerializer(result["shuttle"]).data,
                "location": WarehouseLocationSerializer(result["location"]).data,
            },
            status=status.HTTP_200_OK,
        )


class MovementListView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request):
        queryset = StockMovement.objects.select_related(
            "pallet", "source_location", "destination_location", "performed_by"
        ).all()

        op_type = request.query_params.get("operation_type", "").strip().upper()
        user_filter = request.query_params.get("user", "").strip()
        pallet_filter = request.query_params.get("pallet", "").strip()
        search = request.query_params.get("search", "").strip()
        date_from = request.query_params.get("date_from", "").strip()
        date_to = request.query_params.get("date_to", "").strip()

        if op_type in {StockMovement.OperationType.LOAD, StockMovement.OperationType.UNLOAD}:
            queryset = queryset.filter(operation_type=op_type)
        if user_filter:
            if user_filter.isdigit():
                queryset = queryset.filter(performed_by_id=int(user_filter))
            else:
                queryset = queryset.filter(performed_by__username__icontains=user_filter)
        if pallet_filter:
            queryset = queryset.filter(pallet__pallet_id__icontains=pallet_filter)
        if search:
            queryset = queryset.filter(
                Q(operation_id__icontains=search)
                | Q(pallet__pallet_id__icontains=search)
                | Q(pallet__product_name__icontains=search)
                | Q(performed_by__username__icontains=search)
                | Q(source_location__code__icontains=search)
                | Q(destination_location__code__icontains=search)
            )
        if date_from:
            parsed = parse_date(date_from)
            if parsed:
                start_dt = timezone.make_aware(datetime.combine(parsed, time.min), timezone.get_current_timezone())
                queryset = queryset.filter(timestamp__gte=start_dt)
        if date_to:
            parsed = parse_date(date_to)
            if parsed:
                end_dt = timezone.make_aware(
                    datetime.combine(parsed + timedelta(days=1), time.min),
                    timezone.get_current_timezone(),
                )
                queryset = queryset.filter(timestamp__lt=end_dt)

        paginator = PageNumberPagination()
        paginator.page_size = min(int(request.query_params.get("page_size", 20) or 20), 100)
        page = paginator.paginate_queryset(queryset, request)
        serializer = StockMovementSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class ShuttleStatusView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request):
        shuttle, _ = Shuttle.objects.get_or_create(
            shuttle_id="SH-01",
            defaults={"status": Shuttle.Status.IDLE, "current_operation": ""},
        )
        last_op = ShuttleOperation.objects.select_related(
            "shuttle", "pallet", "source", "destination", "initiated_by"
        ).first()
        return Response(
            {
                "shuttle": ShuttleSerializer(shuttle).data,
                "last_operation": ShuttleOperationSerializer(last_op).data if last_op else None,
            }
        )


class ShuttleHistoryView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request):
        queryset = ShuttleOperation.objects.select_related(
            "shuttle", "pallet", "source", "destination", "initiated_by"
        ).all()

        op_type = request.query_params.get("operation_type", "").strip().upper()
        pallet_filter = request.query_params.get("pallet", "").strip()
        if op_type in {ShuttleOperation.OperationType.LOAD, ShuttleOperation.OperationType.UNLOAD}:
            queryset = queryset.filter(operation_type=op_type)
        if pallet_filter:
            queryset = queryset.filter(pallet__pallet_id__icontains=pallet_filter)

        paginator = PageNumberPagination()
        paginator.page_size = min(int(request.query_params.get("page_size", 20) or 20), 100)
        page = paginator.paginate_queryset(queryset, request)
        return paginator.get_paginated_response(ShuttleOperationSerializer(page, many=True).data)
