import requests

from apps.core.internal_auth import get_internal_auth_headers, get_internal_service_base_url


class InternalQueryClient:
    """
    Used internally to interact with the query orchestrator from other services.
    """

    def _headers(self):
        return get_internal_auth_headers()

    def submit_query(self, student_id: str, domain_id: str, content: str) -> dict:
        """
        POST /api/query/submit/
        Returns: QuerySubmitResponse dict
        """
        response = requests.post(
            f'{get_internal_service_base_url()}/api/query/submit/',
            json={
                'student_id': student_id,
                'domain_id': domain_id,
                'content': content,
            },
            headers=self._headers(),
            timeout=10,
        )
        response.raise_for_status()
        return response.json()

    def get_query_status(self, query_id: str) -> dict:
        """
        GET /api/query/<query_id>/status/
        Returns: QueryStatusResponse dict
        """
        response = requests.get(
            f'{get_internal_service_base_url()}/api/query/{query_id}/status/',
            headers=self._headers(),
            timeout=10,
        )
        response.raise_for_status()
        return response.json()
