<div align="center">

# 🪐 ORBIS

### AI-Powered Peer Mentorship Platform

*Connecting students with experienced seniors through intelligent matching, trust-scored advice, and AI-augmented query resolution.*

[![Django](https://img.shields.io/badge/Django-4.2-092E20?style=for-the-badge&logo=django)](https://www.djangoproject.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react)](https://react.dev/)
[![Neo4j](https://img.shields.io/badge/Neo4j-5-4581C3?style=for-the-badge&logo=neo4j)](https://neo4j.com/)
[![Gemini](https://img.shields.io/badge/Google_Gemini-AI-4285F4?style=for-the-badge&logo=google)](https://ai.google.dev/)

</div>

---

## 📌 Problem Statement

Students entering college often struggle to find reliable, domain-specific guidance. Traditional mentoring programs suffer from poor matching, inconsistent quality, and information overload. **Orbis** solves this by building an intelligent, trust-scored peer mentoring network — where seniors' advice is weighted by verified achievements and past track records, queries are augmented by AI, and conflicts across multiple mentors are surfaced transparently.

---

## ✨ Key Features

| Feature | Description |
|---|---|
| **🔐 Google OAuth + JWT Auth** | Secure sign-in with Google, role-based access (Student / Senior), refresh-token rotation with blacklisting |
| **👤 Rich User Profiles** | Achievement tracking, domain tagging, experience levels, and availability management |
| **🧠 AI-Powered Query Pipeline** | Submit questions → get instant provisional answers from Google Gemini → route to matched seniors → synthesise final advice |
| **🤝 Intelligent Mentor Matching** | 2-hop graph traversal on Neo4j + Pinecone embedding similarity to surface the best-fit seniors and peers |
| **⚖️ Trust Score Engine** | Multi-factor trust score (consistency, alignment, follow-through, achievement weight) to rank advice quality |
| **⚔️ Conflict Detection** | Automatically detects disagreements across senior responses and highlights areas of consensus |
| **💬 Direct Messaging** | Real-time 1-on-1 conversations between students and seniors with request/accept flow |
| **📅 Adaptive Scheduler** | Celery-powered load balancing, cold-start broadcasting, and fair query distribution |
| **🌐 Domain Graph** | Neo4j-backed knowledge graph of academic/career domains with embedding-based linking via Pinecone |

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        React 18 + Vite                          │
│               Zustand State │ React Router │ Axios              │
└────────────────────────────┬─────────────────────────────────────┘
                             │  REST API (JWT)
┌────────────────────────────▼─────────────────────────────────────┐
│                  Django 4.2 + DRF Backend                        │
│                                                                  │
│  ┌────────────┐ ┌──────────────┐ ┌───────────────────────────┐   │
│  │ Auth       │ │ User Profile │ │ Domain Management         │   │
│  │ Service    │ │ Service      │ │ Service (Neo4j + Pinecone)│   │
│  └────────────┘ └──────────────┘ └───────────────────────────┘   │
│  ┌────────────────┐ ┌──────────────┐ ┌────────────────────────┐  │
│  │ Mentor Matching│ │ Trust Score  │ │ Query Orchestrator     │  │
│  │ Service        │ │ Service      │ │ + AI Services (Gemini) │  │
│  └────────────────┘ └──────────────┘ └────────────────────────┘  │
│  ┌────────────────────┐ ┌────────────────────────────────────┐   │
│  │ Direct Messaging   │ │ Adaptive Scheduler (Celery+Redis) │   │
│  │ Service            │ │                                    │   │
│  └────────────────────┘ └────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────┘
         │              │               │
    ┌────▼───┐    ┌─────▼────┐    ┌─────▼────┐
    │ SQLite │    │  Neo4j   │    │ Pinecone │
    │ / PgSQL│    │  Aura    │    │ (Vector) │
    └────────┘    └──────────┘    └──────────┘
```

### Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite 5, Zustand, React Router 6, Axios |
| **Backend** | Django 4.2, Django REST Framework, SimpleJWT |
| **Graph DB** | Neo4j 5 Aura (via neomodel) |
| **Vector DB** | Pinecone |
| **SQL DB** | SQLite (dev) / PostgreSQL 16 (prod) |
| **Task Queue** | Celery 5 + Redis |
| **AI / LLM** | Google Gemini (via `google-genai`) |
| **Auth** | Google OAuth 2.0, JWT (access + refresh) |
| **Embeddings** | Sentence Transformers |

---

## 📁 Project Structure

```
beacon/
├── backend/                        # Django project root
│   ├── beacon/                     # Django settings, URLs, WSGI, ASGI, Celery
│   │   ├── settings.py
│   │   ├── urls.py
│   │   ├── asgi.py
│   │   ├── celery.py
│   │   └── wsgi.py
│   ├── apps/                       # Microservice-style Django apps
│   │   ├── auth_service/           # User registration, Google OAuth, JWT
│   │   ├── user_profile_service/   # Profiles, achievements, experience levels
│   │   ├── domain_management_service/  # Neo4j domain graph + Pinecone embeddings
│   │   ├── mentor_matching_service/    # 2-hop graph matching engine
│   │   ├── trust_score_service/    # Multi-factor trust scoring
│   │   ├── query_orchestrator/     # Query lifecycle management
│   │   ├── ai_services/           # Gemini RAG engine, conflict detection
│   │   ├── adaptive_scheduler_service/ # Celery load-balancing tasks
│   │   ├── direct_messaging_service/   # 1-on-1 DM with request/accept
│   │   ├── realtime/              # Django Channels WebSocket consumers
│   │   └── analytics/             # Event tracking and metrics endpoints
│   ├── manage.py
│   ├── requirements.txt
│   └── seed_neo4j.py              # Graph database seeding script
├── frontend/                       # React + Vite SPA
│   ├── src/
│   │   ├── api/                   # Axios API modules (auth, query, messaging…)
│   │   ├── store/                 # Zustand stores (authStore, queryStore)
│   │   ├── pages/                 # Route-level views
│   │   │   ├── AuthPage.jsx       # Login / Register
│   │   │   ├── StudentDashboard.jsx
│   │   │   ├── SeniorDashboard.jsx
│   │   │   ├── ProfilePage.jsx
│   │   │   ├── QueryPage.jsx      # AI-powered Q&A interface
│   │   │   ├── MentorMatchPage.jsx
│   │   │   ├── MessagingPage.jsx
│   │   │   ├── SeniorInboxPage.jsx
│   │   │   └── SeniorOnboardingPage.jsx
│   │   └── components/            # Reusable UI components
│   │       ├── Navbar.jsx
│   │       ├── QueryCard.jsx
│   │       ├── MentorCard.jsx
│   │       ├── PeerCard.jsx
│   │       ├── TrustScoreBadge.jsx
│   │       ├── ConflictAlert.jsx
│   │       ├── ProvisionalAnswerBox.jsx
│   │       └── Aurora.jsx         # Background visual effects
│   ├── package.json
│   └── vite.config.js
└── shared/
    └── schemas.md                 # JSON API contracts
```

---

## 🚀 Quick Start (Local Demo Mode vs. Production)

Orbis can run **independently in Local Demo Mode** using SQLite and in-process fallbacks without requiring external accounts or API keys for Redis, PostgreSQL, Neo4j, Pinecone, Gemini, or Google OAuth.

### Prerequisites

- **Python 3.11** (recommended; matches `beacon/backend/Dockerfile`)
- **Node.js 18+** and **npm**
- *Optional (for full production functionality)*: PostgreSQL 16 + PgBouncer, Redis 7, Neo4j 5 / Aura, Pinecone, Google Gemini API key, Google OAuth Client ID

### 1. Backend Setup (Python 3.11 + SQLite Local Demo)

```bash
cd beacon/backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
cp .env.example .env
```

For an independent local demo (no external credentials or services), set these values in `beacon/backend/.env`:

```env
SECRET_KEY=<generate-a-long-random-secret>
INTERNAL_SECRET=<generate-a-long-random-internal-secret>
DEBUG=True
LOCAL_DEMO_MODE=True
USE_SQLITE=True
CELERY_TASK_ALWAYS_EAGER=True
ALLOWED_HOSTS=localhost,127.0.0.1
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

Apply SQLite migrations and start the ASGI development server:

```bash
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

> Note: Standard email registration and login require an `@iitj.ac.in` email address and a password of at least 8 characters.

### 2. Frontend Setup (React 18 + Vite)

```bash
cd beacon/frontend
npm ci
npm run dev                     # Starts at http://localhost:3000 (proxies /api to :8000)
```

### 3. Production / Full Infrastructure Mode

When `DEBUG=False` (default in production):
- `SECRET_KEY`, `INTERNAL_SECRET`, `POSTGRES_PASSWORD`, and explicit `ALLOWED_HOSTS` are **required** (missing values fail fast with `ImproperlyConfigured`).
- `LOCAL_DEMO_MODE` and `CELERY_TASK_ALWAYS_EAGER` are forced `False`.
- Run Celery workers and Beat alongside `docker-compose.yml`:

```bash
cd beacon/backend
celery -A beacon worker -Q default,embedding_queue,llm_queue --loglevel=info
celery -A beacon beat --loglevel=info
```

### Real Functionality vs. Development-Only Fallbacks

| Capability | Full Production Mode | Local Demo Mode (`LOCAL_DEMO_MODE=True`, no keys) |
|---|---|---|
| **Auth, Profiles, Roles, Onboarding** | PostgreSQL + JWT | **Real** (SQLite + JWT) |
| **1-on-1 Direct Messaging** | PostgreSQL + Gemini intros | **Real** (SQLite + template intro fallback when `GEMINI_API_KEY` is unset) |
| **Mentor Discovery** | Neo4j 2-hop graph traversal | **Degraded fallback** — queries real SQLite `SENIOR` users (`availability=True`) |
| **Query Submission** | Async Celery + Redis + Embeddings + Gemini + Neo4j | **Dev-only eager execution** — saves real `Query` & SQLite senior assignments without Redis; skips vector clustering |
| **AI Provisional Answers & Final Synthesis** | Google Gemini + Pinecone RAG | **Disabled honestly** — returns empty provisional answer / `503` when `GEMINI_API_KEY` is missing (never faked) |
| **Domain Graph Creation (`POST /api/domains/add/`)** | Neo4j + Pinecone | **Unavailable (`503`)** when Neo4j is offline |
| **Caching & WebSockets** | Redis (`RedisCache` / `RedisChannelLayer`) | **Dev-only in-memory** (`LocMemCache` / `InMemoryChannelLayer`) |

---

## 🔗 API Endpoints

| Prefix | Service | Description |
|---|---|---|
| `api/auth/` | Auth Service | Register, login, Google OAuth, token refresh |
| `api/profile/` | User Profile | CRUD profiles, achievements, senior onboarding |
| `api/domains/` | Domain Management | Domain graph queries, embedding-based linking |
| `api/` | Mentor Matching | Find mentors & peers (graph + vector search) |
| `api/query/` | Query Orchestrator | Submit queries, track status, mentor responses, synthesis |
| `api/scheduler/` | Adaptive Scheduler | Load balancing, cold-start broadcast, status |
| `api/dm/` | Direct Messaging | Send/receive messages, manage conversations |
| `internal/trust-score/` | Trust Score | Internal trust score computation (`X-Internal-Secret`) |
| `internal/users/` | Internal Auth | Service-to-service user lookups (`X-Internal-Secret`) |
| `internal/profile/` | Internal Profile | Service-to-service profile lookups (`X-Internal-Secret`) |

> Full JSON schemas for all requests/responses are documented in [`beacon/shared/schemas.md`](beacon/shared/schemas.md).

---

## 🧪 Testing

```bash
cd beacon/backend
pytest -v
```

`pytest.ini` targets the isolated Django test suite under `beacon/backend/tests/` (`test_security_and_models.py`, `test_local_demo_mode.py`) using SQLite and mocks for external services. Legacy imperative scripts (`test_neo4j.py`, etc.) are excluded from automatic discovery and require explicit opt-in flags.

---

## 🔐 Environment Variables

| Variable | Description |
|---|---|
| `SECRET_KEY` | Django secret key (required when `DEBUG=False`) |
| `DEBUG` | Enable debug mode (`True` / `False`, default `False`) |
| `LOCAL_DEMO_MODE` | Dev-only in-memory/eager fallback when `DEBUG=True` (never active when `DEBUG=False`) |
| `USE_SQLITE` | Use local SQLite (`True`) instead of PostgreSQL (`False`) |
| `CELERY_TASK_ALWAYS_EAGER` | Run Celery tasks synchronously in dev when Redis is absent |
| `NEO4J_HOST` / `NEO4J_USERNAME` / `NEO4J_PASSWORD` | Neo4j connection settings |
| `PINECONE_API_KEY` / `PINECONE_INDEX` | Pinecone vector DB settings |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GOOGLE_OAUTH_CLIENT_ID` | Google OAuth client ID |
| `REDIS_URL` | Redis connection URL (Celery, cache, Channels) |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | PostgreSQL credentials (prod) |
| `INTERNAL_SECRET` | Shared secret for `/internal/` service-to-service auth (`X-Internal-Secret`) |

---

## 🛠️ How It Works

### Query Lifecycle

```mermaid
sequenceDiagram
    participant S as Student
    participant QO as Query Orchestrator
    participant AI as AI Services (Gemini)
    participant MM as Mentor Matching
    participant Sr as Senior(s)
    participant TS as Trust Score

    S->>QO: Submit query
    QO->>AI: Generate provisional answer (RAG)
    AI-->>QO: Provisional answer + follow-up questions
    QO->>MM: Find matching seniors
    MM-->>QO: Matched senior list
    QO->>Sr: Route query to seniors
    Sr->>QO: Submit advice + follow-up answers
    QO->>TS: Fetch trust scores
    TS-->>QO: Senior weights
    QO->>AI: Synthesise final answer (conflict detection)
    AI-->>QO: Final answer + agreements/disagreements
    QO-->>S: Deliver final advice
```

### Mentor Matching Algorithm

1. **Domain Linking** — Student's query domain is embedded via Sentence Transformers and matched against the Pinecone vector index
2. **Graph Traversal** — 2-hop traversal on the Neo4j domain graph to find seniors with related expertise
3. **Trust-Weighted Ranking** — Candidates are ranked by composite trust score (consistency × alignment × follow-through × achievement weight)
4. **Load Balancing** — Adaptive scheduler ensures fair distribution; cold-start broadcasting is used when no seniors are immediately available

---

## 👥 Roles

| Role | Capabilities |
|---|---|
| **Student** | Ask questions, view AI answers, browse mentors/peers, message seniors, track profile |
| **Senior** | Receive routed queries, submit advice, manage availability, onboard with domains, accept DM requests |

---
