from django.conf import settings
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User
from .permissions import IsActiveUser, IsAdminRole
from .serializers import (
    LoginSerializer,
    ResetPasswordSerializer,
    UserCreateSerializer,
    UserSerializer,
    UserUpdateSerializer,
)


def _set_refresh_cookie(response: Response, refresh_token: str, remember_me: bool) -> None:
    max_age = settings.JWT_REFRESH_DAYS * 24 * 60 * 60 if remember_me else None
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=max_age,
        httponly=True,
        secure=settings.REFRESH_COOKIE_SECURE,
        samesite=settings.REFRESH_COOKIE_SAMESITE,
        path="/",
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        path="/",
        samesite=settings.REFRESH_COOKIE_SAMESITE,
    )


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        identifier = serializer.validated_data["resolved_identifier"]
        password = serializer.validated_data["password"]
        remember_me = serializer.validated_data.get("remember_me", False)

        user = User.objects.filter(
            Q(username__iexact=identifier) | Q(email__iexact=identifier)
        ).first()

        if user is None or not user.check_password(password):
            return Response(
                {"detail": "Invalid username/email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if not user.is_active:
            return Response(
                {"detail": "This account has been deactivated. Contact an administrator."},
                status=status.HTTP_403_FORBIDDEN,
            )

        refresh = RefreshToken.for_user(user)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])

        response = Response(
            {
                "access": str(refresh.access_token),
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        _set_refresh_cookie(response, str(refresh), remember_me=remember_me)
        return response


class RefreshView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.REFRESH_COOKIE_NAME) or request.data.get("refresh")
        if not raw_refresh:
            return Response(
                {"detail": "Refresh credentials are missing or expired."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            old_refresh = RefreshToken(raw_refresh)
            user_id = old_refresh.get("user_id")
            user = User.objects.filter(id=user_id).first()
            if user is None or not user.is_active:
                response = Response(
                    {"detail": "Account is unavailable or deactivated."},
                    status=status.HTTP_403_FORBIDDEN,
                )
                _clear_refresh_cookie(response)
                return response

            if settings.SIMPLE_JWT.get("ROTATE_REFRESH_TOKENS", True):
                if settings.SIMPLE_JWT.get("BLACKLIST_AFTER_ROTATION", True):
                    try:
                        old_refresh.blacklist()
                    except AttributeError:
                        pass
                new_refresh = RefreshToken.for_user(user)
            else:
                new_refresh = old_refresh

            access = str(new_refresh.access_token)
            response = Response(
                {
                    "access": access,
                    "user": UserSerializer(user).data,
                },
                status=status.HTTP_200_OK,
            )
            _set_refresh_cookie(response, str(new_refresh), remember_me=True)
            return response
        except TokenError:
            response = Response(
                {"detail": "Refresh token is invalid or expired."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            _clear_refresh_cookie(response)
            return response


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.REFRESH_COOKIE_NAME) or request.data.get("refresh")
        if raw_refresh:
            try:
                token = RefreshToken(raw_refresh)
                token.blacklist()
            except (TokenError, AttributeError):
                pass
        response = Response({"detail": "Logged out successfully."}, status=status.HTTP_200_OK)
        _clear_refresh_cookie(response)
        return response


class MeView(APIView):
    permission_classes = [IsActiveUser]

    def get(self, request):
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)


class UserListCreateView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        queryset = User.objects.all()
        search = request.query_params.get("search", "").strip()
        role = request.query_params.get("role", "").strip().upper()
        is_active = request.query_params.get("is_active", "").strip().lower()

        if search:
            queryset = queryset.filter(
                Q(username__icontains=search)
                | Q(email__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
            )
        if role in {User.Role.ADMIN, User.Role.AUDITOR, User.Role.TECHNICIAN}:
            queryset = queryset.filter(role=role)
        if is_active in {"true", "false"}:
            queryset = queryset.filter(is_active=(is_active == "true"))

        serializer = UserSerializer(queryset, many=True)
        return Response({"results": serializer.data, "count": queryset.count()})

    def post(self, request):
        serializer = UserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class UserDetailView(APIView):
    permission_classes = [IsAdminRole]

    def patch(self, request, pk: int):
        target = get_object_or_404(User, pk=pk)
        if (
            target.id == request.user.id
            and "is_active" in request.data
            and request.data.get("is_active") is False
        ):
            return Response(
                {"detail": "Administrators cannot deactivate their own active account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = UserUpdateSerializer(target, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response(UserSerializer(updated).data, status=status.HTTP_200_OK)


class UserResetPasswordView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk: int):
        target = get_object_or_404(User, pk=pk)
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target.set_password(serializer.validated_data["new_password"])
        target.save(update_fields=["password", "updated_at"])
        return Response(
            {"detail": f"Password updated for user '{target.username}'."},
            status=status.HTTP_200_OK,
        )


class UserDeactivateView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk: int):
        target = get_object_or_404(User, pk=pk)
        desired_active = request.data.get("is_active", False)
        if target.id == request.user.id and not desired_active:
            return Response(
                {"detail": "Administrators cannot deactivate their own active account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target.is_active = bool(desired_active)
        target.save(update_fields=["is_active", "updated_at"])
        state_label = "activated" if target.is_active else "deactivated"
        return Response(
            {
                "detail": f"Account '{target.username}' has been {state_label}.",
                "user": UserSerializer(target).data,
            },
            status=status.HTTP_200_OK,
        )
