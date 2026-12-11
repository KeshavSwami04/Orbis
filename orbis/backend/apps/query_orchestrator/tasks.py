import logging
from datetime import timedelta

from celery import chain, group, shared_task
from django.core.cache import cache
from django.utils import timezone

from apps.ai_services.embedding_generator import EmbeddingGenerator
from apps.ai_services.exceptions import EmbeddingUnavailableError, GeminiUnavailableError
from apps.ai_services.llm_synthesizer import LLMSynthesizer
from apps.ai_services.rag_engine import RAGEngine
from apps.auth_service.models import User
from apps.mentor_matching_service.matching_engine import MentorMatchingEngine
from apps.query_orchestrator.models import Query, QueryCluster, SeniorQueryAssignment
from apps.realtime.utils import push_to_user

logger = logging.getLogger(__name__)


@shared_task(queue='embedding_queue')
def step1_embed(query_id):
    from apps.query_orchestrator.orchestrator import QueryOrchestrator

    query = Query.objects.select_related('cluster').get(id=query_id)
    embedding_gen = EmbeddingGenerator()
    try:
        vec = embedding_gen.generate_query_embedding(query.content)
    except EmbeddingUnavailableError as exc:
        logger.warning('Skipping embedding & clustering for query %s: %s', query_id, exc)
        return str(query_id)
    cache.set(f'qemb:{query_id}', vec, timeout=600)

    orchestrator = QueryOrchestrator()
    orchestrator._embedding_gen = embedding_gen
    similar_pending = orchestrator._find_similar_pending_query(
        vec,
        query.domain_ids,
        exclude_query_id=str(query.id),
    )

    primary_domain_id = query.domain_ids[0] if query.domain_ids else ''
    if similar_pending is not None:
        lead_query, similarity_score = similar_pending
        target_cluster = lead_query.cluster
        if target_cluster is None:
            target_cluster = QueryCluster.objects.create(
                representative_content=lead_query.content,
                domain_ids=lead_query.domain_ids,
                status=lead_query.status,
            )
            lead_query.cluster = target_cluster
            lead_query.is_cluster_lead = True
            lead_query.save(update_fields=['cluster', 'is_cluster_lead'])

        existing_domains = {str(d) for d in (target_cluster.domain_ids or [])}
        merged_domains = list(existing_domains | {str(d) for d in (query.domain_ids or [])})
        if set(merged_domains) != existing_domains:
            target_cluster.domain_ids = merged_domains
            target_cluster.save(update_fields=['domain_ids'])

        old_cluster = query.cluster
        query.cluster = target_cluster
        query.is_cluster_lead = False
        query.rag_response = lead_query.rag_response
        query.follow_up_questions = lead_query.follow_up_questions
        query.matched_seniors = lead_query.matched_seniors
        query.status = lead_query.status
        query.save(update_fields=[
            'cluster', 'is_cluster_lead', 'rag_response',
            'follow_up_questions', 'matched_seniors', 'status',
        ])

        if old_cluster and old_cluster.id != target_cluster.id and not old_cluster.queries.exists():
            old_cluster.delete()

        embedding_gen.store(str(query.id), vec, {
            'domain_ids': [str(d) for d in query.domain_ids],
            'domain_id': str(primary_domain_id),
            'query_text': query.content,
            'type': 'pending_query',
            'status': query.status,
            'cluster_id': str(target_cluster.id),
        })

        if query.rag_response:
            push_to_user(str(query.student_id), {
                'type': 'provisional_ready',
                'query_id': str(query.id),
                'answer': query.rag_response,
                'followups': query.follow_up_questions,
            })

        logger.info(
            'Async query %s attached to existing cluster %s (lead=%s, score=%.3f)',
            query.id, target_cluster.id, lead_query.id, similarity_score,
        )
        return str(query_id)

    embedding_gen.store(str(query.id), vec, {
        'domain_ids': [str(d) for d in query.domain_ids],
        'domain_id': str(primary_domain_id),
        'query_text': query.content,
        'type': 'pending_query',
        'status': query.status,
        'cluster_id': str(query.cluster_id) if query.cluster_id else '',
    })
    return str(query_id)


