# Deployment Guide

## Prerequisites

- Docker Engine 24+ and Docker Compose v2+
- TLS certificates if you want HTTPS (drop `fullchain.pem` + `privkey.pem` in `nginx/certs/`)
- API keys for Groq (LiteLLM), Langfuse, E2B, and Resend

Local development uses the Compose Postgres, Redis, and Qdrant services. A managed Postgres (including Supabase) is optional, not required.

---

## Environment Variables

Copy `.env.example` to `.env` and configure all values:

```bash
cp .env.example .env
```

`.env` is gitignored. Never commit live keys.

### Required Variables

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | Async Postgres URL | `postgresql+asyncpg://user:pass@db:5432/masaar` |
| `REDIS_URL` | Redis connection string | `redis://redis:6379/0` |
| `LITELLM_API_KEY` | Groq (or LiteLLM-compatible) API key | |
| `LITELLM_MODEL` | Primary LLM | `groq/openai/gpt-oss-120b` |
| `LITELLM_VISION_MODEL` | Vision model for diagrams / identity | `groq/qwen/qwen3.8-27b` |
| `TRANSCRIPTION_MODEL` | Speech-to-text model | `groq/whisper-large-v3` |
| `QDRANT_URL` | Vector store URL | `http://qdrant:6333` |
| `LANGFUSE_PUBLIC_KEY` | Langfuse observability key | |
| `LANGFUSE_SECRET_KEY` | Langfuse secret | |
| `LANGFUSE_HOST` | Langfuse host | `https://cloud.langfuse.com` |
| `E2B_API_KEY` | Code sandbox (required in production) | |
| `RESEND_API_KEY` | Email delivery API key | |
| `SECRET_KEY` | JWT signing key (≥32 random chars in production) | `openssl rand -hex 32` |
| `ADMIN_USERNAME` | Admin panel username | |
| `ADMIN_PASSWORD` | Admin panel password (≥12 chars, not a default) | |
| `CELERY_PIPELINES` | Async grading/report/email jobs | `true` in production |
| `ENVIRONMENT` | `development`, `staging`, or `production` | `production` |

### Optional Variables

| Variable | Default | Description |
|---|---|---|
| `LITELLM_FALLBACK_MODELS` | empty | Comma-separated models tried when the primary is rate-limited |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | Admin JWT expiry |
| `CORS_ORIGINS` | localhost origins | Explicit allow-list (production rejects `*`) |
| `PUBLIC_BASE_URL` | `http://localhost` | Base URL used in report emails |
| `PII_RETENTION_DAYS` | `30` | Days before names/emails/CVs/transcripts are erased |
| `PII_SWEEP_INTERVAL_HOURS` | `6` | Background PII sweep interval |
| `POSTGRES_PASSWORD` | `password` | Compose Postgres password (do not keep the default in production) |
| `PROCTORING_HIGH_SEVERITY_THRESHOLD` | `10` | Auto-flag severity score |
| `FACE_PROVIDER` | `huggingface` | Identity matcher (`huggingface` / `auto` / VLM) |

Production boot **fails** if `E2B_API_KEY` is empty, `CELERY_PIPELINES` is false, `SECRET_KEY` is short/placeholder, `ADMIN_PASSWORD` is weak, `DATABASE_URL` uses `password`/`postgres`, or `CORS_ORIGINS` contains `*`.

---

## Docker Deployment

### Production

```bash
docker compose build
docker compose up -d
```

Only **nginx** publishes ports (`80` and `443`). Postgres, Redis, Qdrant, the API, and the worker stay on the internal network. The Celery worker is always started. The frontend is a multi-stage Next.js standalone build with an empty `NEXT_PUBLIC_API_URL` so the browser calls the API same-origin through nginx.

HTTPS is selected automatically when `nginx/certs/fullchain.pem` and `privkey.pem` are present; otherwise nginx serves HTTP on port 80.

Services:

- `nginx` — reverse proxy (ports 80/443)
- `backend` — FastAPI (internal `:8000`, healthcheck `/health/live`)
- `worker` — Celery (always on)
- `frontend` — Next.js standalone (internal `:3000`)
- `db` — PostgreSQL 16 (not published)
- `redis` — Redis 7 with AOF (not published)
- `qdrant` — local vector store (not published)

### Development

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

Development overrides:

- Backend runs `uvicorn --reload` as root with `./backend` mounted
- Frontend runs `npm run dev` with `NEXT_PUBLIC_API_URL=http://localhost:8000`
- Direct ports: API `8000`, UI `3000`, Postgres `5433`, Redis `6379`, Qdrant `6333`
- `CELERY_PIPELINES=false` so post-answer work runs in-process

---

## Database

### Connection

Default: the Compose `db` service. Set `DATABASE_URL` to a managed Postgres URL only when you intentionally leave the local database unused.

### Migrations

