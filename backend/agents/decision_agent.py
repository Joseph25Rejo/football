import json

from agents.gemini_service import LLMService
from agents.models import ClubContext, DecisionReport, RecruitmentRequirements, ScoutingShortlist
from agents.prompts.decision import SYSTEM


class DecisionAgent:
    def __init__(self, llm: LLMService) -> None:
        self.llm = llm

    def run(
        self,
        brief: str,
        requirements: RecruitmentRequirements,
        club_context: ClubContext,
        shortlist: ScoutingShortlist,
    ) -> DecisionReport:
        allowed = {
            candidate.player_id: candidate
            for candidate in shortlist.candidates
        }
        if not allowed:
            return DecisionReport(
                recruitment_brief_summary=brief,
                club_context_summary=(
                    f"{club_context.team}: historical Premier League 2015/16 context."
                ),
                candidate_comparison=["No candidates met the available analytical filters."],
                ranked_recommendations=[],
                reasons=[],
                tradeoffs_and_risks=["No candidate evidence was available."],
                data_limitations=shortlist.limitations,
                final_conclusion=(
                    "No evidence-based shortlist can be produced from the available data."
                ),
            )

        club_context_prompt = club_context.model_dump(mode="json")
        weakest_fields = (
            "player_id",
            "player_name",
            "role",
            "primary_position",
            "minutes",
            "rating",
        )
        for role_strength in club_context_prompt["role_strengths"]:
            weakest = role_strength.get("weakest")
            if isinstance(weakest, dict):
                role_strength["weakest"] = {
                    field: weakest[field]
                    for field in weakest_fields
                    if field in weakest
                }

        prompt = (
            "Create an evidence-based recruitment report.\n"
            "Only use candidate IDs and names present in the supplied shortlist.\n"
            "Do not change or calculate numerical scores.\n"
            f"Recruitment brief:\n{brief}\n\n"
            f"Recruitment requirements:\n{requirements.model_dump_json(indent=2)}\n\n"
            f"Club context:\n{json.dumps(club_context_prompt, indent=2, ensure_ascii=False)}\n\n"
            f"Candidate evidence:\n{shortlist.model_dump_json(indent=2)}\n"
        )
        report = self.llm.generate_structured(
            system_instruction=SYSTEM,
            prompt=prompt,
            response_type=DecisionReport,
            request_name="decision_agent",
        )

        report.ranked_recommendations = [
            recommendation
            for recommendation in report.ranked_recommendations
            if recommendation.player_id in allowed
        ]
        valid_ids = {recommendation.player_id for recommendation in report.ranked_recommendations}
        if len(valid_ids) != len(report.ranked_recommendations):
            report.ranked_recommendations = [
                recommendation
                for recommendation in report.ranked_recommendations
                if recommendation.player_id in valid_ids
            ]

        report.ranked_recommendations.sort(key=lambda recommendation: recommendation.rank)
        for rank, recommendation in enumerate(report.ranked_recommendations, start=1):
            candidate = allowed[recommendation.player_id]
            recommendation.player_name = candidate.player_name
            recommendation.rank = rank
        return report