@shared_task(queue='llm_queue', rate_limit='20/m')
def step2_provisional_and_followups(query_id):
    query = Query.objects.get(id=query_id)
    if not query.is_cluster_lead:
        logger.info('Skipping LLM provisional generation for clustered child query %s', query_id)
        return str(query_id)

    vec = cache.get(f'qemb:{query_id}')
    if vec is None:
        try:
            vec = EmbeddingGenerator().generate_query_embedding(query.content)
        except EmbeddingUnavailableError as exc:
            logger.warning('Embedding unavailable in step2 for query %s: %s', query_id, exc)
            vec = None

    rag = RAGEngine()
    similar_cases = []
    if vec is not None:
        seen_ids = set()
        for domain_id in query.domain_ids:
            for case in rag.retrieve_similar_cases(vec, domain_id):
                case_id = case.get('id') or case.get('query_text', '')
                if case_id and case_id not in seen_ids:
                    seen_ids.add(case_id)
                    similar_cases.append(case)

    primary_domain_id = query.domain_ids[0] if query.domain_ids else ''
    try:
        result = LLMSynthesizer().generate_provisional_and_followups(
            query.content,
            primary_domain_id,
            similar_cases=similar_cases,
            past_senior_responses=rag.retrieve_past_senior_responses(
                query.content,
                query.domain_ids,
                top_k=5,
            ),
        )
    except GeminiUnavailableError as exc:
        logger.warning('Skipping provisional AI generation for query %s: %s', query_id, exc)
        return str(query_id)

    query.rag_response = result.get('answer', '')
    query.follow_up_questions = result.get('followups', [])
    query.status = 'IN_PROGRESS'
    query.save(update_fields=['rag_response', 'follow_up_questions', 'status'])
    cache.set(f'qstatus:{query_id}', {
        'status': query.status,
        'provisional_answer': query.rag_response,
        'follow_up_questions': query.follow_up_questions,
    }, timeout=60)
    push_to_user(str(query.student_id), {
        'type': 'provisional_ready',
        'query_id': str(query_id),
        'answer': query.rag_response,
        'followups': query.follow_up_questions,
    })
    return str(query_id)


@shared_task(queue='default')
def step3_match_mentors(query_id):
    from apps.query_orchestrator.orchestrator import QueryOrchestrator

    query = Query.objects.get(id=query_id)
    if not query.is_cluster_lead:
        logger.info('Skipping mentor matching for clustered child query %s', query_id)
        return query.matched_seniors or []

    engine = MentorMatchingEngine()
    matched_senior_ids = []
    for domain_id in query.domain_ids:
        for mentor in engine.find_mentors(str(query.student_id), str(domain_id), priority=1, top_k=5):
            senior_id = str(mentor['senior_id'])
            if senior_id not in matched_senior_ids:
                matched_senior_ids.append(senior_id)

    for senior_id in QueryOrchestrator._get_connected_seniors_for_domains(
        str(query.student_id), query.domain_ids
    ):
        if senior_id not in matched_senior_ids:
            matched_senior_ids.append(senior_id)

    existing_seniors = {
        str(senior_id)
        for senior_id in User.objects.filter(
            id__in=matched_senior_ids,
            role='SENIOR',
        ).values_list('id', flat=True)
    }
    for senior_id in matched_senior_ids:
        if senior_id in existing_seniors:
            SeniorQueryAssignment.objects.get_or_create(query=query, senior_id=senior_id)

    query.matched_seniors = matched_senior_ids
    query.save(update_fields=['matched_seniors'])
    for senior_id in matched_senior_ids:
        push_to_user(senior_id, {'type': 'new_assignment', 'query_id': str(query.id)})
    return matched_senior_ids


