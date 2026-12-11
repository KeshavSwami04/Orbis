import logging

import requests

from apps.core.internal_auth import get_internal_auth_headers, get_internal_service_base_url

logger = logging.getLogger(__name__)


class InternalDomainClient:
    """
    Used internally to interact with domain management service.
    Called by other modules (e.g., query_orchestrator) to fetch domain data.
    """

    def _headers(self) -> dict:
        return get_internal_auth_headers()

    def get_user_domains(self, user_id: str) -> list:
        """
        GET /api/domains/internal/user/<user_id>/
        Returns: list of DomainLinkResponse dicts
        """
        try:
            url = f'{get_internal_service_base_url()}/api/domains/internal/user/{user_id}/'
            response = requests.get(url, headers=self._headers(), timeout=10)
            response.raise_for_status()
            return response.json()
        except (requests.RequestException, RuntimeError) as exc:
            logger.error('InternalDomainClient.get_user_domains failed: %s', exc)
            return []

    def get_domain(self, domain_id: str) -> dict:
        """
        GET /api/domains/internal/<domain_id>/
        Returns: DomainNode dict
        """
        try:
            url = f'{get_internal_service_base_url()}/api/domains/internal/{domain_id}/'
            response = requests.get(url, headers=self._headers(), timeout=10)
            response.raise_for_status()
            return response.json()
        except (requests.RequestException, RuntimeError) as exc:
            logger.error('InternalDomainClient.get_domain failed: %s', exc)
            return {}
