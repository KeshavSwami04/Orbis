import logging
import re

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from apps.auth_service.models import User
from apps.core.cache import cache_get_or_set, invalidate_domains
from apps.core.internal_auth import InternalServiceAuthentication, IsInternalService
from .graph_models import UserNode, DomainNode, InterestedIn, ExperiencedIn
from .serializers import (
    AddDomainRequestSerializer,
    DomainLinkResponseSerializer,
    DomainNodeSerializer,
)

logger = logging.getLogger(__name__)

# Cosine similarity threshold for domain deduplication
SIMILARITY_THRESHOLD = 0.85

# ── Common abbreviation / alias map for domain dedup ──
DOMAIN_ALIASES = {
    'ml': 'machine learning',
    'dl': 'deep learning',
    'nlp': 'natural language processing',
    'cv': 'computer vision',
    'dsa': 'data structures & algorithms',
    'ds&a': 'data structures & algorithms',
    'devops': 'devops & ci/cd',
    'ci/cd': 'devops & ci/cd',
    'web dev': 'web development',
    'webdev': 'web development',
    'mobile dev': 'mobile app development',
    'blockchain': 'blockchain & web3',
    'web3': 'blockchain & web3',
    'cp': 'competitive programming',
}


def _normalize_domain_name(raw: str) -> str:
    """Collapse whitespace, strip, lowercase for comparison."""
    return re.sub(r'\s+', ' ', raw.strip()).lower()


def find_existing_domain(raw_text: str) -> 'DomainNode | None':
    """
    Try to find an existing DomainNode that matches *raw_text*.
    Search order:
      1. Case-insensitive exact match  (neomodel __iexact  →  Cypher toLower)
      2. Alias / abbreviation lookup
      3. Case-insensitive substring match (both directions)
    Returns the best DomainNode or None.
    """
    norm = _normalize_domain_name(raw_text)
    if not norm:
        return None

    # 1. Case-insensitive exact match via Cypher
    from neomodel import db
    results, _ = db.cypher_query(
        "MATCH (d:DomainNode) WHERE toLower(d.name) = $name RETURN d",
        {'name': norm},
        resolve_objects=True,
    )
    if results:
        return results[0][0]

    # 2. Check alias map
    canonical = DOMAIN_ALIASES.get(norm)
    if canonical:
        results2, _ = db.cypher_query(
            "MATCH (d:DomainNode) WHERE toLower(d.name) = $name RETURN d",
            {'name': canonical},
            resolve_objects=True,
        )
        if results2:
            return results2[0][0]

    # 3. Substring containment (match "cloud" → "Cloud Computing", etc.)
    #    Only if the input is >= 4 chars to avoid false positives
    if len(norm) >= 4:
        results3, _ = db.cypher_query(
            "MATCH (d:DomainNode) WHERE toLower(d.name) CONTAINS $name "
            "OR $name CONTAINS toLower(d.name) RETURN d LIMIT 1",
            {'name': norm},
            resolve_objects=True,
        )
        if results3:
            return results3[0][0]

    return None


