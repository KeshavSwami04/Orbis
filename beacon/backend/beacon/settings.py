"""
Django settings for beacon project.
"""
import os
from datetime import timedelta
from pathlib import Path

from celery.schedules import crontab
from django.core.exceptions import ImproperlyConfigured
from django.core.management.utils import get_random_secret_key
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ('1', 'true', 'yes', 'on')


DEBUG = _env_bool('DEBUG', default=False)
LOCAL_DEMO_MODE = DEBUG and _env_bool('LOCAL_DEMO_MODE', default=False)

_raw_secret_key = os.getenv('SECRET_KEY', '').strip()
if not DEBUG and (not _raw_secret_key or _raw_secret_key == 'changeme'):
    raise ImproperlyConfigured('SECRET_KEY environment variable must be set to a strong value when DEBUG=False.')
SECRET_KEY = _raw_secret_key if (_raw_secret_key and _raw_secret_key != 'changeme') else get_random_secret_key()

_default_hosts = 'localhost,127.0.0.1' if DEBUG else ''
ALLOWED_HOSTS = [host.strip() for host in os.getenv('ALLOWED_HOSTS', _default_hosts).split(',') if host.strip()]
if not DEBUG and ('*' in ALLOWED_HOSTS or not ALLOWED_HOSTS):
    raise ImproperlyConfigured('ALLOWED_HOSTS must explicitly list allowed hosts (no wildcard) when DEBUG=False.')

INSTALLED_APPS = [
    'daphne',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    # Third-party
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',
    'channels',
    # Local apps
    'apps.auth_service',
    'apps.user_profile_service',
    'apps.domain_management_service',
    'apps.mentor_matching_service',
    'apps.trust_score_service',
    'apps.query_orchestrator',
    'apps.ai_services',
    'apps.adaptive_scheduler_service',
    'apps.direct_messaging_service',
    'apps.realtime',
    'apps.analytics',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'beacon.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'beacon.wsgi.application'
ASGI_APPLICATION = 'beacon.asgi.application'

USE_SQLITE = _env_bool('USE_SQLITE', default=False)
if USE_SQLITE:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }
else:
    _postgres_password = os.getenv('POSTGRES_PASSWORD', '').strip()
    if not DEBUG and not _postgres_password:
        raise ImproperlyConfigured('POSTGRES_PASSWORD environment variable must be set when DEBUG=False.')
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': os.getenv('POSTGRES_DB', 'orbis_db'),
            'USER': os.getenv('POSTGRES_USER', 'orbis_user'),
            'PASSWORD': _postgres_password,
            'HOST': os.getenv('POSTGRES_HOST', 'pgbouncer'),
            'PORT': os.getenv('POSTGRES_PORT', '6432'),
            'CONN_MAX_AGE': 600,
        }
    }

AUTH_USER_MODEL = 'auth_service.User'

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_PAGINATION_CLASS': 'apps.core.pagination.TimestampPagination',
    'PAGE_SIZE': 20,
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=30),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}

CORS_ALLOW_ALL_ORIGINS = _env_bool('CORS_ALLOW_ALL_ORIGINS', default=False) if DEBUG else False
_default_cors = 'http://localhost:3000,http://127.0.0.1:3000' if DEBUG else ''
CORS_ALLOWED_ORIGINS = [
    origin.strip() for origin in os.getenv('CORS_ALLOWED_ORIGINS', _default_cors).split(',') if origin.strip()
]

SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

# Neo4j — configured solely from environment variables (never hardcoded credentials)
_neo4j_bolt_url = os.getenv('NEO4J_BOLT_URL', '').strip()
_neo4j_scheme = os.getenv('NEO4J_SCHEME', 'neo4j+s').strip()
_neo4j_host = os.getenv('NEO4J_HOST', '').strip()
_neo4j_user = os.getenv('NEO4J_USERNAME', '').strip()
_neo4j_pass = os.getenv('NEO4J_PASSWORD', '').strip()
_neo4j_database = os.getenv('NEO4J_DATABASE', '').strip()

if _neo4j_bolt_url:
    NEOMODEL_NEO4J_BOLT_URL = _neo4j_bolt_url
elif _neo4j_host and _neo4j_user and _neo4j_pass:
    NEOMODEL_NEO4J_BOLT_URL = f'{_neo4j_scheme}://{_neo4j_user}:{_neo4j_pass}@{_neo4j_host}'
else:
    NEOMODEL_NEO4J_BOLT_URL = ''

