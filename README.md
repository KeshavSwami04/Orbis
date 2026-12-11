<div align="center">
  <img src="orbis/frontend/public/orbis-favicon.svg" width="56" height="56" alt="Orbis emblem" />
  <h1>Orbis</h1>
  <p><strong>Trust-weighted peer mentorship and AI-augmented query orchestration platform.</strong></p>
  <p>
    Orbis connects university students with verified senior mentors using domain-graph matching,
    five-factor trust scoring, and multi-mentor response synthesis with explicit conflict disclosure.
  </p>
  <p>
    <a href="https://www.djangoproject.com/"><img src="https://img.shields.io/badge/Django-4.2-092E20?style=flat-square&logo=django&logoColor=white" alt="Django 4.2" /></a>
    <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-18-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React 18" /></a>
    <a href="https://neo4j.com/"><img src="https://img.shields.io/badge/Neo4j-5-014063?style=flat-square&logo=neo4j&logoColor=white" alt="Neo4j 5" /></a>
    <a href="https://docs.celeryq.dev/"><img src="https://img.shields.io/badge/Celery-5-37814A?style=flat-square&logo=celery&logoColor=white" alt="Celery 5" /></a>
    <a href="https://ai.google.dev/"><img src="https://img.shields.io/badge/Google_Gemini-GenAI-1A73E8?style=flat-square&logo=google&logoColor=white" alt="Google Gemini" /></a>
  </p>
</div>

## Overview

Peer mentorship in academic settings breaks down when domain knowledge is fragmented across ad-hoc chats, mentor credibility is opaque, and multiple seniors give conflicting guidance without context.

Orbis addresses this with a structured query and mentorship workflow:

1. **Structured discovery**: Academic and technical domains are modeled in a Neo4j graph paired with vector embeddings so queries and mentor profiles connect across related topics and aliases.
2. **Provisional grounding with human escalation**: Submitted questions receive an optional retrieval-augmented provisional draft before being routed to matched, available seniors.
3. **Trust-weighted synthesis and transparency**: Senior responses are weighted by a composite trust score and cross-checked for semantic disagreements, surfacing both consensus points and conflicting advice to the student.

---

## Core Capabilities

| Area | Implemented Behavior |
|---|---|
| **Authentication and Profiles** | Domain-restricted registration and login (`@iitj.ac.in`), optional Google OAuth 2.0 ID-token verification, SimpleJWT with refresh-token rotation and blacklisting, role separation (`STUDENT` / `SENIOR`), mandatory senior onboarding, and achievement tracking with proof URLs. |
| **Domain Knowledge Graph** | Neo4j-backed `DomainNode` and `UserNode` relationships (`INTERESTED_IN`, `EXPERIENCED_IN`, `MENTORED_BY`), alias resolution, and vector indexing via Pinecone. |
| **Mentor and Peer Matching** | Two-hop Neo4j traversal ranking available mentors by trust score and active load, plus shared-domain peer matching. Degrades to querying active SQL senior records when Neo4j is offline. |
| **Query Orchestration Pipeline** | Multi-stage lifecycle (`PENDING` -> `IN_PROGRESS` -> `RESOLVED`): embedding generation, pending-query clustering, provisional RAG draft, senior assignment dispatch, predicted follow-up FAQs, and student or deadline-triggered finalization. |
| **Trust Scoring and Conflict Detection** | Linear 5-factor trust computation (student feedback EMA, follow-through success rate, decay-adjusted response consistency, majority alignment, and verified achievements) plus cosine-similarity anomaly flagging and LLM consensus/disagreement extraction. |
| **Real-Time Updates and Messaging** | Authenticated WebSocket channel (`ws/live/<uuid:user_id>/`) pushing query updates and assignment alerts, alongside a request/accept 1-on-1 direct messaging workflow with optional AI-drafted intro messages. |
| **Scheduling and Analytics** | Celery Beat periodic finalization of expired query deadlines, overload task redistribution, cold-start broadcasting when initial matching yields too few mentors, and admin analytics (`/api/analytics/platform/`) backed by an audit `Event` table. |

---

## System Architecture

```mermaid
flowchart LR
    Client["React 18 + Vite SPA<br/>(Zustand, React Query, Router)"]
    Proxy["Nginx / Vite Dev Proxy"]
    API["Django 4.2 + DRF<br/>Daphne ASGI"]
    WS["Django Channels<br/>JWT WebSocket Middleware"]
    Workers["Celery Workers & Beat<br/>(default, embedding_queue, llm_queue)"]

    SQL[("PostgreSQL 16 + PgBouncer<br/>or SQLite (Dev)")]
    Redis[("Redis 7<br/>Broker, Cache, Channel Layer")]
    Neo4j[("Neo4j 5<br/>Domain & Mentorship Graph")]
    Pinecone[("Pinecone<br/>Vector Index")]
    Gemini["Google Gemini API<br/>(google-genai)"]

    Client -->|HTTP + Bearer JWT| Proxy
    Client -->|WebSocket + JWT| Proxy
    Proxy --> API
    Proxy --> WS
    API --> SQL
    API --> Redis
    API --> Neo4j
    API -.->|Async Chains| Workers
    WS <--> Redis
    Workers --> SQL
    Workers --> Redis
    Workers --> Neo4j
    Workers --> Pinecone
    Workers --> Gemini
```

