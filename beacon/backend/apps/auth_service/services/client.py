import json
from urllib import request

from apps.core.internal_auth import get_internal_auth_headers, get_internal_service_base_url


class InternalUserClient:
    """
    Used by other modules (Module 2, 3) to fetch user data internally.
    Calls Module 1 (auth/user_profile_service) via X-Internal-Secret header.
    """

    def get_user(self, user_id: str) -> dict:
        """
        GET /internal/users/<user_id>/
        Returns: UserProfileResponse dict
        """
        base_url = get_internal_service_base_url()
        req = request.Request(
            url=f'{base_url}/internal/users/{user_id}/',
            headers=get_internal_auth_headers(),
            method='GET',
        )
        with request.urlopen(req, timeout=10) as response:
            return json.loads(response.read().decode('utf-8'))

    def increment_senior_load(self, senior_id: str) -> dict:
        """
        POST /internal/users/<senior_id>/increment-load/
        Returns: { senior_id, active_load }
        """
        base_url = get_internal_service_base_url()
        payload = json.dumps({'delta': 1}).encode('utf-8')
        headers = {**get_internal_auth_headers(), 'Content-Type': 'application/json'}
        req = request.Request(
            url=f'{base_url}/internal/users/{senior_id}/increment-load/',
            data=payload,
            headers=headers,
            method='POST',
        )
        with request.urlopen(req, timeout=10) as response:
            return json.loads(response.read().decode('utf-8'))
