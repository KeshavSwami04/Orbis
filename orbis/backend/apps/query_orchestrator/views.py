import logging

from django.conf import settings
from django.utils import timezone as tz
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.ai_services.exceptions import GeminiUnavailableError
from apps.core.internal_auth import InternalServiceAuthentication, IsAdminOrInternalService
from apps.core.pagination import TimestampPagination
from .models import Query, SeniorQueryAssignment
from .orchestrator import QueryOrchestrator
from .serializers import (
    FinalAdviceResponseSerializer,
    FinalizeRequestSerializer,
    FollowThroughRequestSerializer,
    FollowUpRequestSerializer,
    FollowUpResponseSerializer,
    QueryStatusResponseSerializer,
    QuerySubmitRequestSerializer,
    QuerySubmitResponseSerializer,
    ResponseStatusSerializer,
    SeniorFAQResponseRequestSerializer,
    SeniorFAQStep2ResponseSerializer,
    SeniorResponseRequestSerializer,
    StudentRatingRequestSerializer,
)
from .tasks import create_pending_query, dispatch_pipeline, process_senior_advice

logger = logging.getLogger(__name__)


def _can_access_query(user, query: Query) -> bool:
    """Return True if user is the query's student, an assigned senior, or staff."""
    if getattr(user, 'is_staff', False):
        return True
    if str(query.student_id) == str(user.id):
        return True
    return query.assignments.filter(senior_id=user.id).exists()


