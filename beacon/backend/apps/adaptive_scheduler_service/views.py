from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.auth_service.models import User
from apps.query_orchestrator.models import Query, SeniorQueryAssignment


class SchedulerStatusView(APIView):
    """
    GET /api/scheduler/status/
    Output: { status, active_tasks, pending_redistributions, pending_assignments, expired_pending_queries }
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        active_tasks = 0
        try:
            from celery import current_app
            inspect = current_app.control.inspect(timeout=1.0)
            active = (inspect.active() if inspect else None) or {}
            active_tasks = sum(len(tasks) for tasks in active.values())
        except Exception:
            active_tasks = 0

        pending_redistributions = User.objects.filter(
            role='SENIOR',
            active_load__gte=10,
        ).count()
        pending_assignments = SeniorQueryAssignment.objects.filter(status='PENDING').count()
        expired_pending_queries = Query.objects.filter(
            status__in=['PENDING', 'IN_PROGRESS'],
            is_cluster_lead=True,
            finalized_by__isnull=True,
            response_deadline__lte=timezone.now(),
        ).count()

        return Response(
            {
                'status': 'ok',
                'active_tasks': active_tasks,
                'pending_redistributions': pending_redistributions,
                'pending_assignments': pending_assignments,
                'expired_pending_queries': expired_pending_queries,
            },
            status=status.HTTP_200_OK,
        )
