# Architecture

## System Design

Masaar uses a **routing-only examiner agent** pattern. The examiner LangGraph never grades or generates questions — it only tracks per-tool progress and routes the learner to the next tool. Each tool implements its own grading, question generation, and adaptation loop.

```
┌─────────────────────────────────────────────────────┐
│                    Learner (Frontend)                │
└──────────┬────────────────────────────┬──────────────┘
           │ WebSocket                  │ HTTP REST
           ▼                            ▼
┌─────────────────────┐       ┌─────────────────────────┐
│   Voice Stream      │       │  Tool APIs + Session    │
│  (Groq Whisper STT) │       │  (MCQ, Diagram, Code)   │
└─────────────────────┘       └───────────┬─────────────┘
                                          │
                                          ▼
┌──────────────────────────────────────────────────────┐
│                 FastAPI Application                    │
│                                                       │
│  ┌────────────┐  ┌──────────┐  ┌──────────────────┐  │
│  │  Admin API │  │ Sessions │  │  Proctoring API  │  │
│  │  (JWT)     │  │  (Token) │  │  (Integrity)     │  │
│  └────────────┘  └──────────┘  └──────────────────┘  │
│                                                       │
│  ┌──────────────────────────────────────────────┐     │
│  │         LangGraph Examiner Agent             │     │
│  │                                              │     │
│  │  Blueprint ──► run_tool_loop ──► update_session│    │
│  │       └──► check_completion ──► route_question│    │
│  └──────────────────────────────────────────────┘     │
│                                                       │
│  ┌────────┐ ┌──────┐ ┌─────────┐ ┌──────┐          │
│  │ Voice  │ │ MCQ  │ │ Diagram │ │ Code │          │
│  │  Tool  │ │ Tool │ │  Tool   │ │ Tool │          │
│  └────────┘ └──────┘ └─────────┘ └──────┘          │
│  Identity: ID photo at start (HF ArcFace / VLM)     │
└──────────────────────────────────────────────────────┘
           │                          │
           ▼                          ▼
┌─────────────────┐       ┌─────────────────────┐
│   PostgreSQL    │       │   Qdrant (Vectors)  │
│  (Compose /     │       │   (Memory Cards)    │
│   managed)      │       │                     │
└─────────────────┘       └─────────────────────┘
           │
           ▼
┌──────────────────────────────────────────────┐
│         Celery Workers (Redis Broker)         │
│                                              │
│  ┌──────────────┐  ┌──────────┐  ┌────────┐ │
│  │ Post-Answer  │  │ Session │  │ Email  │ │
│  │  Pipelines   │  │  Judge  │  │ (PDF)  │ │
│  └──────────────┘  └──────────┘  └────────┘ │
└──────────────────────────────────────────────┘
```

---

## Core Kernel (`app/core/` — READ ONLY)

The kernel provides foundational abstractions that all features build upon:

| Module | Responsibility |
|---|---|
| `config.py` | Pydantic `Settings` singleton — all env vars typed and validated |
| `database.py` | Async SQLAlchemy engine, session factory, `TimestampMixin`, `get_db` |
| `security.py` | Opaque session tokens (SHA-256) + admin JWT (HS256 via python-jose) |
| `llm.py` | LiteLLM/LangChain gateway with Langfuse tracing, retries, and `LITELLM_FALLBACK_MODELS` |
| `llm_json.py` | JSON extraction helpers for structured LLM output |
| `vision.py` | Direct `litellm.acompletion` for VLM calls (bypasses LangChain) |
| `stt.py` | Speech-to-text gateway wrapping `litellm.atranscription` |
| `base_tool.py` | Abstract `BaseTool` class — contract for all 5 tool subgraphs |
| `checkpointer.py` | LangGraph Postgres checkpointer (psycopg3), MemorySaver fallback |
| `tracing.py` | Langfuse trace context helpers |
| `metrics.py` | Prometheus counters/histograms for HTTP, LLM, sessions, Celery |
| `logging.py` | structlog — JSON in production, rich console in dev |
| `middleware.py` | Request context middleware (request_id, structlog bind) |
| `limiter.py` | SlowAPI rate limiter with named presets |
| `deps.py` | Central FastAPI dependency surface for all features |
| `background_tasks.py` | Celery task dispatching helpers |

---

## Agent Orchestrator

### Examiner Graph

A linear LangGraph with four nodes:

1. **`run_tool_loop`** — Settles the just-completed question. Increments the tool's completed count (or fast-forwards via `complete_tool`).
2. **`update_session`** — Recomputes the global question index from per-tool progress.
3. **`check_completion`** — Marks the session complete once all blueprint questions are done.
4. **`route_question`** — Picks the next tool (in order: MCQ → Voice → Diagram → Code) and builds a learner-safe render hint.

The graph is **routing-only**: answers are graded by each tool's own endpoint. The examiner never processes answers, scores, or memory.

### Examiner State

Serialized to `assessment_sessions.examiner_state_json` between turns:

```python
{
  "session_id": str,
  "assessment_id": str,
  "blueprint": dict,
  "active_tools": list[str],
  "current_tool": str,
  "current_question_index": int,
  "questions_done": dict[str, int],
  "current_difficulty": dict[str, str],
  "prior_question_ids": dict[str, list[int]],
  "next_question": dict | None,
  "is_complete": bool,
  "error": str | None
}
```

### Planner Agent

