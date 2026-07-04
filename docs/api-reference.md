# API Reference

## Base URL

All API routes are served under `http://localhost:8000` in development.

## Authentication

Two auth schemes exist:

| Scheme | Token Format | Usage |
|---|---|---|
| **Learner Session** | Opaque bearer token (returned by sign-in) | `Authorization: Bearer <token>` |
| **Admin JWT** | HS256 JWT (from `/api/v1/auth/token`) | `Authorization: Bearer <token>` |

---

## Health

### `GET /health`

Reports service health including database and Qdrant connectivity.

**Response:**
```json
{
  "status": "ok",
  "db": true,
  "qdrant": true
}
```

---

## Admin

### `POST /api/v1/auth/token`

Admin login. Returns a JWT for subsequent admin requests.

**Body:**
```json
{
  "username": "admin",
  "password": "secret"
}
```

**Response (201):**
```json
{
  "access_token": "eyJ...",
  "token_type": "bearer"
}
```

### `GET /api/v1/admin/assessments`

List all assessments. _Admin only._

### `POST /api/v1/admin/assessments`

Create a new assessment. _Admin only._

**Body:**
```json
{
  "title": "Full-Stack Developer Assessment",
  "prompt": "Test senior full-stack development skills...",
  "tool_config": { "mcq": true, "voice": false, "diagram": true, "code": true },
  "blueprint_json": {},
  "status": "draft",
  "cv_required": true
}
```

### `GET /api/v1/admin/assessments/{assessment_id}`

Get a single assessment. _Admin only._

### `PATCH /api/v1/admin/assessments/{assessment_id}`

Update an assessment. _Admin only._

### `POST /api/v1/admin/assessments/{assessment_id}/generate-blueprint`

Run the planner agent to generate an AI blueprint from the assessment's prompt and tool config. Marks the assessment as `active`. _Admin only._

**Response:**
```json
{
  "assessment_id": "uuid",
  "title": "Assessment Title",
  "blueprint": {
    "title": "...",
    "description": "...",
    "tools": {
      "mcq": { "enabled": true, "question_count": 3, ... },
      "code": { "enabled": true, "question_count": 2, ... }
    },
    "skill_dimensions": ["thinking", "soft", "work", "digital_ai", "growth"],
    "total_questions": 5,
    "session_time_limit_seconds": 3600
  },
  "shareable_link": "/assessment/{assessment_id}"
}
```

### `GET /api/v1/admin/assessments/{assessment_id}/link`

Return the shareable learner link for a published assessment. _Admin only._

### `GET /api/v1/admin/sessions/{session_id}/integrity-summary`

Integrity snapshot with proctoring details. _Admin only._

### `GET /api/v1/admin/sessions/pending-review`

List sessions awaiting admin review of judge/grading results. _Admin only._

### `GET /api/v1/admin/sessions/{session_id}/judge-review`

Return the held judge review payload for admin inspection. _Admin only._

### `POST /api/v1/admin/sessions/{session_id}/judge-review/approve`

Approve held judge results, finalize grading, and trigger report/email. _Admin only._

---

## Sessions

### `GET /api/v1/sessions/intake-config/{assessment_id}`

Return learner-safe assessment config before sign-in. No auth required.

### `GET /api/v1/sessions/dimensions`

Return the platform's five skill dimensions with labels and descriptions. Public.

### `POST /api/v1/sessions/sign-in`

Create a pending learner session. Accepts `multipart/form-data`.

**Fields:**
- `assessment_id` (string, required)
- `learner_profile` (JSON string, required)
- `id_card_image` (file, required, image/jpg or image/png)
- `cv_file` (file, optional, application/pdf)

**Response (201):**
```json
{
  "session_id": "uuid",
  "access_token": "opaque-bearer-token"
}
```

### `GET /api/v1/sessions`

List completed/pending-review sessions for an assessment. _Admin only._

Query parameter: `assessment_id` (required)

### `GET /api/v1/sessions/me`

Get the current session from the bearer token.

### `POST /api/v1/sessions/{session_id}/start`

Start a session (transition from `pending` to `active`). Requires bearer token.

### `POST /api/v1/sessions/{session_id}/complete`

Complete a session. Triggers the post-completion pipeline (judge → report → email).

### `POST /api/v1/sessions/{session_id}/respond`

Advance the examiner after answering a question. Returns the next tool to render.

**Body:**
```json
{
  "tool": "mcq",
  "action": "next"
}
```

**Response:**
```json
{
  "current_tool": "voice",
  "next_tool_info": {
    "tool": "voice",
    "difficulty": "intermediate",
    "question_number": 2,
    "total_for_tool": 3,
    "max_questions": 3,
    "time_limit_seconds": 180
  },
  "is_complete": false
}
```

Actions: `"next"` (advance one question), `"complete_tool"` (skip remaining), `"start"` (initial fetch).

---

## Voice Tool

### `GET /voice/health`

### `POST /voice/sessions`

Create a voice interview session.

### `WebSocket /voice/sessions/{voice_session_id}/stream`

Stream binary audio frames for real-time transcription. Sends JSON messages:

```json
{"type": "transcript_delta", "text": "partial transcript", "is_final": false}
{"type": "session_complete", "final_transcript": "full transcript..."}
```

### `GET /voice/sessions/{voice_session_id}/transcript`

