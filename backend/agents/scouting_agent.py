from __future__ import annotations

from agents.gemini_service import GeminiService
from agents.models import (
    CandidateEvidence,
    ClubContext,
    RecruitmentRequirements,
    ScoutingShortlist,
)
from agents.prompts.scouting import SYSTEM
from src.config import load_config
from tools.scouting_tools import role_candidates, similar_players, weakness_candidates


class ScoutingAgent:
    def __init__(self, gemini: GeminiService) -> None:
        self.gemini = gemini

    def run(
        self,
        team_id: int,
        requirements: RecruitmentRequirements,
        club_context: ClubContext,
        candidate_limit: int,
        reference_player_id: int | None,
        min_minutes: float,
    ) -> ScoutingShortlist:
        evidence_by_id: dict[int, CandidateEvidence] = {}
        sources: list[str] = []

        role = requirements.target_role
        if role:
            result = role_candidates(team_id, role, min_minutes, candidate_limit)
            sources.append("role_targets")
            for row in result["items"]:
                evidence = self._candidate_from_role(row)
                evidence_by_id[evidence.player_id] = evidence

        config = load_config()
        mapped_metrics = set(config["team_weakness_targets"])
        requested_metrics = [
            metric
            for metric in requirements.relevant_team_metrics
            if metric in mapped_metrics
        ]
        if not requested_metrics:
            weakest = sorted(
                club_context.weakest_metrics,
                key=lambda row: row.get("rank", 0),
                reverse=True,
            )
            requested_metrics = [
                str(row["metric"])
                for row in weakest
                if str(row.get("metric", "")) in mapped_metrics
            ][:2]

        for metric in requested_metrics:
            result = weakness_candidates(
                team_id,
                metric,
                min_minutes,
                candidate_limit,
            )
            sources.append(f"weakness_targets:{metric}")
            for row in result["items"]:
                evidence = self._candidate_from_weakness(row, metric)
                existing = evidence_by_id.get(evidence.player_id)
                if existing is None:
                    evidence_by_id[evidence.player_id] = evidence
                else:
                    if "role_targets" in existing.source:
                        existing.source = "role_targets + weakness_targets"
                    else:
                        existing.source += " + weakness_targets"
                    existing.supporting_evidence[
                        f"weakness_{metric}"
                    ] = evidence.supporting_evidence

        if reference_player_id is not None:
            try:
                result = similar_players(
                    reference_player_id,
                    candidate_limit,
                    min_minutes,
                )
                sources.append("player_similarity")
                for row in result["items"]:
                    existing = evidence_by_id.get(int(row["player_id"]))
                    if existing is None:
                        existing = CandidateEvidence(
                            player_id=int(row["player_id"]),
                            player_name=str(row["player_name"]),
                            team=None,
                            role=str(row["role"]),
                            minutes=float(row["minutes"]),
                            similarity_score=float(row["similarity"]),
                            coverage=float(row["coverage"]),
                            low_minutes=bool(row["low_minutes"]),
                            source="player_similarity",
                            supporting_evidence={
                                "most_similar_on": row["most_similar_on"],
                                "biggest_differences": row["biggest_differences"],
                            },
                        )
                        evidence_by_id[existing.player_id] = existing
                    else:
                        existing.source += " + player_similarity"
                        existing.similarity_score = float(row["similarity"])
                        existing.coverage = float(row["coverage"])
                        existing.low_minutes = bool(row["low_minutes"])
                        existing.supporting_evidence["similarity"] = {
                            "score": float(row["similarity"]),
                            "coverage": float(row["coverage"]),
                            "most_similar_on": row["most_similar_on"],
                            "biggest_differences": row["biggest_differences"],
                        }
            except (KeyError, ValueError):
                pass

        ordered = sorted(
            evidence_by_id.values(),
            key=lambda candidate: (
                candidate.candidate_score is not None,
                candidate.candidate_score or 0,
                candidate.similarity_score or 0,
            ),
            reverse=True,
        )[:candidate_limit]

        shortlist = ScoutingShortlist(
            candidates=ordered,
            data_sources_used=sources,
            limitations=[
                "Candidates describe historical Premier League 2015/16 data, "
                "not current availability.",
                "Candidate scores are descriptive within-role percentiles "
                "or configured profile fits.",
                "Team weakness mappings are analytical suggestions, not proven causal links.",
            ],
        )
        if not ordered:
            return shortlist

        prompt = (
            "Improve only the strengths and tradeoffs for these evidence-backed candidates.\n"
            "Do not change names, IDs, scores, teams, roles, or minutes.\n"
            f"Evidence:\n{shortlist.model_dump_json(indent=2)}\n"
            f"Recruitment requirements:\n{requirements.model_dump_json(indent=2)}\n"
        )
        try:
            refined = self.gemini.generate_structured(
                system_instruction=SYSTEM,
                prompt=prompt,
                response_type=ScoutingShortlist,
            )
        except Exception:
            return shortlist

        refined_by_id = {candidate.player_id: candidate for candidate in refined.candidates}
        for candidate in shortlist.candidates:
            text = refined_by_id.get(candidate.player_id)
            if text is not None:
                candidate.strengths = text.strengths
                candidate.weaknesses_or_tradeoffs = text.weaknesses_or_tradeoffs
        shortlist.data_sources_used = sorted(set(sources + refined.data_sources_used))
        return shortlist

    @staticmethod
    def _candidate_from_role(row: dict) -> CandidateEvidence:
        return CandidateEvidence(
            player_id=int(row["player_id"]),
            player_name=str(row.get("display_name") or row["player_name"]),
            team=row.get("team"),
            role=row.get("role"),
            minutes=float(row["minutes"]),
            candidate_score=float(row["score"]) if row.get("score") is not None else None,
            strengths=list(row.get("why") or []),
            source="role_targets",
            supporting_evidence={
                "role_rating": row.get("rating"),
                "candidate_score": row.get("score"),
                "vs_weakest": row.get("vs_weakest"),
            },
        )

    @staticmethod
    def _candidate_from_weakness(row: dict, metric: str) -> CandidateEvidence:
        return CandidateEvidence(
            player_id=int(row["player_id"]),
            player_name=str(row.get("display_name") or row["player_name"]),
            team=row.get("team"),
            role=row.get("role"),
            minutes=float(row["minutes"]),
            candidate_score=float(row["score"]) if row.get("score") is not None else None,
            strengths=list(row.get("why") or []),
            source="weakness_targets",
            supporting_evidence={
                "weakness_metric": metric,
                "candidate_score": row.get("score"),
                "contributions": row.get("why"),
            },
        )
