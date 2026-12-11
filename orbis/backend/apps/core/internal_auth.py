"""Shared authentication and header helpers for /internal/ service endpoints."""
import hmac
import os

from django.conf import settings
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission


class InternalServicePrincipal:
    """Represents an authenticated internal service caller (not a User)."""
    is_authenticated = True
    is_internal_service = True
    id = None
    role = 'INTERNAL'
    is_staff = False


def get_configured_internal_secret() -> str:
    """Return the configured internal secret, or empty string if missing."""
    secret = getattr(settings, 'INTERNAL_SECRET', '') or os.getenv('INTERNAL_SECRET', '')
    return secret.strip()


def get_internal_service_base_url() -> str:
    """Return the configured internal service base URL."""
    base_url = getattr(settings, 'INTERNAL_SERVICE_BASE_URL', '') or os.getenv(
        'INTERNAL_SERVICE_BASE_URL',
        os.getenv('INTERNAL_BASE_URL', 'http://localhost:8000'),
    )
    return base_url.strip().rstrip('/')


def get_internal_auth_headers() -> dict:
    """Build headers for outbound internal HTTP requests; fail safely if unconfigured."""
    secret = get_configured_internal_secret()
    if not secret:
        raise RuntimeError('INTERNAL_SECRET is not configured.')
    return {'X-Internal-Secret': secret}


def is_internal_request(request) -> bool:
    """Constant-time validation of X-Internal-Secret; fails closed when unconfigured."""
    expected = get_configured_internal_secret()
    if not expected:
        return False
    provided = request.headers.get('X-Internal-Secret', '')
    if not provided:
        return False
    return hmac.compare_digest(provided, expected)


class InternalServiceAuthentication(BaseAuthentication):
    """DRF authentication class enforcing X-Internal-Secret on /internal/ endpoints."""

    def authenticate(self, request):
        expected = get_configured_internal_secret()
        if not expected:
            raise AuthenticationFailed('Internal service authentication is not configured.')

        provided = request.headers.get('X-Internal-Secret', '')
        if not provided:
            return None

        if not hmac.compare_digest(provided, expected):
            raise AuthenticationFailed('Invalid internal secret.')

        return (InternalServicePrincipal(), None)

    def authenticate_header(self, request):
        return 'X-Internal-Secret'


class IsInternalService(BasePermission):
    """Permission requiring authentication as InternalServicePrincipal."""

    def has_permission(self, request, view):
        return bool(getattr(request.user, 'is_internal_service', False))


class IsAdminOrInternalService(BasePermission):
    """Permission allowing either an authenticated internal service or a staff/admin user."""

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not user or not getattr(user, 'is_authenticated', False):
            return False
        return bool(getattr(user, 'is_internal_service', False) or getattr(user, 'is_staff', False))
