from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.ai_services.embedding_generator import EmbeddingGenerator
from apps.auth_service.models import User
from apps.query_orchestrator.models import Query, SeniorQueryAssignment


@override_settings(
    DEBUG=True,
    LOCAL_DEMO_MODE=True,
    CELERY_TASK_ALWAYS_EAGER=True,
    GEMINI_API_KEY='',
    PINECONE_API_KEY='',
    CHANNEL_LAYERS={'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}},
)
class LocalDemoModeTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.student = User.objects.create_user(
            email='demo_stu@iitj.ac.in',
            name='Demo Student',
            password='Password123!',
            role='STUDENT',
            current_level='2nd Year',
        )
        self.senior = User.objects.create_user(
            email='demo_sen@iitj.ac.in',
            name='Demo Senior',
            password='Password123!',
            role='SENIOR',
            current_level='4th Year',
            availability=True,
            active_load=0,
        )

    def test_query_submit_without_redis_neo4j_pinecone_or_gemini(self):
        self.client.force_authenticate(user=self.student)
        with patch('apps.domain_management_service.graph_models.DomainNode.nodes.get', side_effect=RuntimeError('Neo4j offline')):
            resp = self.client.post(
                '/api/query/submit/',
                {
                    'student_id': str(self.student.id),
                    'domain_ids': ['dom-ml'],
                    'content': 'How should I start learning ML?',
                },
                format='json',
            )

        self.assertEqual(resp.status_code, 202)
        query_id = resp.data['query_id']
        # Never fakes AI answer when Gemini is absent
        self.assertEqual(resp.data['provisional_answer'], '')
        self.assertEqual(resp.data['follow_up_questions'], [])

        # Real DB query & SQLite-fallback senior assignment created without Redis
        query = Query.objects.get(id=query_id)
        self.assertEqual(query.rag_response, '')
        self.assertTrue(
            SeniorQueryAssignment.objects.filter(query=query, senior=self.senior, status='PENDING').exists()
        )

        # Senior can submit real advice without Redis/Gemini hanging
        self.client.force_authenticate(user=self.senior)
        resp_adv = self.client.post(
            f'/api/query/{query_id}/senior-response/',
            {
                'senior_id': str(self.senior.id),
                'advice_content': 'Start with linear algebra and scikit-learn.',
            },
            format='json',
        )
        self.assertEqual(resp_adv.status_code, 202)
        assignment = SeniorQueryAssignment.objects.get(query=query, senior=self.senior)
        self.assertEqual(assignment.status, 'RESPONDED')

        # Finalize without Gemini returns controlled 503 error (no fake synthesis)
        self.client.force_authenticate(user=self.student)
        resp_fin = self.client.post(
            f'/api/query/{query_id}/finalize/',
            {'student_id': str(self.student.id)},
            format='json',
        )
        self.assertEqual(resp_fin.status_code, 503)
        self.assertIn('GEMINI_API_KEY', resp_fin.data['detail'])

    def test_domain_add_returns_controlled_503_when_neo4j_unavailable(self):
        self.client.force_authenticate(user=self.student)
        with patch('apps.domain_management_service.views.UserNode.nodes.get', side_effect=RuntimeError('Neo4j offline')), \
             patch('apps.domain_management_service.views.UserNode.save', side_effect=RuntimeError('Neo4j offline')):
            resp = self.client.post(
                '/api/domains/add/',
                {'user_id': str(self.student.id), 'raw_interest_text': 'Machine Learning'},
                format='json',
            )
        self.assertEqual(resp.status_code, 503)
        self.assertIn('Graph database is unavailable', resp.data['detail'])

    def test_pinecone_unavailable_does_not_pretend_vector_success(self):
        gen = EmbeddingGenerator()
        self.assertFalse(gen.pinecone_available)
        self.assertFalse(gen.store('vec-1', [0.1] * 768, {'type': 'test'}))
        self.assertFalse(gen.store_batch([('vec-1', [0.1] * 768, {'type': 'test'})]))
        self.assertEqual(gen.query_similar([0.1] * 768, top_k=5), [])
