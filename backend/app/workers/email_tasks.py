"""Celery tasks: email radar report PDF to learner and admin via Resend."""

from __future__ import annotations

from datetime import datetime
from html import escape
from typing import Any

import resend
from weasyprint import HTML

from app.config import get_settings
from app.core.logging import get_logger
from app.workers.celery_app import celery_app

_logger = get_logger(__name__)
_EMAIL_TASK_OPTS: dict[str, object] = {
    "autoretry_for": (Exception,),
    "retry_backoff": True,
    "retry_backoff_max": 60,
    "retry_jitter": True,
    "max_retries": 3,
    "time_limit": 300,
    "soft_time_limit": 270,
}


def _resend_configured() -> bool:
    settings = get_settings()
    return bool(settings.RESEND_API_KEY.get_secret_value().strip())


def _score_bar(score: int | None) -> str:
    if score is None:
        return '<div class="bar"><div class="bar-fill" style="width:0%"></div></div>'
    pct = max(0, min(100, score * 10))
    return f'<div class="bar"><div class="bar-fill" style="width:{pct}%"></div></div>'


def _score_text(score: object) -> str:
    return f"{score}/10" if isinstance(score, int) else "Not assessed"


def _build_report_html(report: dict[str, Any]) -> str:
    """Build an HTML document from the radar report data for PDF conversion.

    Summary and evidence text come from LLM output, so every interpolated value
    is HTML-escaped before WeasyPrint renders it.
    """
    dims = report.get("dimensions", [])
    dim_rows = "".join(
        f"""<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-weight:500">{escape(str(d.get("label", d.get("name", ""))))}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:center">{_score_text(d.get("score"))}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb">{_score_bar(d.get("score"))}</td>
        </tr>"""
        for d in dims
    )

    strengths = report.get("strengths", [])
    growth = report.get("growth_areas", [])
    highlights = report.get("evidence_highlights", [])
    tools = report.get("tools_used", [])
    overall = report.get("overall_score")
    questions = report.get("questions_answered", 0)

    def _items(values: list[Any]) -> str:
        return "<ul>" + "".join(f"<li>{escape(str(v))}</li>" for v in values) + "</ul>"

    strengths_html = (
        _items(strengths) if strengths else '<p style="color:#9ca3af">None identified</p>'
    )
    growth_html = (
        _items(growth) if growth else '<p style="color:#9ca3af">None identified</p>'
    )
    highlights_html = (
        _items(highlights)
        if highlights
        else '<p style="color:#9ca3af">No highlights recorded</p>'
    )

    tools_str = escape(", ".join(tools)) if tools else "assessment"
    summary = escape(str(report.get("summary", "")))
    session_label = escape(str(report.get("session_id", ""))[:8])
    overall_text = _score_text(overall)

    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8">