### Key Architectural Decisions

- **Ownership and service isolation**: Public views derive actor identity strictly from `request.user` and reject body-level user-ID spoofing on queries, mentor matching, domains, ratings, and direct messages. Service-to-service endpoints under `/internal/*` authenticate exclusively via a constant-time `X-Internal-Secret` check and fail closed when unconfigured.
- **Lazy external client initialization**: `RAGEngine`, `LLMSynthesizer`, `IntroMessageGenerator`, and `EmbeddingGenerator` initialize external clients lazily so read-only endpoints and non-AI workflows do not fail when optional credentials are absent.
- **Honest local degradation**: When `DEBUG=True` and `LOCAL_DEMO_MODE=True`, Celery tasks can execute eagerly without Redis, Channels/cache switch to in-memory backends, mentor lookup falls back to SQL queries, and Gemini/Neo4j-only mutations return empty provisional drafts or controlled `503` responses rather than fabricated outputs.

---

## Technology Stack

| Category | Technologies Verified in Repository |
|---|---|
| **Frontend** | React 18, Vite 5, React Router 6, Zustand 4, TanStack React Query 5, Axios, React Markdown 10, OGL |
| **Backend** | Python 3.11, Django 4.2, Django REST Framework 3, SimpleJWT, `django-cors-headers`, `google-auth` |
| **Database and Storage** | PostgreSQL 16 (`psycopg2-binary`), PgBouncer, SQLite (development), Neo4j 5 (`neomodel`), Pinecone (`pinecone-client`) |
| **Realtime Communication** | Daphne 4 ASGI server, Django Channels 4, `channels-redis` |
| **Task Processing** | Celery 5 (dedicated `default`, `embedding_queue`, and `llm_queue` queues + Celery Beat), Redis 7 |
| **AI and Retrieval** | Google Gemini (`google-genai`, `gemini-2.5-flash`), Sentence Transformers (`intfloat/e5-base-v2`), NumPy |
| **Infrastructure and Observability** | Docker & Docker Compose, Nginx 1.27, Prometheus client (`prometheus-client`), OpenTelemetry Django instrumentation |

---

## Project Structure

```text
Orbis/
├── docker-compose.yml                   # Multi-service production topology
├── .gitignore
├── README.md
├── nginx/
│   └── nginx.conf                       # Rate-limited reverse proxy & WebSocket routing
└── orbis/
    ├── backend/
    │   ├── Dockerfile                   # Python 3.11 runtime image
    │   ├── manage.py
    │   ├── pytest.ini
    │   ├── requirements.txt
    │   ├── .env.example
    │   ├── seed_neo4j.py                # Optional Neo4j seed script
    │   ├── orbis/                       # Core project config (settings, urls, asgi, wsgi, celery)
    │   ├── apps/
    │   │   ├── auth_service/            # User model, OAuth, JWT, achievements, TrustMetrics
    │   │   ├── user_profile_service/    # Profiles and senior onboarding
    │   │   ├── domain_management_service/ # Neo4j DomainNode CRUD & semantic linking
    │   │   ├── mentor_matching_service/ # Graph traversal mentor & peer matchers
    │   │   ├── trust_score_service/     # Multi-factor trust score calculation
    │   │   ├── query_orchestrator/      # Query models, clustering, tasks, API views
    │   │   ├── ai_services/             # EmbeddingGenerator, RAG, conflict engine, synthesizer
    │   │   ├── adaptive_scheduler_service/ # Queue inspection, redistribution, cold-start tasks
    │   │   ├── direct_messaging_service/ # ChatRequest & DirectMessage endpoints + intro generator
    │   │   ├── realtime/                # JWT WebSocket middleware & OrbisLiveConsumer
    │   │   ├── analytics/               # Platform KPIs and Event persistence
    │   │   └── core/                    # Internal auth, cache, pagination, circuit breaker, metrics
    │   └── tests/
    │       ├── test_security_and_models.py
    │       └── test_local_demo_mode.py
    ├── frontend/
    │   ├── index.html
    │   ├── package.json
    │   ├── package-lock.json
    │   ├── vite.config.js               # Dev server (:3000) & /api proxy to :8000
    │   ├── public/
    │   └── src/
    │       ├── api/                     # Axios client + service API modules
    │       ├── store/                   # Zustand auth & query stores
    │       ├── components/              # Layout, cards, conflict & provisional UI widgets
    │       └── pages/                   # Auth, Dashboards, Query, Match, Inbox, DM, Profile, Onboarding
    └── shared/
        ├── auth_user_api_contract_v1.md
        └── schemas.md                   # Shared JSON API contracts
```

