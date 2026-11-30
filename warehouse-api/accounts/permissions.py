from rest_framework.permissions import BasePermission

from .models import User


class IsActiveUser(BasePermission):
    message = "Authentication required with an active account."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active)


class IsAdminRole(BasePermission):
    message = "Administrator permissions are required for this action."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role == User.Role.ADMIN
        )


class IsAdminOrTechnician(BasePermission):
    message = "Only Administrators and Technicians can perform warehouse operations."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role in (User.Role.ADMIN, User.Role.TECHNICIAN)
        )


class IsAdminOrAuditor(BasePermission):
    message = "Analytics access is restricted to Administrators and Auditors."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role in (User.Role.ADMIN, User.Role.AUDITOR)
        )
