# Deployment Guide

## Prerequisites

- Docker Engine 24+ and Docker Compose v2+
- API keys for: LiteLLM/Groq, Langfuse, E2B, Resend, Qdrant, PostgreSQL

---

## Environment Variables

Copy `.env.example` to `.env` and configure all values:

```bash
cp .env.example .env
```

### Required Variables

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string (Supabase) | `postgresql+asyncpg://user:pass@host:6543/postgres` |
| `REDIS_URL` | Redis connection string | `redis://default:pass@host:6379` |
| `LITELLM_API_KEY` | LLM proxy API key | |
| `LITELLM_MODEL` | LLM model identifier | `groq/openai/gpt-oss-120b` |
| `LITELLM_VISION_MODEL` | Vision model for proctoring/diagrams | `groq/qwen/qwen3.8-27b` |
| `TRANSCRIPTION_MODEL` | Speech-to-text model | `groq/whisper-large-v3` |
| `QDRANT_URL` | Qdrant cluster URL | `https://xxxx.cloud.qdrant.io` |
| `QDRANT_API_KEY` | Qdrant API key | |
| `LANGFUSE_PUBLIC_KEY` | Langfuse observability key | |
| `E2B_API_KEY` | Code sandbox API key | |
| `RESEND_API_KEY` | Email delivery API key | |
| `ADMIN_USERNAME` | Admin panel username | `admin` |
| `ADMIN_PASSWORD` | Admin panel password | |
| `CELERY_PIPELINES` | Enable async pipelines | `true` |

### Optional Variables

| Variable | Default | Description |
|---|---|---|
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | Admin JWT expiry |
| `CORS_ORIGINS` | `*` | Allowed CORS origins |
| `PROCTORING_HIGH_SEVERITY_THRESHOLD` | `10` | Auto-flag severity score |

---

## Docker Deployment

### Production

```bash
# Build and start all services
docker compose build
docker compose up -d

# With Celery worker
docker compose --profile worker up -d
```

Services:
- `nginx` — Reverse proxy (port 80)
- `backend` — FastAPI app (port 8000)
- `worker` — Celery worker (profile: worker)
- `frontend` — Next.js app (port 3000)
- `db` — PostgreSQL 16 (port 5432)
- `redis` — Redis 7 (port 6379)

### Development

```bash
# Hot reload enabled via volume mounts
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

Development overrides:
- Backend runs with `uvicorn --reload`
- Frontend runs with `npm run dev`
- `./backend:/app` is mounted for live code changes
- `./frontend:/app` is mounted for live code changes

---

## Database

### Connection

The platform uses PostgreSQL hosted on **Supabase** (not the local Docker `db` service). Set `DATABASE_URL` accordingly.

### Migrations

```bash
docker compose exec backend alembic upgrade head

# Create a new migration
docker compose exec backend alembic revision --autogenerate -m "description"
```

There are 20 existing migration scripts covering all features (voice, MCQ, diagram, code, grading, proctoring, memory cards, adaptive columns, examiner state, etc.).

---

## Background Workers

Celery workers handle post-answer pipelines asynchronously. Enable via `CELERY_PIPELINES=true`.

### Tasks

| Task | Trigger | Description |
|---|---|---|
| `process_mcq_answer` | After each MCQ answer | Grade, adapt difficulty, generate next |
| `process_diagram_answer` | After each diagram answer | VLM grade, adapt, generate next |
| `process_code_answer` | After each code submission | Run tests, grade, adapt |
| `run_session_judge` | Session completion | Aggregate scores, holistic grading |
| `build_radar_report` | After judge approval | Generate PDF radar report |
| `send_report_email` | After report build | Email PDF to learner via Resend |

```bash
# Run worker separately
docker compose --profile worker up -d

# View worker logs
docker compose logs worker -f
```

---

## Monitoring

### Langfuse Tracing

LLM calls are automatically traced via Langfuse when `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` are set. Each call is tagged with:
- Operation name (e.g., `planner`, `mcq_generate`, `voice_adaptation`)
- Trace context via `LangfuseTraceContext`

### Prometheus Metrics

Available at `/metrics` endpoint. Exposed counters/histograms:
- `http_requests_total` — Per-path request count
- `llm_calls_total` — LLM call count by model + operation + status
- `llm_call_duration_seconds` — LLM latency histogram
- `session_events_total` — Session lifecycle events
- `celery_tasks_total` — Background task counts

### Health Check

```
GET /health
```

Returns:
```json
{
  "status": "ok",
  "db": true,
  "qdrant": true
}
```

---

## Scaling

### Horizontal Scaling

- **Backend API** — Stateless; scale behind Nginx with `proxy_pass` to multiple backend containers
- **Celery Workers** — Add workers via `docker compose up -d --scale worker=3`
- **Frontend** — Next.js supports multiple instances behind Nginx

### Database

PostgreSQL on Supabase with connection pooling (PgBouncer via port 6543). Use `asyncpg` for async connections.

### Vector Store

Qdrant Cloud cluster — auto-scaled. Configure via `QDRANT_URL` and `QDRANT_API_KEY`.

---

## CI/CD

### GitHub Actions

The `.github/` directory contains CI workflows:

1. **Backend tests** — Run `pytest` with async DB
2. **Frontend build** — Run `next build` for type checking
3. **Linting** — Ruff (Python) + ESLint (TypeScript)

---

## Production Checklist

- [ ] Rotate all API keys — `.env` with live keys must never be committed
- [ ] Set `CORS_ORIGINS` to specific origins (not `*`)
- [ ] Configure `ADMIN_USERNAME` / `ADMIN_PASSWORD` as strong credentials
- [ ] Enable Celery worker for async post-answer pipelines
- [ ] Set up database connection pooling (Supabase PgBouncer)
- [ ] Configure Nginx SSL termination
- [ ] Set reasonable `ACCESS_TOKEN_EXPIRE_MINUTES`
- [ ] Adjust `PROCTORING_HIGH_SEVERITY_THRESHOLD` per policy
- [ ] Enable Langfuse tracing for production observability
- [ ] Set up database backups (Supabase automatic backups)
- [ ] Configure Qdrant backup/restore policies
- [ ] Monitor Redis memory usage for Celery task queues

---

## Security

### Secrets

- **Never commit `.env` files** — the repo's `.env` contains live, unrotated keys and must be replaced immediately
- All secrets are loaded via environment variables into Pydantic `Settings`
- Admin passwords stored as `SecretStr` (not logged or serialized)

### Token Management

- Learner tokens: SHA-256 hashed in database, 24-hour TTL
- Admin tokens: HS256 JWT, configurable expiry
- Session mismatch checks on all state-mutating endpoints

### Grading

- Scores are never exposed to the learner during the assessment
- Mid-session answers return only navigation data
- Full reports require session completion + admin approval (when flagged)

### Rate Limiting

| Preset | Limit | Routes |
|---|---|---|
| Standard | 60/min | Admin, Sessions, Reports |
| LLM | 20/min | Blueprint generation |
| WebSocket | Per-connection | Voice streaming |
