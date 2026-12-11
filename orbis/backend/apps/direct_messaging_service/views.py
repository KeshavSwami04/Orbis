from django.utils import timezone
from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from apps.auth_service.models import User
from apps.core.pagination import CreatedAtPagination, SentAtPagination
from apps.query_orchestrator.models import Query
from .models import ChatRequest, DirectMessage
from .serializers import (
    InitiateChatRequestSerializer,
    ChatRequestResponseSerializer,
    RespondChatRequestSerializer,
    SendMessageSerializer,
    DirectMessageSerializer,
)
from .intro_generator import IntroMessageGenerator


class InitiateChatRequestView(APIView):
    """
    POST /api/dm/initiate/
    Student creates a ChatRequest to a senior.
    Supports two flows:
      1. From a resolved query (query_id provided or auto-detected)
      2. From mentor search (no query — just student_id + senior_id + optional domain_name)
    Auto-generates an intro message via LLM.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = InitiateChatRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        requested_student_id = serializer.validated_data.get('student_id')
        senior_id = serializer.validated_data['senior_id']
        query_id = serializer.validated_data.get('query_id')
        domain_name = serializer.validated_data.get('domain_name', '')

        if getattr(request.user, 'role', None) != 'STUDENT':
            return Response(
                {'error': 'Only students can initiate DM requests.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        if requested_student_id and str(requested_student_id) != str(request.user.id):
            return Response(
                {'error': 'You cannot initiate a chat request on behalf of another student.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        # Fetch objects (student is always the authenticated user)
        student = request.user
        senior = get_object_or_404(User, id=senior_id, role='SENIOR')

        # Check for existing PENDING or ACCEPTED request between this pair
        existing = ChatRequest.objects.filter(
            student=student, senior=senior,
            status__in=['PENDING', 'ACCEPTED'],
        ).first()
        if existing:
            return Response(
                {'error': 'A connect request already exists with this senior.',
                 'request_id': str(existing.id), 'status': existing.status},
                status=status.HTTP_409_CONFLICT,
            )

        query = None
        if query_id:
            query = get_object_or_404(Query, id=query_id)
            # Validate query belongs to the authenticated student
            if str(query.student_id) != str(student.id):
                return Response(
                    {'error': 'Query does not belong to the specified student.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if not domain_name and query.domain_ids:
                try:
                    from apps.domain_management_service.graph_models import DomainNode
                    dn = DomainNode.nodes.get(uid=str(query.domain_ids[0]))
                    domain_name = dn.name
                except Exception:
                    domain_name = str(query.domain_ids[0]) if query.domain_ids else ''

        # Generate intro message via LLM
        generator = IntroMessageGenerator()
        intro = generator.generate(
            student=student,
            query=query,
            domain_name=domain_name,
        )

        # Create ChatRequest
        chat_request = ChatRequest.objects.create(
            student=student,
            senior=senior,
            query=query,
            intro_message=intro,
            domain_name=domain_name or '',
            status='PENDING',
        )

        return Response(
            ChatRequestResponseSerializer(chat_request).data,
            status=status.HTTP_201_CREATED,
        )


class RespondChatRequestView(APIView):
    """
    POST /api/dm/requests/<id>/respond/
    Senior accepts or rejects a pending chat request.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        chat_request = get_object_or_404(ChatRequest, id=pk)

        # Only the senior can respond
        if str(request.user.id) != str(chat_request.senior_id):
            return Response(
                {'error': 'Only the addressed senior can respond to this request.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if chat_request.status != 'PENDING':
            return Response(
                {'error': f'Chat request is already {chat_request.status}.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = RespondChatRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        action = serializer.validated_data['action']
        chat_request.status = 'ACCEPTED' if action == 'ACCEPT' else 'REJECTED'
        chat_request.responded_at = timezone.now()
        chat_request.save()

        return Response(ChatRequestResponseSerializer(chat_request).data)


class MessageListCreateView(APIView):
    """
    GET  /api/dm/requests/<id>/messages/  — list all messages in this thread
    POST /api/dm/requests/<id>/messages/  — send a message (only if ACCEPTED)
    """
    permission_classes = [IsAuthenticated]

    def _get_and_authorize(self, pk, user):
        """Return ChatRequest or raise 403/404."""
        chat_request = get_object_or_404(ChatRequest, id=pk)
        user_id = str(user.id)
        if user_id not in (str(chat_request.student_id), str(chat_request.senior_id)):
            return None, Response(
                {'error': 'You are not a participant in this chat.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return chat_request, None

    def get(self, request, pk):
        chat_request, err = self._get_and_authorize(pk, request.user)
        if err:
            return err

        messages = chat_request.messages.select_related('sender').all()
        paginator = SentAtPagination()
        page = paginator.paginate_queryset(messages, request, view=self)
        return paginator.get_paginated_response(DirectMessageSerializer(page, many=True).data)

    def post(self, request, pk):
        chat_request, err = self._get_and_authorize(pk, request.user)
        if err:
            return err

        if chat_request.status != 'ACCEPTED':
            return Response(
                {'error': 'Cannot send messages until the chat request is accepted.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = SendMessageSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        requested_sender_id = serializer.validated_data.get('sender_id')
        content = serializer.validated_data['content']

        if requested_sender_id and str(requested_sender_id) != str(request.user.id):
            return Response(
                {'error': 'Sender identity must match the authenticated user.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        message = DirectMessage.objects.create(
            chat_request=chat_request,
            sender=request.user,
            content=content,
        )

        return Response(DirectMessageSerializer(message).data, status=status.HTTP_201_CREATED)


class ChatRequestListView(APIView):
    """
    GET /api/dm/requests/
    Lists all chat requests for the authenticated user:
      - Senior: incoming requests (dm_requests_received)
      - Student: outgoing requests (dm_requests_sent)
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.role == 'SENIOR':
            queryset = ChatRequest.objects.filter(senior=user).select_related('student', 'senior', 'query')
        else:
            queryset = ChatRequest.objects.filter(student=user).select_related('student', 'senior', 'query')

        paginator = CreatedAtPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response(ChatRequestResponseSerializer(page, many=True).data)
