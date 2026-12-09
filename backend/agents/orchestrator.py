from agents.decision_agent import DecisionAgent
from agents.gemini_service import GeminiService
from agents.models import ClubContext, ScoutRequest, ScoutResponse
from agents.recruitment_agent import RecruitmentAgent
from agents.scouting_agent import ScoutingAgent
from tools.team_tools import get_club_context


class AgentOrchestrator:
    def __init__(
        self,
        gemini: GeminiService,
        recruitment: RecruitmentAgent | None = None,
        scouting: ScoutingAgent | None = None,
        decision: DecisionAgent | None = None,
    ) -> None:
        self.recruitment = recruitment or RecruitmentAgent(gemini)
        self.scouting = scouting or ScoutingAgent(gemini)
        self.decision = decision or DecisionAgent(gemini)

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
