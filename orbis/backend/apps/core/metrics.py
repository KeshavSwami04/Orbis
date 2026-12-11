from prometheus_client import Counter, Gauge, Histogram

QUERY_SUBMITTED = Counter('orbis_queries_total', 'Queries submitted', ['domain'])
LLM_DURATION = Histogram(
    'orbis_llm_seconds',
    'LLM call duration',
    ['operation'],
    buckets=[0.5, 1, 2, 5, 10, 30],
)
LLM_TOKENS = Counter('orbis_llm_tokens_total', 'LLM tokens used', ['direction'])
CACHE_HIT = Counter('orbis_cache_hits', 'Cache hits', ['layer', 'type'])
ACTIVE_QUERIES = Gauge('orbis_active_queries', 'Pending queries')
