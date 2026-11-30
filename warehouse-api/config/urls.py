from django.contrib import admin
from django.db import DatabaseError, connection
from django.urls import include, path
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.urls import accounts_urlpatterns, auth_urlpatterns
from analytics.urls import analytics_urlpatterns
from warehouse.urls import shuttle_urlpatterns, warehouse_urlpatterns


class HealthCheckView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            connection.ensure_connection()
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            return Response(
                {
                    "status": "ok",
                    "service": "warehouse-api",
                    "database": "connected",
                },
                status=status.HTTP_200_OK,
            )
        except DatabaseError:
            return Response(
                {
                    "status": "degraded",
                    "service": "warehouse-api",
                    "database": "unavailable",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", HealthCheckView.as_view(), name="health-check"),
    path("api/auth/", include(auth_urlpatterns)),
    path("api/accounts/", include(accounts_urlpatterns)),
    path("api/warehouse/", include(warehouse_urlpatterns)),
    path("api/shuttle/", include(shuttle_urlpatterns)),
    path("api/analytics/", include(analytics_urlpatterns)),
]