if NEOMODEL_NEO4J_BOLT_URL:
    from neomodel import config as _neomodel_config
    _neomodel_config.DATABASE_URL = NEOMODEL_NEO4J_BOLT_URL
    if _neo4j_database:
        _neomodel_config.DATABASE_NAME = _neo4j_database

# Pinecone
PINECONE_API_KEY = os.getenv('PINECONE_API_KEY', '').strip()
PINECONE_ENV = os.getenv('PINECONE_ENV', 'us-east-1-aws').strip()
PINECONE_INDEX = os.getenv('PINECONE_INDEX', 'orbis-domains').strip()

# Gemini
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '').strip()

# Celery
_celery_redis_url = os.getenv('REDIS_URL', '').strip()
if LOCAL_DEMO_MODE and not _celery_redis_url:
    CELERY_BROKER_URL = 'memory://'
    CELERY_RESULT_BACKEND = 'cache+memory://'
else:
    CELERY_BROKER_URL = _celery_redis_url or 'redis://redis:6379/0'
    CELERY_RESULT_BACKEND = _celery_redis_url or 'redis://redis:6379/0'
CELERY_TASK_ALWAYS_EAGER = (
    _env_bool('CELERY_TASK_ALWAYS_EAGER', default=LOCAL_DEMO_MODE) if DEBUG else False
)
CELERY_TASK_EAGER_PROPAGATES = CELERY_TASK_ALWAYS_EAGER
CELERY_TASK_ROUTES = {
    'apps.query_orchestrator.tasks.step1_embed': {'queue': 'embedding_queue'},
    'apps.query_orchestrator.tasks.step2_provisional_and_followups': {'queue': 'llm_queue'},
    'apps.query_orchestrator.tasks.process_senior_advice': {'queue': 'llm_queue'},
    'apps.query_orchestrator.tasks.step3_match_mentors': {'queue': 'default'},
    'apps.query_orchestrator.tasks.finalize_query_async': {'queue': 'default'},
    'apps.query_orchestrator.tasks.sync_active_load_to_neo4j': {'queue': 'default'},
    'apps.query_orchestrator.tasks.check_expired_query_deadlines': {'queue': 'default'},
}
CELERY_TASK_DEFAULT_QUEUE = 'default'
CELERY_BEAT_SCHEDULE = {
    'check-expired-query-deadlines': {
        'task': 'apps.query_orchestrator.tasks.check_expired_query_deadlines',
        'schedule': crontab(minute='*/5'),
    },
}

_cache_redis_url = os.getenv('CACHE_REDIS_URL') or os.getenv('REDIS_URL')
if LOCAL_DEMO_MODE and not _cache_redis_url:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'orbis-local-demo-cache',
        }
    }
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': _cache_redis_url or 'redis://redis:6379/1',
        }
    }

_channels_redis_url = os.getenv('CHANNELS_REDIS_URL') or os.getenv('REDIS_URL')
if LOCAL_DEMO_MODE and not _channels_redis_url:
    CHANNEL_LAYERS = {
        'default': {
            'BACKEND': 'channels.layers.InMemoryChannelLayer',
        }
    }
else:
    CHANNEL_LAYERS = {
        'default': {
            'BACKEND': 'channels_redis.core.RedisChannelLayer',
            'CONFIG': {
                'hosts': [_channels_redis_url or 'redis://redis:6379/2'],
            },
        },
    }

# Internal Service Auth
INTERNAL_SECRET = os.getenv('INTERNAL_SECRET', '').strip()
if not DEBUG and (not INTERNAL_SECRET or INTERNAL_SECRET == 'internal_shared_secret'):
    raise ImproperlyConfigured('INTERNAL_SECRET environment variable must be set to a strong value when DEBUG=False.')
INTERNAL_SERVICE_BASE_URL = os.getenv(
    'INTERNAL_SERVICE_BASE_URL',
    os.getenv('INTERNAL_BASE_URL', 'http://localhost:8000'),
).strip().rstrip('/')

GOOGLE_OAUTH_CLIENT_ID = os.getenv('GOOGLE_OAUTH_CLIENT_ID', '').strip()
GOOGLE_OAUTH_CLIENT_IDS = [
    client_id.strip()
    for client_id in os.getenv('GOOGLE_OAUTH_CLIENT_IDS', GOOGLE_OAUTH_CLIENT_ID).split(',')
    if client_id.strip()
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