```bash
docker compose exec backend alembic upgrade head

# Create a new migration (from a writable backend container / local venv)
docker compose exec backend alembic revision --autogenerate -m "description"
```

The production image already runs `alembic upgrade head` on start.

---

## Background Workers

Production Compose sets `CELERY_PIPELINES=true` and starts `worker` by default. Tasks use late acks and a 1-hour visibility timeout so grading/report/email jobs survive restarts.

| Task | Trigger | Description |
|---|---|---|
| `process_mcq_answer` | After each MCQ answer | Grade, adapt difficulty, generate next |
| `process_diagram_answer` | After each diagram answer | VLM grade, adapt, generate next |
| `process_code_answer` | After each code submission | Run tests, grade, adapt |
| `run_session_judge` | Session completion | Aggregate scores, holistic grading |
| `build_radar_report` | After judge approval | Generate PDF radar report |
| `send_report_email` | After report build | Email PDF to learner via Resend |

Sessions flagged `pending_admin_review` skip the learner email until an admin confirms. The worker notifies `ADMIN_REPORT_EMAIL` instead.

```bash
docker compose logs worker -f
```

---

## Monitoring

### Langfuse Tracing

LLM calls are traced when Langfuse keys are set. Each call is tagged with operation name and session metadata.

### Prometheus Metrics

Available at `/metrics`:

- `http_requests_total`
- `llm_calls_total`
- `llm_call_duration_seconds`
- `session_events_total`
- `celery_tasks_total`

### Health Check

```
GET /health/live   → 200 if the process is up
GET /health        → 200 when Postgres is reachable; 503 otherwise
```

`/health` payload:

```json
{
  "status": "ok",
  "db": true,
  "qdrant": true
}
```

`qdrant` is `null` when `QDRANT_URL` is unset.

OpenAPI `/docs` is disabled when `ENVIRONMENT=production`.

---

## Scaling

### Horizontal Scaling

- **Backend API** — stateless; scale behind nginx (`UVICORN_WORKERS` inside each replica)
- **Celery workers** — `docker compose up -d --scale worker=3`
- **Frontend** — multiple standalone instances behind nginx

### Database

Use connection pooling (PgBouncer or a managed pooler) in front of Postgres. `asyncpg` is required (`postgresql+asyncpg://`).

### Vector Store

Compose Qdrant is enough for a single-host deploy. Point `QDRANT_URL` / `QDRANT_API_KEY` at Qdrant Cloud to move vectors off the box.

---

## CI/CD

### GitHub Actions

`.github/workflows/ci.yml`:

1. Backend `pytest` (skips live evals)
2. Frontend `next build`
3. Ruff + ESLint

---

## Production Checklist

- [ ] Rotate every key that was ever pasted in chat or stored in an old `.env`
- [ ] `ENVIRONMENT=production`
- [ ] `SECRET_KEY` from `openssl rand -hex 32`
- [ ] Strong unique `ADMIN_PASSWORD` and `POSTGRES_PASSWORD`
- [ ] `CELERY_PIPELINES=true` (Compose production already sets this)
- [ ] `CORS_ORIGINS` is the real HTTPS origin, not `*`
- [ ] `PUBLIC_BASE_URL` is the public site URL
- [ ] `E2B_API_KEY` set (local subprocess fallback is development-only)
- [ ] `LITELLM_FALLBACK_MODELS` set to a cheaper Groq model
- [ ] Drop TLS certs in `nginx/certs/` (or terminate TLS elsewhere)
- [ ] Confirm `/health` returns 200 through nginx
- [ ] Confirm worker is healthy (`docker compose ps`)
- [ ] Send a test report email (Resend)
- [ ] Run `pytest tests/ -q --ignore=tests/integration --ignore=tests/evals`
- [ ] Database backups and Qdrant volume backups
- [ ] Review PII retention (`PII_RETENTION_DAYS`) against policy

---

## Security

### Secrets

- Never commit `.env`
- Secrets load through Pydantic `SecretStr`
- Admin login uses constant-time compares
- Logs redact emails, tokens, transcripts, and ID-card payloads

### Token Management

- Learner tokens: SHA-256 hashed in the database, 24-hour TTL
- Admin tokens: HS256 JWT, configurable expiry
- Session mismatch checks on state-mutating endpoints

### Grading

- Scores are never exposed to the learner during the assessment
- Mid-session answers return only navigation data
- Full reports require session completion; HITL sessions wait for admin approval

### Rate Limiting

Nginx: 20 r/s on APIs, 10 r/m on `/api/v1/auth/token`, 50 connections per client.

Backend SlowAPI presets:

| Preset | Limit | Routes |
|---|---|---|
| Standard | 60/min | Admin, Sessions, Reports |
| LLM | 20/min | Blueprint generation |
| WebSocket | Per-connection | Voice streaming |
