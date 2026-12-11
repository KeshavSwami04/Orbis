from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError


@database_sync_to_async
def _authenticate_jwt(raw_token: str):
    jwt_auth = JWTAuthentication()
    validated_token = jwt_auth.get_validated_token(raw_token)
    return jwt_auth.get_user(validated_token)


def _extract_token(scope) -> str:
    # 1. Authorization: Bearer <token> header
    for key, value in scope.get('headers', []):
        if key.lower() == b'authorization':
            decoded = value.decode('utf-8', errors='ignore').strip()
            if decoded.lower().startswith('bearer '):
                return decoded[7:].strip()

    # 2. Query string ?token=<token>
    query_string = scope.get('query_string', b'').decode('utf-8', errors='ignore')
    params = parse_qs(query_string)
    token_list = params.get('token')
    if token_list:
        return token_list[0].strip()

    return ''


class JWTAuthMiddleware(BaseMiddleware):
    """Authenticates Channels WebSocket connections via SimpleJWT Bearer/query token."""

    async def __call__(self, scope, receive, send):
        token = _extract_token(scope)
        if token:
            try:
                scope['user'] = await _authenticate_jwt(token)
            except (InvalidToken, TokenError, Exception):
                scope['user'] = AnonymousUser()
        else:
            scope['user'] = AnonymousUser()

        return await super().__call__(scope, receive, send)
