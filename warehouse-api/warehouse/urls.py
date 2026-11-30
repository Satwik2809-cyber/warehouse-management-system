from django.urls import path

from .views import (
    LoadPalletView,
    LocationDetailView,
    LocationListView,
    MovementListView,
    PalletDetailView,
    PalletListView,
    ShuttleHistoryView,
    ShuttleStatusView,
    UnloadPalletView,
    WarehouseDashboardView,
    WarehouseMapView,
)

warehouse_urlpatterns = [
    path("map/", WarehouseMapView.as_view(), name="warehouse-map"),
    path("dashboard/", WarehouseDashboardView.as_view(), name="warehouse-dashboard"),
    path("locations/", LocationListView.as_view(), name="warehouse-locations"),
    path("locations/<str:code>/", LocationDetailView.as_view(), name="warehouse-location-detail"),
    path("pallets/", PalletListView.as_view(), name="warehouse-pallets"),
    path("pallets/<str:pk>/", PalletDetailView.as_view(), name="warehouse-pallet-detail"),
    path("load/", LoadPalletView.as_view(), name="warehouse-load"),
    path("unload/", UnloadPalletView.as_view(), name="warehouse-unload"),
    path("movements/", MovementListView.as_view(), name="warehouse-movements"),
]

shuttle_urlpatterns = [
    path("status/", ShuttleStatusView.as_view(), name="shuttle-status"),
    path("history/", ShuttleHistoryView.as_view(), name="shuttle-history"),
]