<style>
  @page {{ margin: 2cm; }}
  body {{ font-family: 'DejaVu Sans', sans-serif; color: #1f2937; font-size: 11pt; line-height: 1.5; }}
  h1 {{ font-size: 18pt; color: #111827; margin-bottom: 4px; }}
  .subtitle {{ color: #6b7280; font-size: 10pt; margin-bottom: 20px; }}
  h2 {{ font-size: 14pt; color: #111827; border-bottom: 2px solid #3b82f6; padding-bottom: 4px; margin-top: 24px; }}
  table {{ width: 100%; border-collapse: collapse; margin: 8px 0; }}
  th {{ background: #f3f4f6; padding: 8px 12px; text-align: left; font-weight: 600; font-size: 10pt; }}
  .bar {{ height: 10px; border-radius: 5px; background: #e5e7eb; }}
  .bar-fill {{ height: 10px; border-radius: 5px; background: #3b82f6; }}
  .overall {{ font-size: 16pt; font-weight: 700; color: #2563eb; }}
  ul {{ margin: 4px 0; padding-left: 20px; }}
  li {{ margin: 2px 0; }}
  .footer {{ margin-top: 30px; color: #9ca3af; font-size: 8pt; border-top: 1px solid #e5e7eb; padding-top: 8px; }}
</style>
</head><body>
<h1>Masaar Assessment Report</h1>
<p class="subtitle">Session {session_label}&#x2026; &middot; Generated {datetime.now().strftime("%B %d, %Y")}</p>

<h2>Overall Score</h2>
<p class="overall">{overall_text}</p>
<p>{summary}</p>

<h2>Skill Dimensions</h2>
<table><thead><tr><th style="width:40%">Dimension</th><th style="width:20%">Score</th><th style="width:40%"></th></tr></thead>
<tbody>{dim_rows}</tbody></table>

<h2>Key Insights</h2>
<table><tr><td style="width:50%;vertical-align:top">
  <p style="font-weight:600;color:#059669">Strengths</p>
  {strengths_html}</td>
<td style="width:50%;vertical-align:top">
  <p style="font-weight:600;color:#d97706">Areas to Develop</p>
  {growth_html}</td></tr></table>

<h2>Evidence Highlights</h2>
{highlights_html}

<p style="margin-top:12px;color:#6b7280;font-size:9pt">{questions} questions across {tools_str} tools.</p>

<div class="footer">Masaar &middot; Adaptive Assessment Platform</div>
</body></html>"""


def generate_radar_pdf(report: dict[str, Any]) -> bytes:
    """Render the radar report as a PDF byte string."""
    html_str = _build_report_html(report)
    return HTML(string=html_str).write_pdf()


@celery_app.task(name="reports.email_session_report", **_EMAIL_TASK_OPTS)
def send_session_report_email(
    report: dict[str, Any],
    *,
    learner_email: str | None = None,
    admin_email: str | None = None,
) -> dict[str, str]:
    """Email PDF radar report via Resend.

    When the session is ``pending_admin_review`` (HITL judge gate) the learner
    is not emailed yet; the admin gets a review notice instead and the report
    goes out after approval. Skips when ``RESEND_API_KEY`` is unset. Sends use
    Resend idempotency keys so Celery retries never deliver twice.
    """
    session_id = report.get("session_id", "unknown")
    if report.get("status") == "pending_admin_review":
        return _notify_admin_review_pending(
            session_id,
            admin_email=admin_email,
            review_reason=str(report.get("review_reason") or ""),
        )
    if not _resend_configured():
        _logger.warning(
            "email_task_skipped", reason="RESEND_API_KEY not set", session_id=session_id
        )
        return {
            "session_id": session_id,
            "status": "skipped",
            "reason": "resend_not_configured",
        }

    recipients = [addr for addr in (learner_email, admin_email) if addr]
    if not recipients:
        _logger.warning(
            "email_task_skipped", reason="no recipients", session_id=session_id
        )
        return {
            "session_id": session_id,
            "status": "skipped",
            "reason": "no_recipients",
        }

    try:
        pdf_bytes = generate_radar_pdf(report)
    except Exception as exc:
        _logger.exception(
            "pdf_generation_failed", session_id=session_id, error=str(exc)
        )
        return {
            "session_id": session_id,
            "status": "failed",
            "reason": f"pdf_generation_error: {exc}",
        }

    settings = get_settings()
    resend.api_key = settings.RESEND_API_KEY.get_secret_value()
    from_addr = settings.RESEND_FROM

    try:
        response = resend.Emails.send(
            {
                "from": from_addr,
                "to": recipients,
                "subject": "Your Masaar Assessment Report",
                "html": "<p>Your assessment report is attached.</p>",
                "attachments": [
                    {
                        "filename": "masaar-report.pdf",
                        "content": list(pdf_bytes),
                    }
                ],
            },
            {"idempotency_key": f"masaar-report-{session_id}"},
        )
    except Exception as exc:
        _logger.exception("email_task_failed", session_id=session_id, error=str(exc))
        raise

    _logger.info(
        "email_task_sent",
        session_id=session_id,
        recipients=recipients,
        resend_id=response.get("id"),
    )
    return {
        "session_id": session_id,
        "status": "sent",
        "recipients": ",".join(recipients),
    }


def _notify_admin_review_pending(
    session_id: str,
    *,
    admin_email: str | None,
    review_reason: str,
) -> dict[str, str]:
    """Tell the admin a report is held for review (no scores in the email)."""
    _logger.warning(
        "report_held_for_admin_review",
        session_id=session_id,
        admin_notified=bool(admin_email and _resend_configured()),
    )
    if not admin_email or not _resend_configured():
        return {
            "session_id": session_id,
            "status": "skipped",
            "reason": "pending_admin_review",
        }

    settings = get_settings()
    resend.api_key = settings.RESEND_API_KEY.get_secret_value()
    review_url = f"{settings.PUBLIC_BASE_URL.rstrip('/')}/admin"
    reason_html = (
        f"<p><strong>Reason:</strong> {escape(review_reason)}</p>" if review_reason else ""
    )
    try:
        resend.Emails.send(
            {
                "from": settings.RESEND_FROM,
                "to": [admin_email],
                "subject": "Masaar report waiting for your review",
                "html": (
                    f"<p>The automated judge held session <code>{escape(session_id)}</code> "
                    "for review. The learner's report is emailed after you approve it.</p>"
                    f"{reason_html}"
                    f'<p><a href="{escape(review_url)}">Open the admin dashboard</a></p>'
                ),
            },
            {"idempotency_key": f"masaar-review-{session_id}"},
        )
    except Exception as exc:
        _logger.exception("review_notice_failed", session_id=session_id, error=str(exc))
        raise
    return {"session_id": session_id, "status": "review_notice_sent"}


def _celery_pipelines_enabled() -> bool:
    from app.workers.pipeline_dispatch import celery_pipelines_enabled

    return celery_pipelines_enabled()


async def _run_post_completion_in_process(
    session_id: str,
    *,
    learner_email: str | None,
    admin_email: str | None,
) -> None:
    """Run judge->build->email chain in-process when Celery is disabled."""
    from app.workers.report_tasks import build_session_radar, run_session_judge

    judge_result = await run_session_judge(session_id)
    report_result = await build_session_radar(judge_result)
    send_session_report_email(
        report_result,
        learner_email=learner_email,
        admin_email=admin_email,
    )


async def _run_finalize_in_process(
    session_id: str,
    *,
    learner_email: str | None,
    admin_email: str | None,
) -> None:
    """Run finalize->email chain in-process when Celery is disabled."""
    from app.workers.report_tasks import build_session_radar

    report_result = await build_session_radar(session_id)
    send_session_report_email(
        report_result,
        learner_email=learner_email,
        admin_email=admin_email,
    )


def schedule_post_completion_pipeline(
    session_id: str,
    *,
    learner_email: str | None = None,
) -> None:
    """Chain judge->report->email. Falls back to in-process when Celery is off."""
    settings = get_settings()
    admin_email = settings.ADMIN_REPORT_EMAIL.strip() or None

    if _celery_pipelines_enabled():
        judge = celery_app.signature("reports.run_session_judge", args=[session_id])
        build = celery_app.signature("reports.build_session_radar")
        email = celery_app.signature(
            "reports.email_session_report",
            kwargs={
                "learner_email": learner_email,
                "admin_email": admin_email,
            },
        )
        (judge | build | email).apply_async()
        return

    _logger.info(
        "post_completion_pipeline_in_process",
        session_id=session_id,
        reason="CELERY_PIPELINES disabled",
    )
    from app.core.background_tasks import schedule_background

    schedule_background(
        _run_post_completion_in_process(
            session_id,
            learner_email=learner_email,
            admin_email=admin_email,
        ),
        key=f"post_completion:{session_id}",
        force=True,
    )


def schedule_finalize_after_judge_approval(
    session_id: str,
    *,
    learner_email: str | None = None,
) -> None:
    """Chain report build + email after admin approval. In-process fallback."""
    settings = get_settings()
    admin_email = settings.ADMIN_REPORT_EMAIL.strip() or None

    if _celery_pipelines_enabled():
        finalize = celery_app.signature(
            "reports.finalize_approved_session",
            args=[session_id],
        )
        email = celery_app.signature(
            "reports.email_session_report",
            kwargs={
                "learner_email": learner_email,
                "admin_email": admin_email,
            },
        )
        (finalize | email).apply_async()
        return

    _logger.info(
        "finalize_pipeline_in_process",
        session_id=session_id,
        reason="CELERY_PIPELINES disabled",
    )
    from app.core.background_tasks import schedule_background

    schedule_background(
        _run_finalize_in_process(
            session_id,
            learner_email=learner_email,
            admin_email=admin_email,
        ),
        key=f"finalize:{session_id}",
        force=True,
    )


__all__ = [
    "schedule_finalize_after_judge_approval",
    "schedule_post_completion_pipeline",
    "send_session_report_email",
]