@shared_task(queue='llm_queue', rate_limit='20/m')
def process_senior_advice(assignment_id):
    assignment = SeniorQueryAssignment.objects.select_related('query', 'senior').get(id=assignment_id)
    query = assignment.query
    from apps.query_orchestrator.orchestrator import QueryOrchestrator

    orchestrator = QueryOrchestrator()
    context = f'Student Q: {query.content}\nSenior A: {assignment.advice_content}'
    historical_followups = []
    try:
        vec = orchestrator.embedding_gen.generate_query_embedding(query.content)
        for domain_id in query.domain_ids:
            historical_followups.extend([
                c['query_text']
                for c in orchestrator.rag_engine.retrieve_similar_cases(vec, domain_id)
                if c.get('type') == 'resolved_followup'
            ])
    except EmbeddingUnavailableError as exc:
        logger.warning('Skipping historical FAQ retrieval for assignment %s: %s', assignment_id, exc)
    try:
        predicted_faqs = orchestrator.synthesizer.generate_followup_questions(
            context,
            str(query.domain_ids[0]) if query.domain_ids else '',
            historical_followups=historical_followups,
        )
    except GeminiUnavailableError as exc:
        logger.warning('Skipping FAQ prediction for assignment %s: %s', assignment_id, exc)
        predicted_faqs = []
    query.follow_up_questions = predicted_faqs
    query.save(update_fields=['follow_up_questions'])
    push_to_user(str(assignment.senior_id), {
        'type': 'senior_faqs_ready',
        'query_id': str(query.id),
        'predicted_faqs': predicted_faqs,
    })
    return predicted_faqs


@shared_task(queue='default')
def finalize_query_async(query_id, triggered_by='ALL_RESPONDED'):
    from apps.query_orchestrator.orchestrator import QueryOrchestrator

    result = QueryOrchestrator().finalize_query(str(query_id), triggered_by=triggered_by)
    try:
        query = Query.objects.get(id=query_id)
        push_to_user(str(query.student_id), {
            'type': 'query_resolved',
            'query_id': str(query_id),
            'final_answer': result.get('final_answer'),
        })
    except Query.DoesNotExist:
        pass
    return result


@shared_task(queue='default')
def check_expired_query_deadlines():
    from apps.query_orchestrator.orchestrator import QueryOrchestrator

    finalized_ids = QueryOrchestrator().check_and_finalize_expired_queries()
    for qid in finalized_ids:
        try:
            query = Query.objects.get(id=qid)
            push_to_user(str(query.student_id), {
                'type': 'query_resolved',
                'query_id': str(query.id),
                'final_answer': query.final_response,
            })
        except Query.DoesNotExist:
            pass
    return finalized_ids


@shared_task(queue='default')
def sync_active_load_to_neo4j(senior_id, new_load):
    from apps.domain_management_service.graph_models import UserNode

    user_node = UserNode.nodes.get(uid=str(senior_id))
    user_node.active_load = int(new_load)
    user_node.save()


def create_pending_query(student_id: str, domain_ids: list[str], content: str) -> Query:
    cluster = QueryCluster.objects.create(
        representative_content=content,
        domain_ids=domain_ids,
        status='PENDING',
    )
    now = timezone.now()
    return Query.objects.create(
        student_id=student_id,
        domain_ids=domain_ids,
        content=content,
        status='PENDING',
        cluster=cluster,
        is_cluster_lead=True,
        response_deadline=now + timedelta(hours=24),
    )


def dispatch_pipeline(query_id):
    from django.conf import settings

    if getattr(settings, 'LOCAL_DEMO_MODE', False) and getattr(settings, 'CELERY_TASK_ALWAYS_EAGER', False):
        qid = str(query_id)
        step1_embed(qid)
        step2_provisional_and_followups(qid)
        step3_match_mentors(qid)
        return None

    return chain(
        step1_embed.s(str(query_id)),
        group(
            step2_provisional_and_followups.s(),
            step3_match_mentors.s(),
        ),
    ).apply_async()
