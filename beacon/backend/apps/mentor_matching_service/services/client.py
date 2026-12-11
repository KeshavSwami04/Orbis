import logging

import requests

from apps.core.internal_auth import get_internal_auth_headers, get_internal_service_base_url

logger = logging.getLogger(__name__)


class InternalMentorMatchingClient:
    """
    Used internally to trigger mentor matching from other services.
    Called by query_orchestrator to find and connect mentors.
    """

    def _headers(self) -> dict:
        return {
            **get_internal_auth_headers(),
            'Content-Type': 'application/json',
        }

    def find_mentors(self, student_id: str, domain_id: str, priority: int) -> list:
        """
        POST /api/internal/mentor-matching/find/
        Returns: list of MentorMatchResponse dicts
        """
        try:
            url = f'{get_internal_service_base_url()}/api/internal/mentor-matching/find/'
            payload = {
                'student_id': student_id,
                'domain_id': domain_id,
                'priority': priority,
            }
            response = requests.post(url, json=payload, headers=self._headers(), timeout=10)
            response.raise_for_status()
            return response.json()
        except (requests.RequestException, RuntimeError) as exc:
            logger.error('InternalMentorMatchingClient.find_mentors failed: %s', exc)
            return []

    def create_mentorship(self, student_id: str, senior_id: str, domain_id: str) -> dict:
        """
        POST /api/internal/mentor-matching/connect/
        Returns: { mentorship_id, status }
        """
        try:
            url = f'{get_internal_service_base_url()}/api/internal/mentor-matching/connect/'
            payload = {
                'student_id': student_id,
                'senior_id': senior_id,
                'domain_id': domain_id,
            }
            response = requests.post(url, json=payload, headers=self._headers(), timeout=10)
            response.raise_for_status()
            return response.json()
        except (requests.RequestException, RuntimeError) as exc:
            logger.error('InternalMentorMatchingClient.create_mentorship failed: %s', exc)
            return {}