class AddDomainView(APIView):
    """
    POST /api/domains/add/
    Input:  { user_id?, raw_interest_text }
    Output: DomainLinkResponse
    Calls:  ai_services — POST /internal/embeddings/generate/
            Neo4j — cosine similarity check, create/link DomainNode
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = AddDomainRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        requested_user_id = payload.get('user_id')
        is_staff = bool(getattr(request.user, 'is_staff', False))
        if requested_user_id and str(requested_user_id) != str(request.user.id) and not is_staff:
            return Response({'detail': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)

        user_id = str(requested_user_id) if (requested_user_id and is_staff) else str(request.user.id)
        raw_text = payload['raw_interest_text']
        priority = payload.get('priority', 1)
        current_level = payload.get('current_level', 'beginner')
        experience_level = payload.get('experience_level', 'intermediate')
        years_of_involvement = payload.get('years_of_involvement', 0)

        # ── 1. Validate user exists in PostgreSQL ──
        try:
            user = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return Response(
                {'detail': 'User not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        # ── 2–6. Neo4j graph operations ──
        try:
            user_node = self._ensure_user_node(user)

            # ── 3. Generate embedding via ai_services ──
            embedding = self._generate_embedding(raw_text)

            # ── 4. Search for similar existing domains ──
            domain_node = None

            # 4a. Pinecone semantic similarity (if available)
            if embedding:
                similar = self._query_similar_domains(embedding)
                if similar:
                    best_match = similar[0]
                    if best_match['score'] >= SIMILARITY_THRESHOLD:
                        try:
                            domain_node = DomainNode.nodes.get(uid=best_match['metadata'].get('domain_id', ''))
                            domain_node.popularity_score = (domain_node.popularity_score or 0) + 1
                            domain_node.save()
                        except DomainNode.DoesNotExist:
                            domain_node = None

            # 4b. Robust Neo4j name-based dedup (case-insensitive + alias + substring)
            if domain_node is None:
                try:
                    existing = find_existing_domain(raw_text)
                    if existing:
                        domain_node = existing
                        domain_node.popularity_score = (domain_node.popularity_score or 0) + 1
                        domain_node.save()
                        logger.info('Reusing existing domain: %s (uid=%s)', domain_node.name, domain_node.uid)
                except Exception as dedup_exc:
                    logger.warning('Domain dedup lookup failed: %s', dedup_exc)

            # ── 5. Create new DomainNode if no match found ──
            if domain_node is None:
                domain_node = DomainNode(
                    name=raw_text.strip().title(),
                    type=self._infer_domain_type(raw_text),
                    popularity_score=1.0,
                ).save()

                # Store embedding in Pinecone
                if embedding:
                    self._store_embedding(
                        vector_id=domain_node.uid,
                        embedding=embedding,
                        metadata={
                            'domain_name': domain_node.name,
                            'type': domain_node.type,
                            'domain_id': domain_node.uid,
                        },
                    )
                    domain_node.embedding_ref = domain_node.uid
                    domain_node.save()
            invalidate_domains()

            # ── 6. Create relationship edge based on role ──
            if user.role == 'STUDENT':
                if not user_node.interested_in.is_connected(domain_node):
                    user_node.interested_in.connect(
                        domain_node,
                        {'priority': priority, 'current_level': current_level},
                    )
                else:
                    # Update existing relationship properties
                    rel = user_node.interested_in.relationship(domain_node)
                    rel.priority = priority
                    rel.current_level = current_level
                    rel.save()
            elif user.role == 'SENIOR':
                if not user_node.experienced_in.is_connected(domain_node):
                    user_node.experienced_in.connect(
                        domain_node,
                        {'experience_level': experience_level, 'years_of_involvement': years_of_involvement},
                    )
                else:
                    rel = user_node.experienced_in.relationship(domain_node)
                    rel.experience_level = experience_level
                    rel.years_of_involvement = years_of_involvement
                    rel.save()

        except Exception as neo4j_exc:
            logger.error('Neo4j operation failed in AddDomainView: %s', neo4j_exc)
            return Response(
                {
                    'detail': 'Graph database is unavailable. Please ensure Neo4j is running and try again.',
                    'error': str(neo4j_exc),
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        # ── 7. Build and return response ──
        response_data = {
            'domain_id': domain_node.uid,
            'name': domain_node.name,
            'type': domain_node.type,
            'priority': priority,
            'current_level': current_level,
            'embedding_ref': domain_node.embedding_ref or '',
            'popularity_score': domain_node.popularity_score or 0.0,
        }
        response_serializer = DomainLinkResponseSerializer(data=response_data)
        response_serializer.is_valid(raise_exception=True)
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)

    @staticmethod
    def _ensure_user_node(user: User) -> UserNode:
        """Ensure user has a corresponding Neo4j node. Create if missing."""
        try:
            return UserNode.nodes.get(uid=str(user.id))
        except UserNode.DoesNotExist:
            return UserNode(
                uid=str(user.id),
                role=user.role,
                availability=user.availability,
                trust_score=user.trust_score,
                current_level=user.current_level,
                active_load=user.active_load,
                name=user.name,
            ).save()

    @staticmethod
    def _generate_embedding(text: str) -> list:
        """Call EmbeddingGenerator. Returns empty list on failure."""
        try:
            from apps.ai_services.embedding_generator import EmbeddingGenerator
            generator = EmbeddingGenerator()
            return generator.generate(text)
        except Exception as exc:
            logger.warning('Embedding generation failed: %s', exc)
            return []

    @staticmethod
    def _query_similar_domains(embedding: list) -> list:
        """Query Pinecone for similar domain embeddings."""
        try:
            from apps.ai_services.embedding_generator import EmbeddingGenerator
            generator = EmbeddingGenerator()
            return generator.query_similar(embedding, top_k=5)
        except Exception as exc:
            logger.warning('Similar domain query failed: %s', exc)
            return []

    @staticmethod
    def _store_embedding(vector_id: str, embedding: list, metadata: dict) -> bool:
        """Store embedding in Pinecone."""
        try:
            from apps.ai_services.embedding_generator import EmbeddingGenerator
            generator = EmbeddingGenerator()
            return generator.store(vector_id, embedding, metadata)
        except Exception as exc:
            logger.warning('Embedding storage failed: %s', exc)
            return False

    @staticmethod
    def _infer_domain_type(text: str) -> str:
        """Simple heuristic to infer domain type from text."""
        text_lower = text.lower()
        academic_keywords = {'math', 'science', 'physics', 'chemistry', 'biology', 'engineering',
                             'computer', 'programming', 'algorithm', 'data', 'machine learning',
                             'ai', 'artificial intelligence', 'statistics', 'calculus'}
        professional_keywords = {'business', 'management', 'marketing', 'finance', 'consulting',
                                 'leadership', 'entrepreneurship', 'startup', 'product'}
        creative_keywords = {'design', 'art', 'music', 'writing', 'photography', 'film',
                             'animation', 'creative', 'graphic'}

        for keyword in academic_keywords:
            if keyword in text_lower:
                return 'academic'
        for keyword in professional_keywords:
            if keyword in text_lower:
                return 'professional'
        for keyword in creative_keywords:
            if keyword in text_lower:
                return 'creative'
        return 'general'


def _build_user_domains_response(user_id):
    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return Response(
            {'detail': 'User not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    try:
        user_node = UserNode.nodes.get(uid=str(user_id))
    except UserNode.DoesNotExist:
        return Response([], status=status.HTTP_200_OK)
    except Exception as neo4j_exc:
        logger.warning('Neo4j unavailable in UserDomainsView.get: %s', neo4j_exc)
        return Response([], status=status.HTTP_200_OK)

    domains = []
    if user.role == 'STUDENT':
        for domain in user_node.interested_in.all():
            rel = user_node.interested_in.relationship(domain)
            domains.append({
                'domain_id': domain.uid,
                'name': domain.name,
                'type': domain.type,
                'priority': rel.priority,
                'current_level': rel.current_level,
                'embedding_ref': domain.embedding_ref or '',
                'popularity_score': domain.popularity_score or 0.0,
            })
    elif user.role == 'SENIOR':
        for domain in user_node.experienced_in.all():
            rel = user_node.experienced_in.relationship(domain)
            domains.append({
                'domain_id': domain.uid,
                'name': domain.name,
                'type': domain.type,
                'priority': 0,  # Seniors don't have priority
                'current_level': rel.experience_level,
                'embedding_ref': domain.embedding_ref or '',
                'popularity_score': domain.popularity_score or 0.0,
            })

    serializer = DomainLinkResponseSerializer(data=domains, many=True)
    serializer.is_valid(raise_exception=True)
    return Response(serializer.data, status=status.HTTP_200_OK)


class UserDomainsView(APIView):
    """
    GET /api/domains/user/<user_id>/
    Output: list of DomainLinkResponse
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, user_id):
        if str(request.user.id) != str(user_id) and not bool(getattr(request.user, 'is_staff', False)):
            return Response({'detail': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)
        return _build_user_domains_response(user_id)


class AllDomainsView(APIView):
    """
    GET /api/domains/all/
    Output: list of all DomainNode records
    """

    def get(self, request):
        def build_domains():
            try:
                all_domains = DomainNode.nodes.all()
            except Exception as neo4j_exc:
                logger.warning('Neo4j unavailable in AllDomainsView.get: %s', neo4j_exc)
                return []

            return [
                {
                    'uid': d.uid,
                    'name': d.name,
                    'type': d.type,
                    'embedding_ref': d.embedding_ref or '',
                    'popularity_score': d.popularity_score or 0.0,
                }
                for d in all_domains
            ]

        data, _ = cache_get_or_set('domains:all', build_domains, ttl=1800)
        serializer = DomainNodeSerializer(data=data, many=True)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


# ──────────────────── Internal Views ────────────────────


class InternalUserDomainsView(APIView):
    """
    GET /api/domains/internal/user/<user_id>/
    Returns: list of DomainLinkResponse dicts
    Used by other modules internally.
    """
    authentication_classes = [InternalServiceAuthentication]
    permission_classes = [IsInternalService]

    def get(self, request, user_id):
        return _build_user_domains_response(user_id)


class InternalDomainDetailView(APIView):
    """
    GET /api/domains/internal/<domain_id>/
    Returns: DomainNode dict
    Used by other modules internally.
    """
    authentication_classes = [InternalServiceAuthentication]
    permission_classes = [IsInternalService]

    def get(self, request, domain_id):
        try:
            domain = DomainNode.nodes.get(uid=str(domain_id))
        except DomainNode.DoesNotExist:
            return Response(
                {'detail': 'Domain not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        except Exception as neo4j_exc:
            logger.warning('Neo4j unavailable in InternalDomainDetailView.get: %s', neo4j_exc)
            return Response(
                {'detail': 'Graph database unavailable.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        data = {
            'uid': domain.uid,
            'name': domain.name,
            'type': domain.type,
            'embedding_ref': domain.embedding_ref or '',
            'popularity_score': domain.popularity_score or 0.0,
        }
        serializer = DomainNodeSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.data, status=status.HTTP_200_OK)
