from django.urls import path

from .views import (
    LoginView,
    LogoutView,
    MeView,
    RefreshView,
    UserDeactivateView,
    UserDetailView,
    UserListCreateView,
    UserResetPasswordView,
)

auth_urlpatterns = [
    path("login/", LoginView.as_view(), name="auth-login"),
    path("refresh/", RefreshView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
]

accounts_urlpatterns = [
    path("users/", UserListCreateView.as_view(), name="users-list-create"),
    path("users/<int:pk>/", UserDetailView.as_view(), name="users-detail"),
    path("users/<int:pk>/reset-password/", UserResetPasswordView.as_view(), name="users-reset-password"),
    path("users/<int:pk>/deactivate/", UserDeactivateView.as_view(), name="users-deactivate"),
]
