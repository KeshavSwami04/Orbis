import asyncio
import uuid
from unittest.mock import MagicMock, patch

from channels.testing import WebsocketCommunicator
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.ai_services.exceptions import GeminiUnavailableError
from apps.ai_services.llm_synthesizer import LLMSynthesizer
from apps.ai_services.rag_engine import RAGEngine
from apps.auth_service.models import Achievement, User
from apps.direct_messaging_service.models import ChatRequest
from apps.query_orchestrator.models import Query, SeniorQueryAssignment
from apps.query_orchestrator.orchestrator import QueryOrchestrator
from beacon.asgi import application


class ModelIndexTests(TestCase):
    def test_user_has_no_invalid_achievement_index(self):
        user_index_fields = [tuple(idx.fields) for idx in User._meta.indexes]
        self.assertNotIn(('user', 'verified'), user_index_fields)

    def test_achievement_has_user_verified_index(self):
        ach_indexes = {idx.name: tuple(idx.fields) for idx in Achievement._meta.indexes}
        self.assertEqual(ach_indexes.get('auth_servic_user_id_2c94a2_idx'), ('user', 'verified'))


class AuthorizationAndIDORTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.student_a = User.objects.create_user(
            email='student_a@iitj.ac.in',
            name='Student A',
            password='Password123!',
            role='STUDENT',
        )
        self.student_b = User.objects.create_user(
            email='student_b@iitj.ac.in',
            name='Student B',
            password='Password123!',
            role='STUDENT',
        )
        self.assigned_senior = User.objects.create_user(
            email='senior_a@iitj.ac.in',
            name='Senior A',
            password='Password123!',
            role='SENIOR',
        )
        self.unassigned_senior = User.objects.create_user(
            email='senior_b@iitj.ac.in',
            name='Senior B',
            password='Password123!',
            role='SENIOR',
        )
        self.query_a = Query.objects.create(
            student=self.student_a,
            domain_ids=['dom-1'],
            content='How should I prepare for ML interviews?',
            status='IN_PROGRESS',
        )
        SeniorQueryAssignment.objects.create(
            query=self.query_a,
            senior=self.assigned_senior,
            status='PENDING',
        )

    def test_student_cannot_access_another_students_query_status(self):
        self.client.force_authenticate(user=self.student_b)
        resp = self.client.get(f'/api/query/{self.query_a.id}/status/')
        self.assertEqual(resp.status_code, 403)

    def test_student_cannot_list_another_students_queries(self):
        self.client.force_authenticate(user=self.student_b)
        resp = self.client.get(f'/api/query/student/{self.student_a.id}/')
        self.assertEqual(resp.status_code, 403)

    def test_student_cannot_spoof_student_id_on_submit(self):
        self.client.force_authenticate(user=self.student_b)
        resp = self.client.post(
            '/api/query/submit/',
            {
                'student_id': str(self.student_a.id),
                'domain_ids': ['dom-1'],
                'content': 'Spoofed submit',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 403)

    def test_student_cannot_rate_another_students_query(self):
        self.query_a.status = 'RESOLVED'
        self.query_a.is_resolved = True
        self.query_a.save()

        self.client.force_authenticate(user=self.student_b)
        resp = self.client.post(
            f'/api/query/{self.query_a.id}/rate/',
            {'student_id': str(self.student_a.id), 'rating': 5},
            format='json',
        )
        self.assertEqual(resp.status_code, 403)

    def test_senior_cannot_access_unassigned_query(self):
        self.client.force_authenticate(user=self.unassigned_senior)
        resp = self.client.get(f'/api/query/{self.query_a.id}/status/')
        self.assertEqual(resp.status_code, 403)

    def test_senior_cannot_respond_to_unassigned_query(self):
        self.client.force_authenticate(user=self.unassigned_senior)
        resp = self.client.post(
            f'/api/query/{self.query_a.id}/senior-response/',
            {
                'senior_id': str(self.unassigned_senior.id),
                'advice_content': 'Unauthorized advice',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 403)

    def test_senior_cannot_view_another_seniors_pending_inbox(self):
        self.client.force_authenticate(user=self.unassigned_senior)
        resp = self.client.get(f'/api/query/pending/senior/{self.assigned_senior.id}/')
        self.assertEqual(resp.status_code, 403)

    def test_assigned_senior_can_view_own_pending_inbox(self):
        self.client.force_authenticate(user=self.assigned_senior)
        resp = self.client.get(f'/api/query/pending/senior/{self.assigned_senior.id}/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(resp.data['results']), 1)

    def test_student_cannot_impersonate_another_in_mentor_matching_or_domains(self):
        self.client.force_authenticate(user=self.student_b)

        resp_find = self.client.post(
            '/api/mentor-matching/find/',
            {'student_id': str(self.student_a.id), 'domain_id': 'dom-1'},
            format='json',
        )
        self.assertEqual(resp_find.status_code, 403)

        resp_domain = self.client.post(
            '/api/domains/add/',
            {'user_id': str(self.student_a.id), 'raw_interest_text': 'Machine Learning'},
            format='json',
        )
        self.assertEqual(resp_domain.status_code, 403)

        resp_list = self.client.get(f'/api/domains/user/{self.student_a.id}/')
        self.assertEqual(resp_list.status_code, 403)

    def test_dm_rejects_impersonated_student_and_sender(self):
        self.client.force_authenticate(user=self.student_b)
        resp_init = self.client.post(
            '/api/dm/initiate/',
            {
                'student_id': str(self.student_a.id),
                'senior_id': str(self.assigned_senior.id),
            },
            format='json',
        )
        self.assertEqual(resp_init.status_code, 403)

        chat = ChatRequest.objects.create(
            student=self.student_a,
            senior=self.assigned_senior,
            status='ACCEPTED',
        )
        self.client.force_authenticate(user=self.student_a)
        resp_msg = self.client.post(
            f'/api/dm/requests/{chat.id}/messages/',
            {'sender_id': str(self.assigned_senior.id), 'content': 'Spoofed'},
            format='json',
        )
        self.assertEqual(resp_msg.status_code, 403)


@override_settings(INTERNAL_SECRET='test-internal-secret-value')
class InternalEndpointSecurityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.student = User.objects.create_user(
            email='int_student@iitj.ac.in',
            name='Int Student',
            password='Password123!',
            role='STUDENT',
        )
        self.senior = User.objects.create_user(
            email='int_senior@iitj.ac.in',
            name='Int Senior',
            password='Password123!',
            role='SENIOR',
        )

    def test_normal_user_cannot_modify_trust_score(self):
        student_token = str(AccessToken.for_user(self.student))
        resp_jwt = self.client.post(
            '/internal/trust-score/update-feedback/',
            {'senior_id': str(self.senior.id), 'student_feedback_score': 100.0},
            format='json',
            HTTP_AUTHORIZATION=f'Bearer {student_token}',
        )
        self.assertEqual(resp_jwt.status_code, 401)

        self.client.force_authenticate(user=self.student)
        resp_forced = self.client.post(
            '/internal/trust-score/update-feedback/',
            {'senior_id': str(self.senior.id), 'student_feedback_score': 100.0},
            format='json',
        )
        self.assertIn(resp_forced.status_code, (401, 403))

    def test_internal_endpoints_reject_missing_or_wrong_secret(self):
        endpoints = [
            ('get', f'/internal/users/{self.senior.id}/', None),
            ('post', '/internal/trust-score/recalculate/', {'senior_id': str(self.senior.id)}),
            ('post', '/api/internal/mentor-matching/find/', {'student_id': str(self.student.id), 'domain_id': 'd1'}),
            ('get', f'/api/domains/internal/user/{self.student.id}/', None),
        ]
        for method, path, body in endpoints:
            resp = getattr(self.client, method)(path, body, format='json')
            self.assertEqual(resp.status_code, 401, msg=f'{path} accepted missing secret')

            resp_bad = getattr(self.client, method)(
                path,
                body,
                format='json',
                HTTP_X_INTERNAL_SECRET='wrong-secret',
            )
            self.assertEqual(resp_bad.status_code, 401, msg=f'{path} accepted wrong secret')

    @override_settings(INTERNAL_SECRET='')
    def test_internal_endpoint_fails_closed_when_secret_unconfigured(self):
        resp = self.client.post(
            '/internal/trust-score/recalculate/',
            {'senior_id': str(self.senior.id)},
            format='json',
            HTTP_X_INTERNAL_SECRET='',
        )
        self.assertEqual(resp.status_code, 401)

    def test_internal_trust_recalculate_accepts_valid_secret(self):
        with patch('apps.trust_score_service.calculator.TrustScoreCalculator._mirror_to_neo4j'):
            resp = self.client.post(
                '/internal/trust-score/recalculate/',
                {'senior_id': str(self.senior.id)},
                format='json',
                HTTP_X_INTERNAL_SECRET='test-internal-secret-value',
            )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(str(resp.data['senior_id']), str(self.senior.id))


@override_settings(
    CHANNEL_LAYERS={'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}}
)
class WebSocketSecurityTests(TransactionTestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(
            email='ws_a@iitj.ac.in',
            name='WS User A',
            password='Password123!',
            role='STUDENT',
        )
        self.user_b = User.objects.create_user(
            email='ws_b@iitj.ac.in',
            name='WS User B',
            password='Password123!',
            role='STUDENT',
        )

    def test_websocket_rejects_unauthenticated_and_mismatched_user(self):
        async def run_checks():
            # Unauthenticated connection rejected
            anon_comm = WebsocketCommunicator(application, f'/ws/live/{self.user_a.id}/')
            connected, close_code = await anon_comm.connect()
            self.assertFalse(connected)
            self.assertEqual(close_code, 4401)

            # Authenticated as user_b trying to subscribe to user_a channel
            token_b = str(AccessToken.for_user(self.user_b))
            mismatch_comm = WebsocketCommunicator(
                application,
                f'/ws/live/{self.user_a.id}/?token={token_b}',
            )
            connected, close_code = await mismatch_comm.connect()
            self.assertFalse(connected)
            self.assertEqual(close_code, 4403)

            # Matching user_a accepted
            token_a = str(AccessToken.for_user(self.user_a))
            ok_comm = WebsocketCommunicator(
                application,
                f'/ws/live/{self.user_a.id}/?token={token_a}',
            )
            connected, _ = await ok_comm.connect()
            self.assertTrue(connected)
            await ok_comm.disconnect()

        asyncio.run(run_checks())


@override_settings(GEMINI_API_KEY='')
class GeminiLazyInitAndSchedulerTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.student = User.objects.create_user(
            email='gem_student@iitj.ac.in',
            name='Gem Student',
            password='Password123!',
            role='STUDENT',
        )
        self.query = Query.objects.create(
            student=self.student,
            domain_ids=['dom-1'],
            content='Test query without Gemini key',
            status='PENDING',
        )

    def test_readonly_endpoints_and_orchestrator_do_not_crash_without_gemini_key(self):
        orchestrator = QueryOrchestrator()
        rag = RAGEngine()
        synth = LLMSynthesizer()
        self.assertIsNotNone(orchestrator)
        self.assertIsNotNone(rag)
        self.assertIsNotNone(synth)

        self.client.force_authenticate(user=self.student)
        resp = self.client.get(f'/api/query/{self.query.id}/response-status/')
        self.assertEqual(resp.status_code, 200)

        with self.assertRaises(GeminiUnavailableError):
            rag.generate_provisional_response('Q', [], [])

        with self.assertRaises(GeminiUnavailableError):
            synth.synthesize('Q', [{'content': 'A', 'senior_id': '1', 'trust_score': 50, 'similarity_score': 0.8}])

    def test_scheduler_status_returns_valid_json(self):
        self.client.force_authenticate(user=self.student)
        with patch('celery.current_app.control.inspect', return_value=MagicMock(active=lambda: {})):
            resp = self.client.get('/api/scheduler/status/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['status'], 'ok')
        self.assertIn('pending_redistributions', resp.data)

    def test_scheduler_tasks_cold_start_and_redistribute(self):
        from apps.adaptive_scheduler_service.tasks import broadcast_cold_start, redistribute_tasks

        overloaded = User.objects.create_user(
            email='sched_over@iitj.ac.in',
            name='Overloaded Senior',
            password='Password123!',
            role='SENIOR',
            active_load=10,
        )
        available = User.objects.create_user(
            email='sched_avail@iitj.ac.in',
            name='Available Senior',
            password='Password123!',
            role='SENIOR',
            active_load=1,
        )
        assignment = SeniorQueryAssignment.objects.create(
            query=self.query,
            senior=overloaded,
            status='PENDING',
        )

        with patch('apps.adaptive_scheduler_service.tasks.push_to_user'), \
             patch('apps.adaptive_scheduler_service.tasks.MentorMatchingEngine.find_mentors', return_value=[{'senior_id': str(available.id)}]):
            redist_result = redistribute_tasks(str(overloaded.id))
            self.assertEqual(redist_result['status'], 'completed')
            self.assertEqual(redist_result['reassigned'], 1)
            assignment.refresh_from_db()
            self.assertEqual(assignment.status, 'SKIPPED')
            self.assertTrue(SeniorQueryAssignment.objects.filter(query=self.query, senior=available).exists())

        cold_query = Query.objects.create(
            student=self.student,
            domain_ids=['dom-2'],
            content='Cold start query',
            status='PENDING',
        )
        with patch('apps.adaptive_scheduler_service.tasks.push_to_user'):
            cold_result = broadcast_cold_start(str(cold_query.id), 'dom-2')
            self.assertEqual(cold_result['status'], 'broadcasted')
            self.assertIn(str(available.id), cold_result['notified_seniors'])