def _verify_student_ownership(request, query: Query, requested_student_id=None) -> Response | None:
    """Verify authenticated user is a STUDENT, matches optional body ID, and owns the query."""
    if getattr(request.user, 'role', None) != 'STUDENT':
        return Response(
            {'error': 'Only students can perform this action.'},
            status=status.HTTP_403_FORBIDDEN,
        )
    if requested_student_id and str(requested_student_id) != str(request.user.id):
        return Response(
            {'error': 'Forbidden: student_id does not match authenticated user.'},
            status=status.HTTP_403_FORBIDDEN,
        )
    if str(query.student_id) != str(request.user.id):
        return Response(
            {'error': 'Only the query author can perform this action.'},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


def _build_query_response_status_payload(query: Query) -> dict:
    """Pure DB read helper for query response status (does not initialize AI services)."""
    total_assigned = query.assignments.count()
    total_responded = query.assignments.filter(status='RESPONDED').count()
    total_faq_done = query.assignments.filter(faq_completed=True).count()

    now = tz.now()
    deadline = query.response_deadline
    deadline_passed = bool(deadline and now >= deadline)
    time_remaining = None
    if deadline and not deadline_passed:
        time_remaining = max(0, (deadline - now).total_seconds())

    can_finalize = (
        total_faq_done >= 1
        and query.status != 'RESOLVED'
        and query.finalized_by is None
    )

    return {
        'query_id': str(query.id),
        'status': query.status,
        'total_assigned': total_assigned,
        'responses_received': total_responded,
        'faq_completed_count': total_faq_done,
        'response_deadline': deadline.isoformat() if deadline else None,
        'deadline_passed': deadline_passed,
        'time_remaining_seconds': time_remaining,
        'can_finalize': can_finalize,
        'finalized_by': query.finalized_by,
    }


class SubmitQueryView(APIView):
    """
    POST /api/query/submit/
    Input:  QuerySubmitRequest { student_id?, domain_ids/domain_id, content }
    Output: QuerySubmitResponse
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if getattr(request.user, 'role', None) != 'STUDENT':
            return Response(
                {'error': 'Only students can submit queries.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = QuerySubmitRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        requested_student_id = serializer.validated_data.get('student_id')
        if requested_student_id and str(requested_student_id) != str(request.user.id):
            return Response(
                {'error': 'Forbidden: cannot submit a query as another student.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        query = create_pending_query(
            student_id=str(request.user.id),
            domain_ids=[str(d) for d in serializer.validated_data['domain_ids']],
            content=serializer.validated_data['content'],
        )
        dispatch_pipeline(str(query.id))
        query.refresh_from_db()

        cluster_count = query.cluster.queries.count() if query.cluster else 1
        result = {
            'query_id': str(query.id),
            'status': query.status,
            'provisional_answer': query.rag_response or '',
            'follow_up_questions': query.follow_up_questions or [],
            'matched_seniors': query.matched_seniors or [],
            'timestamp': query.timestamp.isoformat(),
            'cluster_id': str(query.cluster_id) if query.cluster_id else None,
            'cluster_student_count': cluster_count,
        }
        response_serializer = QuerySubmitResponseSerializer(result)
        return Response(response_serializer.data, status=status.HTTP_202_ACCEPTED)


class QueryStatusView(APIView):
    """
    GET /api/query/<query_id>/status/
    Output: QueryStatusResponse — includes full resolution data.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, query_id):
        try:
            query = Query.objects.get(id=query_id)
        except Query.DoesNotExist:
            return Response(
                {'error': 'Query not found'},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not _can_access_query(request.user, query):
            return Response({'error': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)

        contributing_seniors = []
        if query.status == 'RESOLVED':
            for a in query.assignments.filter(status='RESPONDED'):
                contributing_seniors.append({
                    'senior_id': str(a.senior_id),
                    'trust_score': float(a.trust_score_at_response or 0),
                    'weight': float(a.similarity_score or 0),
                })

        conflict = query.conflicts.first()
        cluster = query.cluster
        cluster_count = cluster.queries.count() if cluster else 0
        status_meta = _build_query_response_status_payload(query)

        result = {
            'query_id': str(query.id),
            'content': query.content,
            'status': query.status,
            'is_resolved': query.is_resolved or query.status == 'RESOLVED',
            'provisional_answer': query.rag_response or None,
            'final_answer': query.final_response or None,
            'follow_up_questions': query.follow_up_questions,
            'conflict_detected': query.conflicts.exists(),
            'conflict_details': conflict.new_advice if conflict else None,
            'contributing_seniors': contributing_seniors,
            'student_rating': query.student_rating,
            'follow_through_success': query.follow_through_success,
            'follow_through_proof': query.follow_through_proof,
            'cluster_id': str(cluster.id) if cluster else None,
            'cluster_student_count': cluster_count,
            'total_assigned': status_meta['total_assigned'],
            'responses_received': status_meta['responses_received'],
            'faq_completed_count': status_meta['faq_completed_count'],
            'response_deadline': status_meta['response_deadline'],
            'deadline_passed': status_meta['deadline_passed'],
            'time_remaining_seconds': status_meta['time_remaining_seconds'],
            'can_finalize': status_meta['can_finalize'],
            'finalized_by': query.finalized_by,
        }

        serializer = QueryStatusResponseSerializer(result)
        return Response(serializer.data)


class SeniorResponseView(APIView):
    """
    POST /api/query/<query_id>/senior-response/
    Step 1: Senior submits main advice.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, query_id):
        if getattr(request.user, 'role', None) != 'SENIOR':
            return Response(
                {'error': 'Only seniors can submit mentor advice.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = SeniorResponseRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        requested_senior_id = serializer.validated_data.get('senior_id')
        if requested_senior_id and str(requested_senior_id) != str(request.user.id):
            return Response(
                {'error': 'Forbidden: senior_id does not match authenticated user.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            query = Query.objects.get(id=query_id)
        except Query.DoesNotExist:
            return Response({'error': 'Query not found'}, status=status.HTTP_404_NOT_FOUND)

        try:
            assignment = SeniorQueryAssignment.objects.select_related('senior').get(
                query=query,
                senior=request.user,
            )
        except SeniorQueryAssignment.DoesNotExist:
            return Response(
                {'error': 'Forbidden: you are not assigned to this query.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        assignment.advice_content = serializer.validated_data['advice_content']
        assignment.status = 'RESPONDED'
        assignment.responded_at = tz.now()
        assignment.trust_score_at_response = assignment.senior.trust_score
        assignment.save(update_fields=[
            'advice_content', 'status', 'responded_at', 'trust_score_at_response'
        ])
        if getattr(settings, 'LOCAL_DEMO_MODE', False) and getattr(settings, 'CELERY_TASK_ALWAYS_EAGER', False):
            process_senior_advice(str(assignment.id))
        else:
            process_senior_advice.delay(str(assignment.id))

        return Response({
            'query_id': str(query.id),
            'status': 'PROCESSING',
            'detail': 'Advice recorded. FAQ prediction is running asynchronously.',
        }, status=status.HTTP_202_ACCEPTED)


class SeniorFAQResponseView(APIView):
    """
    POST /api/query/<query_id>/senior-faq/
    Step 2: Senior submits FAQ answers.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, query_id):
        if getattr(request.user, 'role', None) != 'SENIOR':
            return Response(
                {'error': 'Only seniors can submit FAQ responses.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = SeniorFAQResponseRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        requested_senior_id = serializer.validated_data.get('senior_id')
        if requested_senior_id and str(requested_senior_id) != str(request.user.id):
            return Response(
                {'error': 'Forbidden: senior_id does not match authenticated user.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            query = Query.objects.get(id=query_id)
        except Query.DoesNotExist:
            return Response({'error': 'Query not found'}, status=status.HTTP_404_NOT_FOUND)

        if not SeniorQueryAssignment.objects.filter(query=query, senior=request.user).exists():
            return Response(
                {'error': 'Forbidden: you are not assigned to this query.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        orchestrator = QueryOrchestrator()
        try:
            result = orchestrator.handle_senior_faq_response(
                senior_id=str(request.user.id),
                query_id=str(query_id),
                faq_answers=serializer.validated_data['faq_answers'],
            )
        except GeminiUnavailableError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except Exception as exc:
            logger.exception('Failed to submit senior FAQ for query %s', query_id)
            return Response(
                {'detail': f'Failed to finalize FAQ response: {str(exc)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        if result.get('auto_finalized'):
            response_serializer = FinalAdviceResponseSerializer(result)
            return Response(response_serializer.data)

        response_serializer = SeniorFAQStep2ResponseSerializer(result)
        return Response(response_serializer.data)


class FollowUpView(APIView):
    """
    POST /api/query/<query_id>/followup/
    Student asks a follow-up question.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, query_id):
        serializer = FollowUpRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            query = Query.objects.get(id=query_id)
        except Query.DoesNotExist:
            return Response({'error': 'Query not found'}, status=status.HTTP_404_NOT_FOUND)

        err = _verify_student_ownership(request, query, serializer.validated_data.get('student_id'))
        if err:
            return err

        orchestrator = QueryOrchestrator()
        result = orchestrator.handle_followup_question(
            query_id=str(query_id),
            followup_text=serializer.validated_data['content'],
        )

        response_serializer = FollowUpResponseSerializer(result)
        return Response(response_serializer.data)


class SeniorPendingQueriesView(APIView):
    """
    GET /api/query/pending/senior/<senior_id>/
    Output: list of pending QuerySubmitResponse objects
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, senior_id):
        is_staff = bool(getattr(request.user, 'is_staff', False))
        if not is_staff:
            if getattr(request.user, 'role', None) != 'SENIOR':
                return Response({'error': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)
            if str(request.user.id) != str(senior_id):
                return Response({'error': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)

        pending = SeniorQueryAssignment.objects.filter(
            senior_id=senior_id,
            status='PENDING',
        ).select_related('query', 'query__cluster').only(
            'id', 'status', 'assigned_at', 'query__id', 'query__content', 'query__status',
            'query__rag_response', 'query__timestamp', 'query__follow_up_questions',
            'query__matched_seniors', 'query__cluster__id',
            'query__cluster__representative_content',
        )
        paginator = TimestampPagination()
        paginator.ordering = '-assigned_at'
        page = paginator.paginate_queryset(pending, request, view=self)

        results = []
        for assignment in page:
            q = assignment.query
            cluster = q.cluster
            display_content = cluster.representative_content if cluster else q.content
            cluster_count = cluster.queries.count() if cluster else 0
            results.append({
                'query_id': str(q.id),
                'content': display_content,
                'status': q.status,
                'provisional_answer': '',  # Senior doesn't see AI provisional answer
                'follow_up_questions': q.follow_up_questions,
                'matched_seniors': q.matched_seniors,
                'timestamp': q.timestamp.isoformat(),
                'cluster_id': str(cluster.id) if cluster else None,
                'cluster_student_count': cluster_count,
            })

        serializer = QuerySubmitResponseSerializer(results, many=True)
        return paginator.get_paginated_response(serializer.data)


class StudentQueriesView(APIView):
    """
    GET /api/query/student/<student_id>/
    Returns all queries for a student with full resolution data.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, student_id):
        is_staff = bool(getattr(request.user, 'is_staff', False))
        if not is_staff and str(request.user.id) != str(student_id):
            return Response({'error': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)

        queries = Query.objects.filter(student_id=student_id).prefetch_related(
            'assignments', 'conflicts'
        ).order_by('-timestamp')
        paginator = TimestampPagination()
        page = paginator.paginate_queryset(queries, request, view=self)

        results = []
        for q in page:
            contributing_seniors = []
            if q.status == 'RESOLVED':
                for a in q.assignments.filter(status='RESPONDED'):
                    contributing_seniors.append({
                        'senior_id': str(a.senior_id),
                        'trust_score': float(a.trust_score_at_response or 0),
                        'weight': float(a.similarity_score or 0),
                    })

            conflict = q.conflicts.first()
            status_meta = _build_query_response_status_payload(q)

            results.append({
                'query_id': str(q.id),
                'content': q.content,
                'domain_ids': q.domain_ids,
                'status': q.status,
                'is_resolved': q.is_resolved or q.status == 'RESOLVED',
                'provisional_answer': q.rag_response or '',
                'final_answer': q.final_response or None,
                'follow_up_questions': q.follow_up_questions,
                'matched_seniors': q.matched_seniors,
                'conflict_detected': q.conflicts.exists(),
                'conflict_details': conflict.new_advice if conflict else None,
                'contributing_seniors': contributing_seniors,
                'timestamp': q.timestamp.isoformat(),
                'student_rating': q.student_rating,
                'follow_through_success': q.follow_through_success,
                'follow_through_proof': q.follow_through_proof,
                'total_assigned': status_meta['total_assigned'],
                'responses_received': status_meta['responses_received'],
                'faq_completed_count': status_meta['faq_completed_count'],
                'response_deadline': status_meta['response_deadline'],
                'deadline_passed': status_meta['deadline_passed'],
                'time_remaining_seconds': status_meta['time_remaining_seconds'],
                'can_finalize': status_meta['can_finalize'],
                'finalized_by': q.finalized_by,
            })

        return paginator.get_paginated_response(results)


class RateQueryView(APIView):
    """
    POST /api/query/<query_id>/rate/
    Student rates the resolved advice (1-5 stars).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, query_id):
        serializer = StudentRatingRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            query = Query.objects.get(id=query_id)
        except Query.DoesNotExist:
            return Response({'error': 'Query not found'}, status=status.HTTP_404_NOT_FOUND)

        err = _verify_student_ownership(request, query, serializer.validated_data.get('student_id'))
        if err:
            return err

        if not query.is_resolved and query.status != 'RESOLVED':
            return Response({'error': 'Query must be resolved before rating.'}, status=status.HTTP_400_BAD_REQUEST)

        if query.student_rating is not None:
            return Response({'error': 'Query already rated.'}, status=status.HTTP_400_BAD_REQUEST)

        rating = serializer.validated_data['rating']
        rating_score = rating * 20.0

        query.student_rating = rating
        query.save(update_fields=['student_rating'])

        from apps.trust_score_service.calculator import TrustScoreCalculator
        trust_calc = TrustScoreCalculator()

        responded = SeniorQueryAssignment.objects.filter(query=query, status='RESPONDED')
        for assignment in responded:
            try:
                trust_calc.update_feedback(str(assignment.senior_id), {
                    'student_feedback_score': rating_score,
                })
            except Exception:
                pass

        return Response({'detail': 'Rating submitted.', 'rating': rating}, status=status.HTTP_200_OK)


class FollowThroughView(APIView):
    """
    POST /api/query/<query_id>/follow-through/
    Student reports whether the advice helped (success/failure) with optional proof.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, query_id):
        serializer = FollowThroughRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            query = Query.objects.get(id=query_id)
        except Query.DoesNotExist:
            return Response({'error': 'Query not found'}, status=status.HTTP_404_NOT_FOUND)

        err = _verify_student_ownership(request, query, serializer.validated_data.get('student_id'))
        if err:
            return err

        if not query.is_resolved and query.status != 'RESOLVED':
            return Response({'error': 'Query must be resolved before follow-through.'}, status=status.HTTP_400_BAD_REQUEST)

        if query.follow_through_success is not None:
            return Response({'error': 'Follow-through already submitted.'}, status=status.HTTP_400_BAD_REQUEST)

        success = serializer.validated_data['success']
        proof_url = serializer.validated_data.get('proof_url', '')

        query.follow_through_success = success
        query.follow_through_proof = proof_url
        query.save(update_fields=['follow_through_success', 'follow_through_proof'])

        from apps.trust_score_service.calculator import TrustScoreCalculator
        from apps.auth_service.models import TrustMetrics
        trust_calc = TrustScoreCalculator()

        responded = SeniorQueryAssignment.objects.filter(query=query, status='RESPONDED')
        for assignment in responded:
            try:
                senior_id = str(assignment.senior_id)
                metrics = TrustMetrics.objects.get(senior_id=senior_id)
                new_n_total = metrics.n_total + 1
                new_n_success = metrics.n_success + (1 if success else 0)
                trust_calc.update_feedback(senior_id, {
                    'n_success': new_n_success,
                    'n_total': new_n_total,
                })
            except Exception:
                pass

        return Response({
            'detail': 'Follow-through recorded.',
            'success': success,
            'proof_url': proof_url,
        }, status=status.HTTP_200_OK)


class FinalizeQueryView(APIView):
    """
    POST /api/query/<query_id>/finalize/
    Student triggers early finalization using majority of responses received so far.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, query_id):
        serializer = FinalizeRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            query = Query.objects.get(id=query_id)
        except Query.DoesNotExist:
            return Response({'error': 'Query not found'}, status=status.HTTP_404_NOT_FOUND)

        err = _verify_student_ownership(request, query, serializer.validated_data.get('student_id'))
        if err:
            return err

        if query.status == 'RESOLVED':
            return Response(
                {'error': 'Query already resolved.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        has_responses = query.assignments.filter(status='RESPONDED').exists()
        if not has_responses:
            return Response(
                {'error': 'No senior responses yet. Cannot finalize.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        orchestrator = QueryOrchestrator()
        try:
            result = orchestrator.finalize_query(str(query_id), triggered_by='STUDENT')
        except GeminiUnavailableError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except Exception as exc:
            logger.exception('Failed to finalize query %s', query_id)
            return Response(
                {'detail': f'Finalization failed: {str(exc)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        response_serializer = FinalAdviceResponseSerializer(result)
        return Response(response_serializer.data)


class QueryResponseStatusView(APIView):
    """
    GET /api/query/<query_id>/response-status/
    Returns response counts, deadline info, and finalization eligibility.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, query_id):
        try:
            query = Query.objects.get(id=query_id)
        except Query.DoesNotExist:
            return Response({'error': 'Query not found'}, status=status.HTTP_404_NOT_FOUND)

        if not _can_access_query(request.user, query):
            return Response({'error': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)

        result = _build_query_response_status_payload(query)
        serializer = ResponseStatusSerializer(result)
        return Response(serializer.data)


class CheckDeadlinesView(APIView):
    """
    POST /api/query/check-deadlines/
    Triggers deadline check for all expired queries (admin or internal service only).
    """
    authentication_classes = [InternalServiceAuthentication, JWTAuthentication]
    permission_classes = [IsAdminOrInternalService]

    def post(self, request):
        orchestrator = QueryOrchestrator()
        finalized_ids = orchestrator.check_and_finalize_expired_queries()
        return Response({
            'finalized_count': len(finalized_ids),
            'finalized_query_ids': finalized_ids,
        })
