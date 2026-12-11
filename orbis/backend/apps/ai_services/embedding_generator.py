import logging

from django.conf import settings
from sentence_transformers import SentenceTransformer

from apps.ai_services.exceptions import EmbeddingUnavailableError

logger = logging.getLogger(__name__)

# ── Module-level singleton so the model is loaded only once ──
_model = None


def _load_model():
    global _model
    if _model is None:
        if getattr(settings, 'LOCAL_DEMO_MODE', False) and not (getattr(settings, 'PINECONE_API_KEY', '') or '').strip():
            raise EmbeddingUnavailableError(
                'Development-only mode without PINECONE_API_KEY: skipping local embedding model download/load.'
            )
        try:
            _model = SentenceTransformer('intfloat/e5-base-v2')
        except Exception as exc:
            raise EmbeddingUnavailableError(f'Failed to load embedding model: {exc}') from exc
    return _model


class EmbeddingGenerator:
    """
    Wraps intfloat/e5-base-v2 local embeddings and Pinecone vector storage.
    Model: e5-base-v2  (768 dimensions, L2-normalised)
    """

    def __init__(self):
        self._model = None
        self.pinecone_available = False
        self._init_pinecone()

    @property
    def model(self):
        if self._model is None:
            self._model = _load_model()
        return self._model

    def _init_pinecone(self):
        """Initialize Pinecone index (lazy — only if API key is set)."""
        self.index = None
        self.pinecone_available = False
        if getattr(settings, 'PINECONE_API_KEY', None):
            try:
                from pinecone import Pinecone, ServerlessSpec
                pc = Pinecone(api_key=settings.PINECONE_API_KEY)
                index_name = settings.PINECONE_INDEX

                existing = [idx.name for idx in pc.list_indexes()]
                if index_name not in existing:
                    pc.create_index(
                        name=index_name,
                        dimension=768,
                        metric='cosine',
                        spec=ServerlessSpec(
                            cloud='aws',
                            region=getattr(settings, 'PINECONE_ENV', None) or 'us-east-1'
                        )
                    )
                self.index = pc.Index(index_name)
                self.pinecone_available = True
            except Exception as e:
                logger.warning('Pinecone init skipped: %s', e)

    # ── Public API ────────────────────────────────────────────

    def generate(self, text: str) -> list:
        """Embed a passage (768-dim vector)."""
        embedding = self.model.encode(
            [f"passage: {text}"], normalize_embeddings=True
        )
        return embedding[0].tolist()

    def generate_batch(self, texts: list[str], batch_size: int = 32) -> list[list[float]]:
        """Embed passages in batches for FAQ/knowledge-base indexing."""
        if not texts:
            return []
        embeddings = self.model.encode(
            [f"passage: {text}" for text in texts],
            normalize_embeddings=True,
            batch_size=batch_size,
        )
        return [embedding.tolist() for embedding in embeddings]

    def generate_query_embedding(self, text: str) -> list:
        """Embed a query (768-dim vector)."""
        embedding = self.model.encode(
            [f"query: {text}"], normalize_embeddings=True
        )
        return embedding[0].tolist()

    def store(self, vector_id: str, embedding: list, metadata: dict) -> bool:
        """
        Upserts embedding into Pinecone.
        Returns: True if successful, False if Pinecone not configured.
        """
        if not self.index:
            logger.warning('Pinecone not configured — vector store skipped for id=%s.', vector_id)
            return False
        self.index.upsert(vectors=[(vector_id, embedding, metadata)])
        return True

    def store_batch(self, vectors: list[tuple[str, list, dict]], batch_size: int = 100) -> bool:
        if not self.index:
            logger.warning('Pinecone not configured — vector batch store skipped.')
            return False
        if not vectors:
            return True
        self.index.upsert(vectors=vectors, batch_size=batch_size)
        return True

    def query_similar(self, embedding: list, top_k: int = 5, filter: dict = None) -> list:
        """
        Queries Pinecone for top_k similar vectors.
        Returns empty list with warning log when Pinecone is unavailable (never fakes hits).
        """
        if not self.index:
            logger.warning('Pinecone not configured — vector similarity search unavailable.')
            return []
        results = self.index.query(
            vector=embedding,
            top_k=top_k,
            filter=filter,
            include_metadata=True
        )
        return [
            {
                'id': match.id,
                'score': match.score,
                'metadata': match.metadata
            }
            for match in results.matches
        ]
