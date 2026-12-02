"""Build adaptive next-question plans for diagram generation."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlmodel.ext.asyncio.session import AsyncSession

from app.features.diagram.models import DiagramResponse
from app.shared.adaptive_plan import (
    build_next_plan,
    mastery_from_binary_outcomes,
    next_focus_dimension,
    normalize_difficulty,
)


async def build_diagram_next_plan(
    db: AsyncSession,
    *,
    session_id: str,
    next_index: int,
    memory_summary: str = "",
    admin_config: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Derive difficulty, focus, and avoid-lists from prior diagram answers."""
    result = await db.execute(
        select(DiagramResponse)
        .where(DiagramResponse.session_id == session_id)
        .options(selectinload(DiagramResponse.question))
        .order_by(DiagramResponse.id)
    )
    rows = list(result.scalars().all())
    prior_questions: list[str] = []
    prior_labels: list[str] = []
    used_dimensions: list[str | None] = []
    outcomes: list[bool] = []
    current_difficulty = "beginner"

    for row in rows:
        question = row.question
        if question is None:
            continue
        prior_questions.append(question.prompt)
        prior_labels.append(question.correct_label)
        dim = question.dimension.value if question.dimension is not None else None
        used_dimensions.append(dim)
        current_difficulty = normalize_difficulty(question.difficulty)
        if row.score is not None:
            outcomes.append(float(row.score) >= 0.5)

    cfg = admin_config or {}
    tool_cfg = cfg.get("diagram") if isinstance(cfg.get("diagram"), dict) else {}
    max_difficulty = (
        tool_cfg.get("max_difficulty")
        or cfg.get("max_difficulty")
        or "advanced"
    )
    mastery = mastery_from_binary_outcomes(outcomes[-5:])
    focus = next_focus_dimension(used_dimensions)

    return build_next_plan(
        next_question_index=next_index,
        session_id=session_id,
        memory_summary=memory_summary,
        current_difficulty=current_difficulty,
        mastery_level=mastery,
        max_difficulty=str(max_difficulty),
        next_dimension=focus,
        prior_questions=prior_questions[-12:],
        prior_answers=prior_labels[-12:],
    )


__all__ = ["build_diagram_next_plan"]
