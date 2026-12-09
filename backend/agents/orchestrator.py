import logging
import os

from agents.decision_agent import DecisionAgent
from agents.gemini_service import LLMService
from agents.models import ClubContext, ScoutRequest, ScoutResponse
from agents.recruitment_agent import RecruitmentAgent
from agents.scouting_agent import ScoutingAgent
from tools.team_tools import get_club_context

logger = logging.getLogger(__name__)


class AgentOrchestrator:
    def __init__(
        self,
        llm: LLMService | None = None,
        recruitment: RecruitmentAgent | None = None,
        scouting: ScoutingAgent | None = None,
        decision: DecisionAgent | None = None,
    ) -> None:
        provider_services: dict[str, LLMService] = {}

        def service_for(setting: str, agent_name: str, default: str) -> LLMService:
            if llm is not None:
                service = llm
            else:
                provider = os.getenv(setting, default).strip().lower()
                if provider not in provider_services:
                    provider_services[provider] = LLMService(provider=provider)
                service = provider_services[provider]
            logger.info(
                "LLM provider assigned: agent=%s provider=%s model=%s",
                agent_name,
                service.provider,
                service.model,
            )
            return service

        self.recruitment = recruitment or RecruitmentAgent(
            service_for("RECRUITMENT_AGENT_PROVIDER", "RecruitmentAgent", "groq")
        )
        self.scouting = scouting or ScoutingAgent(
            service_for("SCOUTING_AGENT_PROVIDER", "ScoutingAgent", "groq")
        )
        self.decision = decision or DecisionAgent(
            service_for("DECISION_AGENT_PROVIDER", "DecisionAgent", "gemini")
        )

    def run(self, request: ScoutRequest) -> ScoutResponse:
        requirements = self.recruitment.run(request.brief)

        context = get_club_context(request.team_id)
        team = context["team"]
        club_context = ClubContext(
            team_id=request.team_id,
            team=team["team"],
            cluster_label=team.get("cluster_label"),
            role_strengths=context["role_strengths"],
            weakest_metrics=[
                row
                for row in context["standing"]
                if row.get("rank", 0) > (row.get("of", 20) // 2)
            ],
            report_markdown=None,
        )

        shortlist = self.scouting.run(
            team_id=request.team_id,
            requirements=requirements,
            club_context=club_context,
            candidate_limit=request.candidate_limit,
            reference_player_id=request.reference_player_id,
            min_minutes=request.min_minutes,
        )
        report = self.decision.run(
            request.brief,
            requirements,
            club_context,
            shortlist,
        )
        return ScoutResponse(
            recruitment_requirements=requirements,
            club_context=club_context,
            candidate_shortlist=shortlist,
            decision_report=report,
        )
