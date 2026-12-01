# Project proposal draft — Masaar (مسار)

**Hackathon:** 2026 Artificial Intelligence for Sustainable Innovation  
**Track:** Agentic AI & Autonomous Intelligent Systems  
**Deadline:** 10 December 2026

## Problem

Hiring and internship pipelines under-measure sustainability skills that matter for Arab-region roles in energy, water, climate literacy, and responsible AI. Fixed exams do not adapt, and English-only tools exclude many strong candidates.

## Solution

Masaar is an **agentic adaptive assessment**: an admin describes the skills to test; a planner agent builds a blueprint; a LangGraph **examiner routes** the learner through MCQ, voice, diagram, and code; each tool **grades itself** and adapts difficulty; a session judge produces a five-dimension radar (Thinking, Soft, Work, Digital/AI, Growth).

For this hackathon we focus the product on **Arabic + sustainability skills**, without inventing new score dimensions.

## AI methodology

| Component | Role |
|---|---|
| Planner agent | Free-text → structured Blueprint (`language` en/ar) |
| Examiner graph | Routing-only: settle → update → complete → route |
| Tool loops | Generate → answer → silent grade → memory → adapt |
| Memory agent | Evidence cards (+ optional Qdrant vectors) |
| Session judge | Holistic score + narrative; HITL when inconsistent |
| Proctoring | ID↔selfie match, camera/audio integrity events |

**Models (Groq via LiteLLM):**

- Text: `groq/openai/gpt-oss-120b`
- Vision (proctoring): `groq/qwen/qwen3.8-27b`
- STT: `groq/whisper-large-v3`
- Embeddings (local): `all-MiniLM-L6-v2`

## What runs locally vs cloud

- **Local Compose:** Postgres, Redis, Next.js, FastAPI, optional in-process pipelines.
- **Cloud:** Groq for LLM/VLM/STT.
- **Optional / disabled for demo:** Qdrant Cloud, Langfuse Cloud, E2B, Resend email.

## Real-world impact

Organizations and universities can assess green-skills employability in Arabic, with integrity monitoring and a transparent radar report for learners.

## Scalability notes (honest)

- Local code sandbox is for trusted demos; production should use E2B.
- Single-process proctoring absence grace does not share state across multiple API workers.
- Vector memory is optional; Postgres remains the source of truth for cards.

## Team / faculty (fill before submit)

- Team members (3–5): …
- University of record: …
- Faculty mentor (PhD or TA): …
- Endorsement letter: attached separately

## Deliverables checklist

- [ ] Demo video ≤ 5 min (see `DEMO_SHOT_LIST.md`)
- [ ] Public demo link
- [ ] This proposal in the application form
- [ ] Faculty endorsement letter
- [ ] Optional GitHub link