Return all stored transcript chunks.

### `POST /voice/sessions/{voice_session_id}/end`

End a voice session and return the assembled transcript.

### `POST /voice/adaptive/sessions`

Create a new voice session for the adaptive loop. Returns a `voice_session_id`.

### `POST /voice/adaptive/sessions/{voice_session_id}/process`

Run the full adaptive loop for a completed voice session. Silent grading — returns only learner-safe navigation data.

### `GET /voice/adaptive/sessions/{session_id}/analysis`

Return the current analysis state (mastery level, focus dimension).

---

## MCQ Tool

### `GET /mcq/health`

### `POST /mcq/questions`

Create a question. _Admin only._

**Body:**
```json
{
  "question_text": "What is a closure in JavaScript?",
  "correct_option": "A",
  "options": [
    {"label": "A", "text": "A function with access to its outer scope"},
    {"label": "B", "text": "A closed function"}
  ],
  "difficulty": "intermediate"
}
```

### `GET /mcq/questions/{question_id}`

Return question details (admin). _Admin only._

### `POST /mcq/submit`

Submit a non-adaptive MCQ answer (standalone mode).

### `GET /mcq/sessions/{session_id}/pending-question`

Poll for the next learner-safe MCQ after async generation.

### `POST /mcq/sessions/{session_id}/start`

Kick off first-question generation for adaptive MCQ session.

### `POST /mcq/sessions/{session_id}/answer`

Submit an adaptive MCQ answer. Silent grading.

---

## Diagram Tool

### `GET /diagram/health`

### `POST /diagram/questions`

Create a diagram question. _Admin only._

### `GET /diagram/questions/{question_id}`

_Admin only._

### `GET /diagram/sessions/{session_id}/pending-question`

Poll for next diagram question after async generation.

### `POST /diagram/sessions/{session_id}/start`

Start adaptive diagram session.

### `POST /diagram/sessions/{session_id}/answer`

Submit an adaptive diagram answer. Silent grading.

---

## Code Tool

### `GET /api/v1/code/languages`

Return supported languages with Monaco editor config.

**Response:**
```json
[
  {"id": "python", "label": "Python", "monaco_language": "python"},
  {"id": "javascript", "label": "JavaScript", "monaco_language": "javascript"}
]
```

### `POST /api/v1/code/challenges`

Create a code challenge.

### `GET /api/v1/code/challenges`

List all challenges.

### `GET /api/v1/code/challenges/{challenge_id}`

Get challenge details (learner view — hides test cases).

### `POST /api/v1/code/submissions`

Submit code for execution in E2B sandbox.

### `GET /api/v1/code/submissions/{submission_id}`

Get submission result.

### `POST /api/v1/code/adaptive-submit`

Submit code within the adaptive assessment flow.

### `POST /api/v1/code/generate-challenge`

Generate a challenge via LLM within the adaptive flow.

---

## Proctoring

### `GET /api/v1/proctoring/health`

### `POST /api/v1/proctoring/events`

Record a proctoring integrity event.

### `POST /api/v1/proctoring/events/batch`

Record multiple integrity events in one request.

### `GET /api/v1/proctoring/sessions/{session_id}/policy`

Return enabled checks and severity defaults for the integrity monitor.

### `GET /api/v1/proctoring/sessions/{session_id}/events`

List all integrity events for a session.

### `GET /api/v1/proctoring/sessions/{session_id}/integrity`

Return verification status and events for a session.

### `POST /api/v1/proctoring/sessions/{session_id}/verify-identity`

Verify learner identity with a face match before assessment start.

### `POST /api/v1/proctoring/sessions/{session_id}/analyze-camera`

Analyze a live webcam frame with the vision model and record violations.

### `POST /api/v1/proctoring/sessions/{session_id}/analyze-audio`

Evaluate microphone signal metrics and record audio violations.

---

## Reports

### `GET /api/v1/reports/sessions/{session_id}/radar`

Return a five-dimension radar report for a completed assessment session.

Requires admin JWT or the owning learner session bearer token. Mid-session partial scores are never returned (silent grading).

**Response:**
```json
{
  "session_id": "uuid",
  "assessment_id": "uuid",
  "learner_name": "Jane Doe",
  "dimensions": [
    {"name": "thinking", "label": "Thinking", "score": 8, "description": "..."},
    {"name": "soft", "label": "Soft", "score": 6, "description": "..."},
    {"name": "work", "label": "Work", "score": 7, "description": "..."},
    {"name": "digital_ai", "label": "Digital / AI", "score": 9, "description": "..."},
    {"name": "growth", "label": "Growth", "score": 5, "description": "..."}
  ],
  "strengths": [...],
  "growth_areas": [...],
  "evidence_highlights": [...],
  "integrity_snapshot": {...},
  "completed_at": "2025-01-01T00:00:00Z"
}
```

---

## Error Responses

All endpoints return standard HTTP error codes:

| Code | Meaning |
|---|---|
| 400 | Bad request (e.g., session_id mismatch) |
| 403 | Forbidden (session mismatch, inactive assessment) |
| 404 | Resource not found |
| 409 | Conflict (e.g., session not startable, not awaiting review) |
| 422 | Unprocessable entity (validation error, planner failure) |
| 429 | Rate limited |
| 500 | Internal server error |
