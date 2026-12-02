"""Personal-data minimisation and retention for learner sessions.

Two tiers:

* **Biometrics** (national-ID photo) are only needed to verify identity during
  the session, so they are erased as soon as the session completes.
* **Other personal data** (name, email, CV context, voice transcripts) stay
  until the report has been delivered, then are erased after
  ``PII_RETENTION_DAYS``. Scores, rubric results and anonymised evidence are
  kept so reports remain reproducible.

A periodic sweep enforces both tiers for sessions that never reached the
completion endpoint (expired, abandoned, judged by the worker).
"""

from __future__ import annotations

import asyncio
import json
from datetime import datetime, timedelta, timezone

from sqlalchemy import or_, update
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import get_settings
from app.core.database import async_session
from app.core.logging import get_logger
from app.sessions.models import AssessmentSession

_logger = get_logger(__name__)

#: Learner profile keys kept after erasure; everything else is removed.
_RETAINED_PROFILE_KEYS = frozenset({"role", "level", "target_skills", "consent_given", "language"})

_TERMINAL_STATUSES = ("completed", "expired", "pending_review")


def _profile(raw: str | None) -> dict:
    try:
        parsed = json.loads(raw or "{}")
    except json.JSONDecodeError:
        return {}
    return parsed if isinstance(parsed, dict) else {}


def scrub_session_biometrics(session: AssessmentSession) -> bool:
    """Drop the stored ID-card image. Returns True when something was removed."""
    if session.id_card_image_b64 is None:
        return False
    session.id_card_image_b64 = None
    return True


def _judge_review_pending(session: AssessmentSession) -> bool:
    return "pending_admin_review" in (session.judge_review_json or "")


async def erase_session_personal_data(db: AsyncSession, session: AssessmentSession) -> None:
    """Erase identifying data for one session; scores and evidence remain."""
    from app.features.voice.models import VoiceSession, VoiceTranscript

    scrub_session_biometrics(session)
    profile = _profile(session.learner_profile_json)
    if not profile.get("pii_erased_at"):
        kept = {key: value for key, value in profile.items() if key in _RETAINED_PROFILE_KEYS}
        kept["name"] = "Erased learner"
        kept["pii_erased_at"] = datetime.now(timezone.utc).isoformat()
        session.learner_profile_json = json.dumps(kept)

    voice_ids = select(VoiceSession.id).where(VoiceSession.session_id == session.id)
    await db.execute(
        update(VoiceTranscript)
        .where(VoiceTranscript.voice_session_id.in_(voice_ids))
        .values(transcript_text="")
    )
    db.add(session)
    _logger.info("session_personal_data_erased", session_id=session.id)


async def sweep_personal_data(now: datetime | None = None) -> dict[str, int]:
    """Enforce retention for every session. Safe to run concurrently."""
    settings = get_settings()
    now = now or datetime.now(timezone.utc)
    cutoff = now - timedelta(days=max(0, settings.PII_RETENTION_DAYS))
    scrubbed = erased = 0

    async with async_session() as db:
        biometric_rows = (
            await db.exec(
                select(AssessmentSession).where(
                    AssessmentSession.id_card_image_b64.is_not(None),
                    or_(
                        AssessmentSession.status.in_(_TERMINAL_STATUSES),
                        AssessmentSession.created_at < cutoff,
                    ),
                )
            )
        ).all()
        for session in biometric_rows:
            if scrub_session_biometrics(session):
                db.add(session)
                scrubbed += 1

        expired_rows = (
            await db.exec(
                select(AssessmentSession).where(
                    or_(
                        AssessmentSession.completed_at < cutoff,
                        AssessmentSession.created_at < cutoff - timedelta(days=1),
                    ),
                    AssessmentSession.learner_profile_json.not_like('%"pii_erased_at"%'),
                )
            )
        ).all()
        for session in expired_rows:
            if _judge_review_pending(session):
                continue
            await erase_session_personal_data(db, session)
            erased += 1

        await db.commit()

    if scrubbed or erased:
        _logger.info("pii_sweep_complete", biometrics_scrubbed=scrubbed, sessions_erased=erased)
    return {"biometrics_scrubbed": scrubbed, "sessions_erased": erased}


async def run_pii_sweep_forever() -> None:
    """Background loop started by the API lifespan."""
    interval = max(1, get_settings().PII_SWEEP_INTERVAL_HOURS) * 3600
    while True:
        try:
            await sweep_personal_data()
        except Exception as exc:  # noqa: BLE001 - retry on the next tick
            _logger.warning("pii_sweep_failed", error=str(exc))
        await asyncio.sleep(interval)


__all__ = [
    "erase_session_personal_data",
    "run_pii_sweep_forever",
    "scrub_session_biometrics",
    "sweep_personal_data",
]
