import logging

from celery import shared_task
from django.db import transaction

from apps.auth_service.models import User
from apps.mentor_matching_service.matching_engine import MentorMatchingEngine
from apps.query_orchestrator.models import Query, SeniorQueryAssignment
from apps.realtime.utils import push_to_user

logger = logging.getLogger(__name__)

MAX_SENIOR_LOAD = 10
COLD_START_BROADCAST_LIMIT = 5


@shared_task(queue='default')
def redistribute_tasks(senior_id: str) -> dict:
    """
    Celery task: triggered when senior.active_load reaches/exceeds threshold.
    Reassigns up to one pending assignment per run to an available lower-load senior.
    """
    try:
        overloaded = User.objects.get(id=senior_id, role='SENIOR')
    except User.DoesNotExist:
        return {'senior_id': str(senior_id), 'status': 'not_found', 'reassigned': 0}

    if overloaded.active_load < MAX_SENIOR_LOAD:
        return {'senior_id': str(senior_id), 'status': 'within_threshold', 'reassigned': 0}

    pending = list(
        SeniorQueryAssignment.objects.select_related('query')
        .filter(senior=overloaded, status='PENDING')
        .order_by('assigned_at')[:5]
    )
    if not pending:
        return {'senior_id': str(senior_id), 'status': 'no_pending_assignments', 'reassigned': 0}

    engine = MentorMatchingEngine()
    reassigned = 0

    for assignment in pending:
        query = assignment.query
        if query.status == 'RESOLVED':
            continue

        existing_ids = set(
            str(sid)
            for sid in query.assignments.values_list('senior_id', flat=True)
        )
        replacement_id = None
        for domain_id in (query.domain_ids or []):
            for candidate in engine.find_mentors(str(query.student_id), str(domain_id), priority=1, top_k=5):
                cid = str(candidate['senior_id'])
                if cid not in existing_ids and cid != str(overloaded.id):
                    if User.objects.filter(id=cid, role='SENIOR', availability=True, active_load__lt=MAX_SENIOR_LOAD).exists():
                        replacement_id = cid
                        break
            if replacement_id:
                break

        if not replacement_id:
            continue

        with transaction.atomic():
            assignment.status = 'SKIPPED'
            assignment.save(update_fields=['status'])
            SeniorQueryAssignment.objects.get_or_create(query=query, senior_id=replacement_id)
            if overloaded.active_load > 0:
                overloaded.active_load -= 1
                overloaded.save(update_fields=['active_load'])
            reassigned += 1

        push_to_user(replacement_id, {'type': 'new_assignment', 'query_id': str(query.id)})

    return {'senior_id': str(senior_id), 'status': 'completed', 'reassigned': reassigned}


@shared_task(queue='default')
def broadcast_cold_start(query_id: str, domain_id: str = '') -> dict:
    """
    Celery task: triggered when no mentor match is found.
    Notifies available seniors and creates pending assignments (bounded).
    """
    try:
        query = Query.objects.get(id=query_id)
    except Query.DoesNotExist:
        return {'query_id': str(query_id), 'status': 'not_found', 'notified_seniors': []}

    if query.status == 'RESOLVED':
        return {'query_id': str(query_id), 'status': 'already_resolved', 'notified_seniors': []}

    already_assigned = set(
        str(sid) for sid in query.assignments.values_list('senior_id', flat=True)
    )
    candidates = User.objects.filter(
        role='SENIOR',
        availability=True,
        active_load__lt=MAX_SENIOR_LOAD,
    ).exclude(id__in=already_assigned).order_by('active_load', '-trust_score')[:COLD_START_BROADCAST_LIMIT]

    notified = []
    for senior in candidates:
        SeniorQueryAssignment.objects.get_or_create(query=query, senior=senior)
        sid = str(senior.id)
        notified.append(sid)
        push_to_user(sid, {'type': 'new_assignment', 'query_id': str(query.id)})

    if notified:
        merged_seniors = list(dict.fromkeys([*(query.matched_seniors or []), *notified]))
        query.matched_seniors = merged_seniors
        query.save(update_fields=['matched_seniors'])

    logger.info('Cold-start broadcast for query %s notified %d seniors', query_id, len(notified))
    return {'query_id': str(query_id), 'status': 'broadcasted', 'notified_seniors': notified}
