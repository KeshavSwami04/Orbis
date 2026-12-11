import logging

import requests

from apps.core.internal_auth import get_internal_auth_headers, get_internal_service_base_url

logger = logging.getLogger(__name__)


class InternalProfileClient:
    """
    Used internally to fetch/update profile data across services.
    """

    def _headers(self) -> dict:
        return get_internal_auth_headers()

    def get_profile(self, user_id: str) -> dict:
        """
        GET /internal/profile/<user_id>/
        Returns: UserProfileResponse dict
        """
        try:
            url = f'{get_internal_service_base_url()}/internal/profile/{user_id}/'
            response = requests.get(url, headers=self._headers(), timeout=10)
            response.raise_for_status()
            return response.json()
        except (requests.RequestException, RuntimeError) as exc:
            logger.error('InternalProfileClient.get_profile failed: %s', exc)
            return {}

    def update_profile(self, user_id: str, data: dict) -> dict:
        """
        PATCH /internal/profile/<user_id>/
        Returns: Updated UserProfileResponse dict
        """
        try:
            url = f'{get_internal_service_base_url()}/internal/profile/{user_id}/'
            response = requests.patch(
                url,
                json=data,
                headers={**self._headers(), 'Content-Type': 'application/json'},
                timeout=10,
            )
            response.raise_for_status()
            return response.json()
        except (requests.RequestException, RuntimeError) as exc:
            logger.error('InternalProfileClient.update_profile failed: %s', exc)
            return {}
