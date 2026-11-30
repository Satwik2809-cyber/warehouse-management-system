from __future__ import annotations

import os
from datetime import timedelta
from typing import TYPE_CHECKING

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from warehouse.models import (
    Pallet,
    Shuttle,
    ShuttleOperation,
    StockMovement,
    WarehouseLocation,
)

if TYPE_CHECKING:
    from accounts.models import User as UserType

User = get_user_model()

COLUMNS = ["A", "B", "C", "D", "E"]
ROWS = [1, 2, 3, 4, 5]


class Command(BaseCommand):
    help = "Idempotently seeds warehouse locations, demo accounts, shuttle, pallets, and history."

    @transaction.atomic
    def handle(self, *args, **options):
        locations_by_code = self._seed_locations()
        users = self._seed_users()
        shuttle = self._seed_shuttle()
        self._seed_pallets_and_history(locations_by_code, users, shuttle)
        self.stdout.write(self.style.SUCCESS("Warehouse seed completed successfully."))

    def _seed_locations(self) -> dict[str, WarehouseLocation]:
        locations: dict[str, WarehouseLocation] = {}
        for row in ROWS:
            for col in COLUMNS:
                code = f"{col}{row}"
                loc_type = (
                    WarehouseLocation.LocationType.TRANSFER
                    if code == "A1"
                    else WarehouseLocation.LocationType.STORAGE
                )
                location, _ = WarehouseLocation.objects.get_or_create(
                    code=code,
                    defaults={
                        "row": row,
                        "column": col,
                        "location_type": loc_type,
                    },
                )
                locations[code] = location
        return locations

    def _seed_users(self) -> dict[str, UserType]:
        admin_username = os.getenv("ADMIN_USERNAME", "admin")
        admin_email = os.getenv("ADMIN_EMAIL", "admin@warehouse.local")
        admin_password = os.getenv("ADMIN_PASSWORD", "AdminPass!2026")
        tech_password = os.getenv("DEMO_TECH_PASSWORD", "TechPass!2026")
        auditor_password = os.getenv("DEMO_AUDITOR_PASSWORD", "AuditorPass!2026")

        users_spec = [
            {
                "username": admin_username,
                "email": admin_email,
                "password": admin_password,
                "role": User.Role.ADMIN,
                "first_name": "Satwik",
                "last_name": "Tiwari",
                "is_staff": True,
                "is_superuser": True,
            },
            {
                "username": "tech_alex",
                "email": "alex.tech@warehouse.local",
                "password": tech_password,
                "role": User.Role.TECHNICIAN,
                "first_name": "Alex",
                "last_name": "Mercer",
                "is_staff": False,
                "is_superuser": False,
            },
            {
                "username": "tech_maya",
                "email": "maya.tech@warehouse.local",
                "password": tech_password,
                "role": User.Role.TECHNICIAN,
                "first_name": "Maya",
                "last_name": "Lin",
                "is_staff": False,
                "is_superuser": False,
            },
            {
                "username": "auditor_sam",
                "email": "sam.auditor@warehouse.local",
                "password": auditor_password,
                "role": User.Role.AUDITOR,
                "first_name": "Sam",
                "last_name": "Patel",
                "is_staff": False,
                "is_superuser": False,
            },
        ]

        created_users: dict[str, UserType] = {}
        for spec in users_spec:
            user, created = User.objects.get_or_create(
                username=spec["username"],
                defaults={
                    "email": spec["email"],
                    "role": spec["role"],
                    "first_name": spec["first_name"],
                    "last_name": spec["last_name"],
                    "is_staff": spec["is_staff"],
                    "is_superuser": spec["is_superuser"],
                    "is_active": True,
                },
            )
            if created:
                user.set_password(spec["password"])
                user.save()
            created_users[spec["username"]] = user
        return created_users

    def _seed_shuttle(self) -> Shuttle:
        shuttle, _ = Shuttle.objects.get_or_create(
            shuttle_id="SH-01",
            defaults={
                "status": Shuttle.Status.IDLE,
                "current_operation": "",
            },
        )
        return shuttle

    def _seed_pallets_and_history(
        self,
        locations: dict[str, WarehouseLocation],
        users: dict[str, UserType],
        shuttle: Shuttle,
    ) -> None:
        if Pallet.objects.exists() or StockMovement.objects.exists():
            return

        now = timezone.now()
        a1 = locations["A1"]
        tech1 = users["tech_alex"]
        tech2 = users["tech_maya"]
        admin_user = list(users.values())[0]

        # Deterministic synthetic dataset:
        # 11 currently stored pallets + 4 unloaded historical pallets = 15 pallets
        # 11 LOAD + 4 LOAD + 4 UNLOAD = 19 movements across the last 25 days.
        stored_specs = [
            ("PLT-1001", "Industrial Servo Drive X4", "SKU-SRV-400", "Automation", 24, "B1", 24, tech1),
            ("PLT-1002", "Optical Barcode Scanner Array", "SKU-OPT-210", "Electronics", 60, "C1", 20, tech1),
            ("PLT-1003", "Hydraulic Valve Manifold", "SKU-HYD-880", "Hydraulics", 18, "E1", 17, tech2),
            ("PLT-1004", "Lithium Battery Pack 48V", "SKU-BAT-048", "Power", 16, "A2", 14, tech1),
            ("PLT-1005", "Brushless Conveyor Motor", "SKU-MTR-310", "Automation", 12, "C2", 11, tech2),
            ("PLT-1006", "Stainless Linear Rail 2m", "SKU-MEC-120", "Mechanical", 40, "D2", 8, tech1),
            ("PLT-1007", "PLC Controller Rack v3", "SKU-PLC-905", "Electronics", 30, "B3", 5, admin_user),
            ("PLT-1008", "Pneumatic Actuator Kit", "SKU-PNU-550", "Hydraulics", 45, "D3", 3, tech2),
            ("PLT-1009", "Thermal Label Media Roll", "SKU-PKG-701", "Packaging", 120, "A4", 2, tech1),
            ("PLT-1010", "Heavy Duty Caster Assembly", "SKU-MEC-415", "Mechanical", 80, "C4", 1, tech2),
            ("PLT-1011", "Edge Telemetry Gateway", "SKU-NET-620", "Electronics", 25, "E5", 0, tech1),
        ]

        unloaded_specs = [
            ("PLT-0901", "Aluminum Extrusion Beam", "SKU-MEC-085", "Mechanical", 50, "B2", 25, 18, tech1, tech2),
            ("PLT-0902", "Safety Light Curtain Pair", "SKU-SAF-112", "Automation", 20, "D1", 22, 13, tech2, tech1),
            ("PLT-0903", "Copper Busbar Assembly", "SKU-PWR-330", "Power", 35, "E3", 15, 7, tech1, tech1),
            ("PLT-0904", "Reinforced Carton Strapping", "SKU-PKG-204", "Packaging", 200, "B4", 9, 4, tech2, admin_user),
        ]

        op_counter = 1
        latest_ts = None

        for pid, name, sku, cat, qty, loc_code, days_ago, actor in stored_specs:
            ts = now - timedelta(days=days_ago, hours=3)
            if days_ago == 0:
                ts = now - timedelta(hours=2)
            loc = locations[loc_code]
            pallet = Pallet.objects.create(
                pallet_id=pid,
                product_name=name,
                sku=sku,
                category=cat,
                quantity=qty,
                status=Pallet.Status.STORED,
                current_location=loc,
                loaded_at=ts,
            )
            op_id = f"OP-{op_counter:05d}"
            op_counter += 1
            StockMovement.objects.create(
                operation_id=op_id,
                pallet=pallet,
                operation_type=StockMovement.OperationType.LOAD,
                source_location=a1,
                destination_location=loc,
                performed_by=actor,
                timestamp=ts,
                status=StockMovement.MovementStatus.COMPLETED,
                notes=f"Initial inbound intake to {loc_code}",
            )
            ShuttleOperation.objects.create(
                operation_id=op_id,
                shuttle=shuttle,
                pallet=pallet,
                operation_type=ShuttleOperation.OperationType.LOAD,
                source=a1,
                destination=loc,
                status=ShuttleOperation.OperationStatus.COMPLETED,
                initiated_by=actor,
                started_at=ts - timedelta(seconds=12),
                completed_at=ts,
            )
            if latest_ts is None or ts > latest_ts:
                latest_ts = ts

        for pid, name, sku, cat, qty, loc_code, load_days, unload_days, load_actor, unload_actor in unloaded_specs:
            load_ts = now - timedelta(days=load_days, hours=4)
            unload_ts = now - timedelta(days=unload_days, hours=2)
            loc = locations[loc_code]
            pallet = Pallet.objects.create(
                pallet_id=pid,
                product_name=name,
                sku=sku,
                category=cat,
                quantity=qty,
                status=Pallet.Status.UNLOADED,
                current_location=None,
                loaded_at=load_ts,
                unloaded_at=unload_ts,
            )
            load_op_id = f"OP-{op_counter:05d}"
            op_counter += 1
            StockMovement.objects.create(
                operation_id=load_op_id,
                pallet=pallet,
                operation_type=StockMovement.OperationType.LOAD,
                source_location=a1,
                destination_location=loc,
                performed_by=load_actor,
                timestamp=load_ts,
                status=StockMovement.MovementStatus.COMPLETED,
                notes=f"Inbound intake to {loc_code}",
            )
            ShuttleOperation.objects.create(
                operation_id=load_op_id,
                shuttle=shuttle,
                pallet=pallet,
                operation_type=ShuttleOperation.OperationType.LOAD,
                source=a1,
                destination=loc,
                status=ShuttleOperation.OperationStatus.COMPLETED,
                initiated_by=load_actor,
                started_at=load_ts - timedelta(seconds=10),
                completed_at=load_ts,
            )

            unload_op_id = f"OP-{op_counter:05d}"
            op_counter += 1
            StockMovement.objects.create(
                operation_id=unload_op_id,
                pallet=pallet,
                operation_type=StockMovement.OperationType.UNLOAD,
                source_location=loc,
                destination_location=a1,
                performed_by=unload_actor,
                timestamp=unload_ts,
                status=StockMovement.MovementStatus.COMPLETED,
                notes=f"Outbound dispatch from {loc_code} via A1",
            )
            ShuttleOperation.objects.create(
                operation_id=unload_op_id,
                shuttle=shuttle,
                pallet=pallet,
                operation_type=ShuttleOperation.OperationType.UNLOAD,
                source=loc,
                destination=a1,
                status=ShuttleOperation.OperationStatus.COMPLETED,
                initiated_by=unload_actor,
                started_at=unload_ts - timedelta(seconds=11),
                completed_at=unload_ts,
            )
            if latest_ts is None or unload_ts > latest_ts:
                latest_ts = unload_ts

        shuttle.last_operation_at = latest_ts
        shuttle.status = Shuttle.Status.IDLE
        shuttle.current_operation = ""
        shuttle.save(update_fields=["last_operation_at", "status", "current_operation"])