---

## Getting Started

### Prerequisites

- **Python 3.11** (matches `orbis/backend/Dockerfile`)
- **Node.js 18+** and **npm**
- **Optional (full production topology):** PostgreSQL 16 + PgBouncer, Redis 7, Neo4j 5, Pinecone, Google Gemini API key, Google OAuth 2.0 Client ID

### 1. Clone the Repository

```bash
git clone https://github.com/KeshavSwami04/Orbis.git
cd Orbis
```

### 2. Backend Setup (Local SQLite Demo Mode)

Create a Python 3.11 virtual environment, install dependencies, and copy the environment template:

```bash
cd orbis/backend
python -m venv .venv
# Linux/macOS:
source .venv/bin/activate
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
cp .env.example .env
```

Update `orbis/backend/.env` with freshly generated local secrets for standalone execution without Redis, PostgreSQL, Neo4j, Pinecone, or Gemini:

```env
SECRET_KEY=replace-with-a-long-random-secret
INTERNAL_SECRET=replace-with-a-long-random-internal-secret
DEBUG=True
LOCAL_DEMO_MODE=True
USE_SQLITE=True
CELERY_TASK_ALWAYS_EAGER=True
ALLOWED_HOSTS=localhost,127.0.0.1
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

Run database migrations and start the ASGI development server:

```bash
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

> Registration and email login require an `@iitj.ac.in` email address and a password of at least 8 characters.

### 3. Frontend Setup

In a separate terminal:

```bash
cd orbis/frontend
npm ci
npm run dev
```

The Vite development server starts at `http://localhost:3000` (or `http://127.0.0.1:3000`) and proxies `/api` and `/internal` requests to `http://localhost:8000`.

### 4. Production Container Topology

`docker-compose.yml` defines the full stack (`postgres`, `pgbouncer`, `redis`, `backend` via Daphne, three queue-specific Celery workers, `celery-beat`, and `nginx`). When deploying with `DEBUG=False`:

- Build frontend static assets before serving via Nginx (`cd orbis/frontend && npm run build`).
- Populate `orbis/backend/.env` with PostgreSQL, Redis, and external service credentials.
- Ensure `POSTGRES_PASSWORD`, `SECRET_KEY`, `INTERNAL_SECRET`, and explicit `ALLOWED_HOSTS` are set; startup raises `ImproperlyConfigured` if required production secrets are missing.

---

## Configuration

All backend environment variables are documented in [`orbis/backend/.env.example`](orbis/backend/.env.example). Never commit populated `.env` files.

| Category | Variables | Purpose |
|---|---|---|
| **Core & Security** | `SECRET_KEY`, `DEBUG`, `LOCAL_DEMO_MODE`, `ALLOWED_HOSTS`, `CORS_ALLOW_ALL_ORIGINS`, `CORS_ALLOWED_ORIGINS` | Django security posture, strict host allowlisting, and local development flags (`LOCAL_DEMO_MODE` is ignored unless `DEBUG=True`). |
| **Database** | `USE_SQLITE`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | Selects SQLite for local dev or PostgreSQL via PgBouncer (`6432`) in containerized deployments. |
| **Broker & Realtime** | `REDIS_URL`, `CACHE_REDIS_URL`, `CHANNELS_REDIS_URL`, `CELERY_TASK_ALWAYS_EAGER` | Configures Celery broker/results, Django cache, and Channels layer (falls back to `LocMemCache` / `InMemoryChannelLayer` / eager Celery when `LOCAL_DEMO_MODE=True`). |
| **Internal Service Auth** | `INTERNAL_SECRET`, `INTERNAL_SERVICE_BASE_URL` | Shared secret verified via `X-Internal-Secret` on `/internal/*` endpoints. |
| **Graph, Vector & AI** | `NEO4J_SCHEME`, `NEO4J_HOST`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, `NEO4J_DATABASE`, `PINECONE_API_KEY`, `PINECONE_ENV`, `PINECONE_INDEX`, `GEMINI_API_KEY` | Connection credentials and index targets for graph matching, semantic embeddings, RAG, and synthesis. |
| **OAuth** | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_IDS` | Allowed Google OAuth client IDs for backend ID-token verification. |
| **Frontend (Vite)** | `VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID` | Optional API origin override and Google Sign-In client ID for the SPA build. |

<details>
<summary>API Route Map (see <code>orbis/shared/schemas.md</code> for JSON contracts)</summary>

| Prefix | Django App | Responsibility |
|---|---|---|
| `api/auth/` | `auth_service` | Register, login, Google OAuth, token refresh, logout blacklist |
| `api/profile/` | `user_profile_service` | Profile CRUD, achievements, senior onboarding |
| `api/domains/` | `domain_management_service` | Domain creation, user domain linking, semantic matching |
| `api/` | `mentor_matching_service` | Mentor discovery (`find`) and peer discovery |
| `api/query/` | `query_orchestrator` | Query submission, status, senior responses, FAQs, finalization, ratings |
| `api/scheduler/` | `adaptive_scheduler_service` | Scheduler health and active/pending queue metrics |
| `api/dm/` | `direct_messaging_service` | DM initiation, accept/reject flow, message threads |
| `api/analytics/` | `analytics` | Admin-only platform KPIs and 7-day domain/conflict summary |
| `internal/trust-score/` | `trust_score_service` | Internal trust-score recalculation (`X-Internal-Secret`) |
| `internal/users/` | `auth_service` | Internal user lookups & load updates (`X-Internal-Secret`) |
| `internal/profile/` | `user_profile_service` | Internal profile lookups (`X-Internal-Secret`) |
| `ws/live/<uuid:user_id>/` | `realtime` | Authenticated WebSocket updates scoped to `request.user` |

</details>

---

## Testing and Verification

### Backend Checks

From `orbis/backend` inside the Python 3.11 virtual environment:

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
python -m pytest -v
```

