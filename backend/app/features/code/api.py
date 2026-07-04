"""REST API routes for the code execution feature."""

from fastapi import APIRouter, Depends, Request
from sqlmodel.ext.asyncio.session import AsyncSession

from app.core.deps import get_db
from app.core.limiter import llm_limit, polling_limit, standard_limit
from app.features.code import service
from app.features.code.languages import SUPPORTED_LANGUAGES, get_language_config
from app.features.code.schemas import (
    AdaptiveSubmitRequest,
    AdaptiveSubmitResponse,
    ChallengeCreate,
    ChallengeListItem,
    ChallengeRead,
    GenerateChallengeRequest,
    GenerateChallengeResponse,
    SubmissionCreate,
    SubmissionRead,
)

router = APIRouter(prefix="/api/v1/code", tags=["code"])


@router.get("/languages")
@standard_limit
async def list_supported_languages(request: Request) -> list[dict[str, str]]:
    return [
        {
            "id": lang,
            "label": get_language_config(lang).label,
            "monaco_language": get_language_config(lang).monaco_language,
        }
        for lang in SUPPORTED_LANGUAGES
    ]


@router.post("/challenges", response_model=ChallengeRead, status_code=201)
@standard_limit
async def create_challenge(
    request: Request,
    payload: ChallengeCreate,
    db: AsyncSession = Depends(get_db),
) -> ChallengeRead:
    return await service.create_challenge(db, payload)


@router.get("/challenges", response_model=list[ChallengeListItem])
@standard_limit
async def list_challenges(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> list[ChallengeListItem]:
    return await service.list_challenges(db)


@router.get("/challenges/{challenge_id}", response_model=ChallengeRead)
@standard_limit
async def get_challenge(
    request: Request,
    challenge_id: int,
    db: AsyncSession = Depends(get_db),
) -> ChallengeRead:
    return await service.get_challenge(db, challenge_id, learner_view=True)


@router.post("/submissions", response_model=SubmissionRead, status_code=201)
@standard_limit
async def create_submission(
    request: Request,
    payload: SubmissionCreate,
    db: AsyncSession = Depends(get_db),
) -> SubmissionRead:
    return await service.submit_code(db, payload)


@router.get("/submissions/{submission_id}", response_model=SubmissionRead)
@polling_limit
async def get_submission(
    request: Request,
    submission_id: int,
    db: AsyncSession = Depends(get_db),
) -> SubmissionRead:
    return await service.get_submission(db, submission_id)


@router.post("/adaptive-submit", response_model=AdaptiveSubmitResponse, status_code=201)
@standard_limit
async def adaptive_submit(
    request: Request,
    payload: AdaptiveSubmitRequest,
    db: AsyncSession = Depends(get_db),
) -> AdaptiveSubmitResponse:
    return await service.adaptive_submit(db, payload)


@router.post("/generate-challenge", response_model=GenerateChallengeResponse, status_code=201)
@llm_limit
async def generate_challenge(
    request: Request,
    payload: GenerateChallengeRequest,
    db: AsyncSession = Depends(get_db),
) -> GenerateChallengeResponse:
    return await service.generate_challenge(db, payload)
