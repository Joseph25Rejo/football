from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from agents.decision_agent import DecisionAgent
from agents.gemini_service import GeminiResponseError, GeminiService
from agents.models import (
    CandidateEvidence,
    CandidateRecommendation,
    ClubContext,
    DecisionReport,
    RecruitmentRequirements,
    ScoutingShortlist,
)
from agents.orchestrator import AgentOrchestrator
from agents.recruitment_agent import RecruitmentAgent
from agents.scouting_agent import ScoutingAgent
from api.main import app


class SequenceGemini:
    def __init__(self, responses):
        self.responses = iter(responses)
        self.calls = []

    def generate_structured(self, *, system_instruction, prompt, response_type):
        self.calls.append((system_instruction, prompt, response_type))
        return next(self.responses)


def test_recruitment_agent_extracts_structured_requirements():
    gemini = SequenceGemini([
        RecruitmentRequirements(
            target_role="CM",
            explicit_requirements=["Progress the ball"],
            tactical_requirements=["Possession-oriented team"],
            relevant_team_metrics=["prog_actions_per_100_passes"],
            assumptions=["Defensive contribution is required"],
            missing_information=["Minimum minutes"],
        )
    ])
    result = RecruitmentAgent(gemini).run(
        "We need a midfielder who progresses the ball and defends."
    )
    assert result.target_role == "CM"
    assert "Progress the ball" in result.explicit_requirements


def test_recruitment_agent_handles_ambiguous_role():
    gemini = SequenceGemini([
        RecruitmentRequirements(
            target_role=None,
            role_uncertain=True,
            ambiguity_notes=["Brief could fit CM or AM_W"],
        )
    ])
    result = RecruitmentAgent(gemini).run("We need a creative midfielder.")
    assert result.target_role is None
    assert result.role_uncertain


def test_scouting_agent_invokes_role_tools_and_empty_results(monkeypatch):
    gemini = SequenceGemini([])
    monkeypatch.setattr(
        "agents.scouting_agent.role_candidates",
        lambda *_args: {"items": [], "weakest_starter_rating": None},
    )
    monkeypatch.setattr(
        "agents.scouting_agent.weakness_candidates",
        lambda *_args: {"items": [], "team": "Test"},
    )
    agent = ScoutingAgent(gemini)
    result = agent.run(
        team_id=1,
        requirements=RecruitmentRequirements(
            target_role="CM",
            relevant_team_metrics=["prog_actions_per_100_passes"],
        ),
        club_context=ClubContext(team_id=1, team="Test"),
        candidate_limit=10,
        reference_player_id=None,
        min_minutes=900,
    )
    assert result.candidates == []


def test_scouting_agent_preserves_deterministic_numerical_evidence(monkeypatch):
    gemini = SequenceGemini([])
    monkeypatch.setattr(
        "agents.scouting_agent.role_candidates",
        lambda *_args: {
            "items": [{
                "player_id": 7,
                "player_name": "Example",
                "team": "Example FC",
                "role": "CM",
                "minutes": 1800,
                "score": 82.5,
                "rating": 80,
                "vs_weakest": 12,
                "why": ["prog_passes_p90"],
            }],
        },
    )
    monkeypatch.setattr(
        "agents.scouting_agent.weakness_candidates",
        lambda *_args: {"items": [], "team": "Example FC"},
    )
    result = ScoutingAgent(gemini).run(
        team_id=1,
        requirements=RecruitmentRequirements(target_role="CM"),
        club_context=ClubContext(team_id=1, team="Example FC"),
        candidate_limit=5,
        reference_player_id=None,
        min_minutes=900,
    )
    assert result.candidates[0].player_id == 7
    assert result.candidates[0].candidate_score == 82.5


def test_decision_agent_filters_unknown_candidate_ids():
    gemini = SequenceGemini([
        DecisionReport(
            recruitment_brief_summary="Test brief",
            club_context_summary="Test club",
            ranked_recommendations=[
                CandidateRecommendation(
                    player_id=999,
                    player_name="Invented",
                    rank=1,
                    reasons=["Not in evidence"],
                )
            ],
            final_conclusion="No valid candidate.",
        )
    ])
    shortlist = ScoutingShortlist(
        candidates=[
            CandidateEvidence(
                player_id=7,
                player_name="Example",
                candidate_score=82,
                source="role_targets",
            )
        ]
    )
    report = DecisionAgent(gemini).run(
        "Test brief",
        RecruitmentRequirements(target_role="CM"),
        ClubContext(team_id=1, team="Example FC"),
        shortlist,
    )
    assert report.ranked_recommendations == []


def test_orchestrator_runs_in_required_order(monkeypatch):
    calls = []

    class Recruitment:
        def run(self, brief):
            calls.append("recruitment")
            return RecruitmentRequirements(target_role="CM")

    class Scouting:
        def run(self, **kwargs):
            calls.append("scouting")
            return ScoutingShortlist(candidates=[], limitations=["No evidence"])

    class Decision:
        def run(self, brief, requirements, club_context, shortlist):
            calls.append("decision")
            return DecisionReport(
                recruitment_brief_summary=brief,
                club_context_summary=club_context.team,
                final_conclusion="No shortlist.",
                data_limitations=shortlist.limitations,
            )

    monkeypatch.setattr(
        "agents.orchestrator.get_club_context",
        lambda team_id: {
            "team": {"team": "Example FC", "cluster_label": "Test style"},
            "role_strengths": [],
            "standing": [],
        },
    )
    gemini = object()
    orchestrator = AgentOrchestrator(
        gemini,
        recruitment=Recruitment(),
        scouting=Scouting(),
        decision=Decision(),
    )
    result = orchestrator.run(
        type("Request", (), {
            "brief": "Need a central midfielder",
            "team_id": 1,
            "candidate_limit": 10,
            "reference_player_id": None,
            "min_minutes": 900,
        })()
    )
    assert calls == ["recruitment", "scouting", "decision"]
    assert result.club_context.team == "Example FC"


def test_gemini_service_missing_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(Exception, match="GEMINI_API_KEY"):
        GeminiService()


class ErrorClient:
    def __init__(self, result):
        self.models = SimpleNamespace(generate_content=lambda **_kwargs: result)


def test_gemini_service_malformed_response(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    client = SimpleNamespace(
        models=SimpleNamespace(
            generate_content=lambda **_kwargs: SimpleNamespace(
                text="{not-json}",
                parsed=None,
            )
        )
    )
    service = GeminiService(client)
    with pytest.raises(GeminiResponseError):
        service.generate_structured(
            system_instruction="test",
            prompt="test",
            response_type=RecruitmentRequirements,
        )


def test_gemini_service_request_exception(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test")

    def fail(**_kwargs):
        raise RuntimeError("upstream failure")

    client = SimpleNamespace(models=SimpleNamespace(generate_content=fail))
    service = GeminiService(client)
    with pytest.raises(GeminiResponseError):
        service.generate_structured(
            system_instruction="test",
            prompt="test",
            response_type=RecruitmentRequirements,
        )


def test_agent_endpoint_validation():
    client = TestClient(app)
    response = client.post("/api/v1/agents/scout", json={"team_id": 0, "brief": "short"})
    assert response.status_code == 422


def test_agent_endpoint_missing_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    client = TestClient(app)
    response = client.post(
        "/api/v1/agents/scout",
        json={"team_id": 1, "brief": "We need a central midfielder"},
    )
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "gemini_not_configured"
