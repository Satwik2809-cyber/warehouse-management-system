from django.urls import path

from .views import (
    AnalyticsActivityView,
    AnalyticsOccupancyView,
    AnalyticsOverviewView,
)

analytics_urlpatterns = [
    path("overview/", AnalyticsOverviewView.as_view(), name="analytics-overview"),
    path("occupancy/", AnalyticsOccupancyView.as_view(), name="analytics-occupancy"),
    path("activity/", AnalyticsActivityView.as_view(), name="analytics-activity"),
]
