from fastapi import APIRouter

from agents.gemini_service import GeminiConfigError, GeminiResponseError, GeminiService
from agents.models import ScoutRequest, ScoutResponse
from agents.orchestrator import AgentOrchestrator
from api.exceptions import ApiError

router = APIRouter(prefix="/agents", tags=["agents"])


@router.post("/scout", response_model=ScoutResponse)
def scout(request: ScoutRequest) -> ScoutResponse:
    try:
        gemini = GeminiService()
        return AgentOrchestrator(gemini).run(request)
    except GeminiConfigError as exc:
        raise ApiError(503, "gemini_not_configured", str(exc)) from exc
    except GeminiResponseError as exc:
        raise ApiError(502, "gemini_request_failed", str(exc)) from exc