`pytest.ini` discovers the isolated test suite under [`orbis/backend/tests/`](orbis/backend/tests):

- [`test_security_and_models.py`](orbis/backend/tests/test_security_and_models.py) — Achievement/User model index validation, student and senior IDOR checks, DM sender verification, `X-Internal-Secret` fail-closed enforcement, WebSocket JWT authentication/channel ownership checks, lazy Gemini initialization, and mocked scheduler task logic.
- [`test_local_demo_mode.py`](orbis/backend/tests/test_local_demo_mode.py) — Local demo query submission, SQLite fallback assignment, controlled `503` responses when Neo4j or Gemini are absent, and verification that Pinecone unavailability never fabricates similarity hits.

All **23 tests** in this suite pass using SQLite and mocks for external services. Root-level standalone scripts (`test_neo4j.py`, `test_ai_services.py`, `test_query_orchestrator.py`, `test_user_profile_service.py`) are manual integration scripts excluded from automatic `pytest` discovery (`test_neo4j.py` additionally requires an explicit opt-in flag because it clears the target Neo4j instance).

### Frontend Build

From `orbis/frontend`:

```bash
npm ci
npm run build
```

---

## Development Notes and Integration Requirements

| Feature | Local Demo Mode (`LOCAL_DEMO_MODE=True`, No External Keys) | Full Infrastructure Mode (`DEBUG=False`) |
|---|---|---|
| **Auth, JWT, Profiles, Onboarding** | Functional on SQLite | Functional on PostgreSQL + PgBouncer |
| **Direct Messaging Threads** | Functional on SQLite; uses plain-text template intro when `GEMINI_API_KEY` is unset | Uses Gemini-generated intros when configured |
| **Mentor Discovery** | Falls back to querying available `SENIOR` records in SQLite | Performs Neo4j 2-hop graph traversal weighted by trust score |
| **Query Submission & Routing** | Executes pipeline eagerly in-process without Redis; skips vector clustering when Pinecone/e5-base-v2 are disabled | Dispatched asynchronously across Celery queues + Redis |
| **Provisional RAG & Final Synthesis** | Disabled when `GEMINI_API_KEY` is absent (empty provisional draft; finalization returns HTTP `503`) | Uses Pinecone retrieval + `google-genai` (`gemini-2.5-flash`) + conflict extraction |
| **Domain Graph Writes** | Returns controlled HTTP `503` when Neo4j is unreachable | Persists `DomainNode` entries and Pinecone embeddings |
| **WebSockets & Cache** | In-memory (`InMemoryChannelLayer`, `LocMemCache`) — single-process only | Backed by Redis across workers |

In local demo runs where Neo4j is completely unconfigured without test mocks, `neomodel` query attempts inside `MentorMatchingEngine` wait on the default Neo4j socket timeout before falling back to SQLite seniors.

---

## Future Scope

- Make allowed institutional email domains configurable via environment settings rather than fixed to `@iitj.ac.in`.
- Add dedicated moderation endpoints and UI controls for verifying senior achievement proof URLs (`Achievement.verified`).
- Add CI container workflows executing end-to-end integration tests against ephemeral PostgreSQL, Redis, and Neo4j services.
