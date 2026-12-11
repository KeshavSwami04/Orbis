import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.auth_service.models import User
from apps.core.internal_auth import InternalServiceAuthentication, IsInternalService
from .matching_engine import MentorMatchingEngine
from .serializers import (
    ConnectMentorRequestSerializer,
    FindPeerRequestSerializer,
    MentorMatchRequestSerializer,
    MentorMatchResponseSerializer,
    PeerMatchResponseSerializer,
)

logger = logging.getLogger(__name__)


def _resolve_student_id_for_public_request(request, requested_student_id: str | None) -> tuple[str | None, Response | None]:
    is_staff = bool(getattr(request.user, 'is_staff', False))
    if not is_staff and getattr(request.user, 'role', None) != 'STUDENT':
        return None, Response(
            {'detail': 'Only students can perform this action.'},
            status=status.HTTP_403_FORBIDDEN,
        )
    if requested_student_id and str(requested_student_id) != str(request.user.id) and not is_staff:
        return None, Response(
            {'detail': 'Forbidden.'},
            status=status.HTTP_403_FORBIDDEN,
        )
    student_id = str(requested_student_id) if (requested_student_id and is_staff) else str(request.user.id)
    return student_id, None


def _execute_find_mentors(student_id: str, domain_id: str, priority: int) -> Response:
    if not User.objects.filter(id=student_id, role='STUDENT').exists():
        return Response(
            {'detail': 'Student not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    engine = MentorMatchingEngine()
    mentors = engine.find_mentors(student_id, domain_id, priority)

    response_serializer = MentorMatchResponseSerializer(data=mentors, many=True)
    response_serializer.is_valid(raise_exception=True)
    return Response(response_serializer.data, status=status.HTTP_200_OK)


def _execute_connect_mentor(student_id: str, senior_id: str, domain_id: str) -> Response:
    if not User.objects.filter(id=student_id, role='STUDENT').exists():
        return Response(
            {'detail': 'Student not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )
    if not User.objects.filter(id=senior_id, role='SENIOR').exists():
        return Response(
            {'detail': 'Senior not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    engine = MentorMatchingEngine()
    try:
        result = engine.create_mentorship_edge(student_id, senior_id, domain_id)
    except ValueError as exc:
        return Response(
            {'detail': str(exc)},
            status=status.HTTP_400_BAD_REQUEST,
        )

    return Response(result, status=status.HTTP_201_CREATED)


class FindMentorView(APIView):
    """
    POST /api/mentor-matching/find/
    Input:  MentorMatchRequest { student_id?, domain_id, priority }
    Output: MentorMatchResponse
    Calls:  MentorMatchingEngine.find_mentors()
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = MentorMatchRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        student_id, err = _resolve_student_id_for_public_request(request, payload.get('student_id'))
        if err:
            return err

        return _execute_find_mentors(student_id, payload['domain_id'], payload.get('priority', 1))


class ConnectMentorView(APIView):
    """
    POST /api/mentor-matching/connect/
    Input:  { student_id?, senior_id, domain_id }
    Output: { mentorship_id, status }
    Calls:  MentorMatchingEngine.create_mentorship_edge()
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ConnectMentorRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        student_id, err = _resolve_student_id_for_public_request(request, payload.get('student_id'))
        if err:
            return err

        return _execute_connect_mentor(student_id, payload['senior_id'], payload['domain_id'])


class FindPeerView(APIView):
    """
    POST /api/peer-matching/find/
    Input:  { student_id?, domain_id?, top_k? }
    Output: PeerMatchResponse
    Calls:  MentorMatchingEngine.find_peers()
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = FindPeerRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        student_id, err = _resolve_student_id_for_public_request(request, payload.get('student_id'))
        if err:
            return err

        if not User.objects.filter(id=student_id, role='STUDENT').exists():
            return Response(
                {'detail': 'Student not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        engine = MentorMatchingEngine()
        peers = engine.find_peers(
            student_id,
            domain_id=payload.get('domain_id'),
            top_k=payload.get('top_k', 10),
        )

        response_serializer = PeerMatchResponseSerializer(data=peers, many=True)
        response_serializer.is_valid(raise_exception=True)
        return Response(response_serializer.data, status=status.HTTP_200_OK)


# ──────────────────── Internal Views ────────────────────


class InternalFindMentorView(APIView):
    """
    POST /api/internal/mentor-matching/find/
    Internal endpoint used by query_orchestrator.
    """
    authentication_classes = [InternalServiceAuthentication]
    permission_classes = [IsInternalService]

    def post(self, request):
        serializer = MentorMatchRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        student_id = payload.get('student_id')
        if not student_id:
            return Response({'student_id': ['This field is required.']}, status=status.HTTP_400_BAD_REQUEST)

        return _execute_find_mentors(student_id, payload['domain_id'], payload.get('priority', 1))


class InternalConnectMentorView(APIView):
    """
    POST /api/internal/mentor-matching/connect/
    Internal endpoint used by query_orchestrator.
    """
    authentication_classes = [InternalServiceAuthentication]
    permission_classes = [IsInternalService]

    def post(self, request):
        serializer = ConnectMentorRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        student_id = payload.get('student_id')
        if not student_id:
            return Response({'student_id': ['This field is required.']}, status=status.HTTP_400_BAD_REQUEST)

        return _execute_connect_mentor(student_id, payload['senior_id'], payload['domain_id'])
