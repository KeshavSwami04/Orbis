import hashlib
import json
import logging

from django.core.cache import cache

logger = logging.getLogger(__name__)


def stable_hash(*parts) -> str:
    payload = json.dumps(parts, sort_keys=True, default=str)
    return hashlib.sha256(payload.encode('utf-8')).hexdigest()


def cache_get_or_set(key: str, builder, ttl: int):
    try:
        cached = cache.get(key)
        if cached is not None:
            return cached, True
    except Exception as exc:
        logger.warning('Cache get failed for key %s: %s', key, exc)

    value = builder()
    try:
        cache.set(key, value, ttl)
    except Exception as exc:
        logger.warning('Cache set failed for key %s: %s', key, exc)
    return value, False


def invalidate_profile(user_id):
    try:
        cache.delete(f'profile:{user_id}')
    except Exception as exc:
        logger.warning('Cache delete failed for profile %s: %s', user_id, exc)


def invalidate_domains():
    try:
        cache.delete('domains:all')
    except Exception as exc:
        logger.warning('Cache delete failed for domains:all: %s', exc)
