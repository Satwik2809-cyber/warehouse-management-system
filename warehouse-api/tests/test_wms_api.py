from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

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


class WarehouseBackendTestSuite(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_warehouse")

    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.get(username="admin")
        self.tech = User.objects.get(username="tech_alex")
        self.auditor = User.objects.get(username="auditor_sam")

    def _login(self, identifier: str, password: str, remember_me: bool = False):
        return self.client.post(
            "/api/auth/login/",
            {
                "identifier": identifier,
                "password": password,
                "remember_me": remember_me,
            },
            format="json",
        )

    def _auth_as(self, user: UserType):
        self.client.force_authenticate(user=user)

    def test_seed_creates_25_locations_and_idempotency(self):
        health_res = self.client.get("/api/health/")
        self.assertEqual(health_res.status_code, status.HTTP_200_OK)
        self.assertEqual(health_res.data["database"], "connected")

        call_command("seed_warehouse")
        self.assertEqual(WarehouseLocation.objects.count(), 25)
        self.assertEqual(
            WarehouseLocation.objects.filter(location_type=WarehouseLocation.LocationType.TRANSFER).count(),
            1,
        )
        self.assertEqual(
            WarehouseLocation.objects.filter(location_type=WarehouseLocation.LocationType.STORAGE).count(),
            24,
        )
        a1 = WarehouseLocation.objects.get(code="A1")
        self.assertEqual(a1.location_type, WarehouseLocation.LocationType.TRANSFER)
        self.assertEqual(Shuttle.objects.get(shuttle_id="SH-01").status, Shuttle.Status.IDLE)

    def test_auth_login_username_email_refresh_logout_and_deactivated(self):
        # Login by username
        res = self._login("tech_alex", "TechPass!2026", remember_me=True)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("access", res.data)
        self.assertEqual(res.data["user"]["role"], "TECHNICIAN")
        self.assertIn("wms_refresh_token", res.cookies)

        # Login by email
        res_email = self._login("sam.auditor@warehouse.local", "AuditorPass!2026")
        self.assertEqual(res_email.status_code, status.HTTP_200_OK)
        self.assertEqual(res_email.data["user"]["role"], "AUDITOR")

        # Refresh using HttpOnly cookie
        refresh_res = self.client.post("/api/auth/refresh/", {}, format="json")
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", refresh_res.data)

        # Authenticated /me
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh_res.data['access']}")
        me_res = self.client.get("/api/auth/me/")
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["username"], "auditor_sam")

        # Logout clears cookie and blacklists refresh
        logout_res = self.client.post("/api/auth/logout/", {}, format="json")
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        # Invalid password rejected
        bad_res = self._login("admin", "WrongPassword123")
        self.assertEqual(bad_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Deactivated user rejected
        self.tech.is_active = False
        self.tech.save(update_fields=["is_active"])
        deactivated_res = self._login("tech_alex", "TechPass!2026")
        self.assertEqual(deactivated_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_role_based_permissions(self):
        # Unauthenticated
        self.assertEqual(self.client.get("/api/warehouse/map/").status_code, status.HTTP_401_UNAUTHORIZED)

        # Auditor: read warehouse ok, load/unload forbidden, analytics ok, users forbidden
        self._auth_as(self.auditor)
        self.assertEqual(self.client.get("/api/warehouse/map/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get("/api/analytics/overview/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get("/api/analytics/occupancy/?days=7").status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.client.post(
                "/api/warehouse/load/",
                {
                    "pallet_id": "PLT-9999",
                    "product_name": "Test Item",
                    "sku": "SKU-999",
                    "category": "Automation",
                    "quantity": 10,
                    "destination_code": "E2",
                },
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post("/api/warehouse/unload/", {"location_code": "B1"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(self.client.get("/api/accounts/users/").status_code, status.HTTP_403_FORBIDDEN)

        # Technician: load/unload ok, analytics forbidden, users forbidden
        self._auth_as(self.tech)
        self.assertEqual(self.client.get("/api/warehouse/dashboard/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get("/api/analytics/overview/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/analytics/occupancy/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/accounts/users/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(
                "/api/accounts/users/",
                {
                    "username": "rogue_admin",
                    "email": "rogue@warehouse.local",
                    "password": "StrongPassword!123",
                    "role": "ADMIN",
                },
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_load_and_unload_workflow_and_validation(self):
        self._auth_as(self.tech)

        # Reject loading into A1 transfer point
        res_a1 = self.client.post(
            "/api/warehouse/load/",
            {
                "pallet_id": "PLT-2001",
                "product_name": "Motor Unit",
                "sku": "SKU-2001",
                "category": "Automation",
                "quantity": 5,
                "destination_code": "A1",
            },
            format="json",
        )
        self.assertEqual(res_a1.status_code, status.HTTP_400_BAD_REQUEST)

        # Reject loading into occupied B1
        res_occ = self.client.post(
            "/api/warehouse/load/",
            {
                "pallet_id": "PLT-2001",
                "product_name": "Motor Unit",
                "sku": "SKU-2001",
                "category": "Automation",
                "quantity": 5,
                "destination_code": "B1",
            },
            format="json",
        )
        self.assertEqual(res_occ.status_code, status.HTTP_409_CONFLICT)

        # Reject invalid location
        res_inv = self.client.post(
            "/api/warehouse/load/",
            {
                "pallet_id": "PLT-2001",
                "product_name": "Motor Unit",
                "sku": "SKU-2001",
                "category": "Automation",
                "quantity": 5,
                "destination_code": "Z9",
            },
            format="json",
        )
        self.assertEqual(res_inv.status_code, status.HTTP_404_NOT_FOUND)

        # Reject negative quantity
        res_neg = self.client.post(
            "/api/warehouse/load/",
            {
                "pallet_id": "PLT-2001",
                "product_name": "Motor Unit",
                "sku": "SKU-2001",
                "category": "Automation",
                "quantity": -3,
                "destination_code": "E2",
            },
            format="json",
        )
        self.assertEqual(res_neg.status_code, status.HTTP_400_BAD_REQUEST)

        # Successful load into empty E2
        res_load = self.client.post(
            "/api/warehouse/load/",
            {
                "pallet_id": "PLT-2001",
                "product_name": "Motor Unit",
                "sku": "SKU-2001",
                "category": "Automation",
                "quantity": 12,
                "destination_code": "E2",
            },
            format="json",
        )
        self.assertEqual(res_load.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_load.data["shuttle"]["status"], "IDLE")
        self.assertEqual(res_load.data["pallet"]["location_code"], "E2")
        self.assertEqual(res_load.data["movement"]["source_code"], "A1")
        self.assertEqual(res_load.data["movement"]["destination_code"], "E2")

        # Reject duplicate active pallet ID into another empty cell E4
        res_dup = self.client.post(
            "/api/warehouse/load/",
            {
                "pallet_id": "PLT-2001",
                "product_name": "Duplicate Pallet",
                "sku": "SKU-2002",
                "category": "Automation",
                "quantity": 4,
                "destination_code": "E4",
            },
            format="json",
        )
        self.assertEqual(res_dup.status_code, status.HTTP_409_CONFLICT)

        # Reject unloading an empty cell E4
        res_empty_unload = self.client.post(
            "/api/warehouse/unload/",
            {"location_code": "E4"},
            format="json",
        )
        self.assertEqual(res_empty_unload.status_code, status.HTTP_400_BAD_REQUEST)

        # Reject unloading A1
        res_a1_unload = self.client.post(
            "/api/warehouse/unload/",
            {"location_code": "A1"},
            format="json",
        )
        self.assertEqual(res_a1_unload.status_code, status.HTTP_400_BAD_REQUEST)

        # Successful unload from E2
        res_unload = self.client.post(
            "/api/warehouse/unload/",
            {"location_code": "E2"},
            format="json",
        )
        self.assertEqual(res_unload.status_code, status.HTTP_200_OK)
        self.assertEqual(res_unload.data["pallet"]["status"], "UNLOADED")
        self.assertEqual(res_unload.data["movement"]["source_code"], "E2")
        self.assertEqual(res_unload.data["movement"]["destination_code"], "A1")
        self.assertEqual(res_unload.data["shuttle"]["status"], "IDLE")

        # Verify E2 is now available again and historical pallet record is preserved
        e2_loc = WarehouseLocation.objects.get(code="E2")
        self.assertFalse(Pallet.objects.filter(current_location=e2_loc, status=Pallet.Status.STORED).exists())
        self.assertTrue(Pallet.objects.filter(pallet_id="PLT-2001", status=Pallet.Status.UNLOADED).exists())

    def test_transaction_atomicity_on_failure(self):
        self._auth_as(self.tech)
        initial_pallet_count = Pallet.objects.count()
        initial_movement_count = StockMovement.objects.count()

        with patch("warehouse.services.ShuttleOperation.objects.create", side_effect=RuntimeError("Simulated failure")):
            with self.assertRaises(RuntimeError):
                self.client.post(
                    "/api/warehouse/load/",
                    {
                        "pallet_id": "PLT-ATOMIC",
                        "product_name": "Atomic Rollback Test",
                        "sku": "SKU-ATM",
                        "category": "Power",
                        "quantity": 10,
                        "destination_code": "E2",
                    },
                    format="json",
                )

        self.assertEqual(Pallet.objects.count(), initial_pallet_count)
        self.assertEqual(StockMovement.objects.count(), initial_movement_count)
        self.assertFalse(Pallet.objects.filter(pallet_id="PLT-ATOMIC").exists())

    def test_occupancy_and_reconstructed_history_consistency(self):
        self._auth_as(self.auditor)
        overview_res = self.client.get("/api/analytics/overview/?days=30")
        self.assertEqual(overview_res.status_code, status.HTTP_200_OK)
        self.assertEqual(overview_res.data["total_capacity"], 24)
        self.assertEqual(overview_res.data["current_occupancy"], 11)
        self.assertEqual(overview_res.data["available_capacity"], 13)

        history_res = self.client.get("/api/analytics/occupancy/?days=30")
        self.assertEqual(history_res.status_code, status.HTTP_200_OK)
        self.assertTrue(history_res.data["reconstructed"])
        series = history_res.data["series"]
        self.assertEqual(len(series), 30)
        # Final day closing occupancy must equal current active occupancy
        self.assertEqual(series[-1]["occupied"], 11)

    def test_admin_user_management_and_history_preservation(self):
        self._auth_as(self.admin)

        # Create technician
        create_res = self.client.post(
            "/api/accounts/users/",
            {
                "username": "tech_jordan",
                "email": "jordan@warehouse.local",
                "first_name": "Jordan",
                "last_name": "Reyes",
                "role": "TECHNICIAN",
                "password": "JordanStrong!2026",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        user_id = create_res.data["id"]

        # Reset password
        reset_res = self.client.post(
            f"/api/accounts/users/{user_id}/reset-password/",
            {"new_password": "NewJordanPass!2026"},
            format="json",
        )
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)

        # Deactivate tech_alex and confirm historical movements remain intact
        alex_movements_before = StockMovement.objects.filter(performed_by=self.tech).count()
        self.assertGreater(alex_movements_before, 0)

        deact_res = self.client.post(
            f"/api/accounts/users/{self.tech.id}/deactivate/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(deact_res.status_code, status.HTTP_200_OK)
        self.tech.refresh_from_db()
        self.assertFalse(self.tech.is_active)
        self.assertEqual(StockMovement.objects.filter(performed_by=self.tech).count(), alex_movements_before)

        # Admin cannot deactivate themselves
        self_deact = self.client.post(
            f"/api/accounts/users/{self.admin.id}/deactivate/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(self_deact.status_code, status.HTTP_400_BAD_REQUEST)