The planner (`agent/nodes/blueprint.py`) converts an admin's free-text prompt + tool config into a structured `Blueprint` using the LLM at temperature 0.0. The blueprint defines title, per-tool question counts, difficulty ranges, time limits, and skill dimensions.

### Memory Agent

The memory agent (`agent/memory_agent.py`) runs a 4-node LangGraph after each question to extract evidence cards:
1. **`load_prior_cards`** — Retrieves existing memory cards from Qdrant
2. **`extract_card`** — LLM extracts evidence summary + dimension signals from the response
3. **`save_card`** — Persists the card to the database
4. **`summarize_memory`** — Builds a narrative summary for the next question's context

### Session Judge

The judge node (`agent/nodes/judge.py`) runs post-completion to aggregate all `GradeResult` rows into a holistic score + narrative. Sessions with inconsistent scores are flagged as `pending_admin_review`.

---

## Tool Architecture

Each tool follows the same layered pattern:

```
┌──────────────────────────────────────────────┐
│               Tool API Routes                │
│   (FastAPI router, auto-discovered)          │
├──────────────────────────────────────────────┤
│           Adaptive Loop (per-tool)            │
│   Evaluate → Memory → Analyze → Adapt        │
├──────────────────────────────────────────────┤
│           LLM Generation (+ cache)            │
│   Async background pipeline (Celery)         │
├──────────────────────────────────────────────┤
│           Service Layer (business logic)      │
├──────────────────────────────────────────────┤
│           ORM Models + Repository            │
└──────────────────────────────────────────────┘
```

### Voice

- Batch STT via Groq Whisper (`groq/whisper-large-v3`) through LiteLLM
- Time-boxed sessions with configurable limits
- 4-layer adaptive loop: evaluation → memory → analysis → adaptation
- `VoiceSession` and `VoiceTranscript` ORM models

### MCQ

- Objective grading by option key
- LLM-generated questions with async background pipeline
- Session cache for async question generation (polling via `pending-question`)
- `MCQQuestion` and `MCQResponse` ORM models

### Diagram

- SVG diagram interpretation assessment
- VLM grading via LiteLLM vision (bypasses LangChain)
- Trust-gated grading with LLM judge validation
- 4-layer adaptive loop, memory cards via Qdrant

### Code

- E2B sandbox execution for secure code runs
- Adaptive coding challenges (Python/JavaScript)
- Test case execution with pass/fail grading
- Silent grading — test results never exposed during session
- Monaco editor integration in frontend

---

## Adaptive Scoring

The adaptation layer (`features/adaptation/`) provides tool-agnostic dimension scoring across 5 skills:

| Dimension | Description |
|---|---|
| **Thinking** | How the candidate reasons through choices |
| **Soft** | How they work with people |
| **Work** | How they execute and deliver |
| **Digital / AI** | How they use their tools |
| **Growth** | How they take feedback and get better |

Each dimension scores 1–10 (whole integers only), or stays unset when the tool never produced evidence for it. Radar reports average each tool's **latest** snapshot so earlier adaptive rows are not double-counted. Unassessed dimensions stay blank instead of scoring 1/10.

---

## Proctoring System

Identity is checked once at session start. There is no fifth "camera tool" in the examiner loop.

- **Identity verification** — National ID card vs live selfie via HuggingFace ArcFace (default) or LiteLLM vision
- **Integrity events** — Frontend batches tab-switch / absence / audio signals
- **Severity thresholds** — Configurable per check, with session auto-flagging
- **Enforcement** — Tool sessions are gated on identity verification
- **PII** — ID-card images are erased when the session completes; names, emails, CVs and transcripts are swept after `PII_RETENTION_DAYS` (sessions awaiting HITL review are skipped)

---

## Security Model

| Aspect | Implementation |
|---|---|
| Learner auth | Opaque bearer tokens (SHA-256 hash in DB, raw token to client) |
| Admin auth | JWT (HS256 via python-jose), username/password |
| Token expiry | Session tokens: 24h TTL; Admin tokens: configurable |
| Rate limiting | SlowAPI per-route presets (standard / LLM / WebSocket) |
| CORS | Explicit `CORS_ORIGINS` list (production rejects `*`) |
| Secrets | Production refuses short `SECRET_KEY`, weak `ADMIN_PASSWORD`, default DB passwords, and missing `E2B_API_KEY` |
| PII | Biometric scrub at complete + timed sweep; log redaction for emails/tokens/images |
| Silent grading | Scores never exposed in API responses during session |

---

## Data Flow: Assessment Lifecycle

```
Admin creates assessment ──► Planner generates Blueprint ──► Assessment marked active
        │
        ▼
Learner signs in (ID card + CV) ──► Session created (pending)
        │
        ▼
Identity verified ──► Session started (active) ──► Proctoring begins
        │
        ▼
Examiner routes: MCQ → Voice → Diagram → Code
        │
        ├── Each tool: generate question → learner responds → tool grades (silent)
        ├── Adaptation: score dimensions → select next difficulty
        └── Memory agent: extract evidence card → store in Qdrant
        │
        ▼
Session complete ──► Post-completion pipeline:
        ├── Session Judge aggregates grades
        ├── Radar report generated (PDF via WeasyPrint)
        ├── Email sent to learner with PDF
        └── Admin reviews flagged sessions
```

---

## Router Auto-Discovery

Feature routers are auto-discovered at startup by scanning `app.features.*` for `api.py` modules. Import failures are logged and skipped — half-finished features never crash the API. Standalone routers (`admin`, `sessions`, `proctoring`, `reports`) are registered explicitly.
