from fastapi import APIRouter

from agents.gemini_service import LLMConfigError, LLMResponseError
from agents.models import ScoutRequest, ScoutResponse
from agents.orchestrator import AgentOrchestrator
from api.exceptions import ApiError

router = APIRouter(prefix="/agents", tags=["agents"])


@router.post("/scout", response_model=ScoutResponse)
def scout(request: ScoutRequest) -> ScoutResponse:
    try:
        return AgentOrchestrator().run(request)
    except LLMConfigError as exc:
        raise ApiError(503, "llm_not_configured", str(exc)) from exc
    except LLMResponseError as exc:
        raise ApiError(502, "llm_request_failed", str(exc)) from exc
