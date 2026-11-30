from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrAuditor

from .services import (
    get_activity_breakdown,
    get_analytics_overview,
    get_reconstructed_occupancy_history,
)


def _parse_days(request, default: int = 30) -> int:
    raw = request.query_params.get("days", str(default)).strip()
    try:
        days = int(raw)
    except ValueError:
        return default
    return max(1, min(days, 365))


class AnalyticsOverviewView(APIView):
    permission_classes = [IsAdminOrAuditor]

    def get(self, request):
        days = _parse_days(request, default=30)
        return Response(get_analytics_overview(days=days))


class AnalyticsOccupancyView(APIView):
    permission_classes = [IsAdminOrAuditor]

    def get(self, request):
        days = _parse_days(request, default=30)
        return Response(get_reconstructed_occupancy_history(days=days))


class AnalyticsActivityView(APIView):
    permission_classes = [IsAdminOrAuditor]

    def get(self, request):
        days = _parse_days(request, default=30)
        return Response(get_activity_breakdown(days=days))
