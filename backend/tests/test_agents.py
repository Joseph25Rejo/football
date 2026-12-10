import json
import logging
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from agents.decision_agent import DecisionAgent
from agents.gemini_service import (
    LLMConfigError,
    LLMResponseError,
    LLMService,
    _to_strict_schema,
)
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

    def generate_structured(
        self, *, system_instruction, prompt, response_type, request_name=None
    ):
        self.calls.append((system_instruction, prompt, response_type, request_name))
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


def test_decision_agent_drops_duplicates_and_renumbers_ranks():
    gemini = SequenceGemini([
        DecisionReport(
            recruitment_brief_summary="Test brief",
            club_context_summary="Test club",
            ranked_recommendations=[
                CandidateRecommendation(
                    player_id=999, player_name="Invented", rank=1, reasons=["Unknown"]
                ),
                CandidateRecommendation(
                    player_id=7, player_name="Old Name", rank=2, reasons=["First"]
                ),
                CandidateRecommendation(
                    player_id=7, player_name="Old Name", rank=3, reasons=["Duplicate"]
                ),
                CandidateRecommendation(
                    player_id=8, player_name="Another Old Name", rank=4, reasons=["Second"]
                ),
            ],
            final_conclusion="Two valid candidates.",
        )
    ])
    shortlist = ScoutingShortlist(
        candidates=[
            CandidateEvidence(player_id=7, player_name="Example", source="role_targets"),
            CandidateEvidence(player_id=8, player_name="Second", source="role_targets"),
        ]
    )
    report = DecisionAgent(gemini).run(
        "Test brief",
        RecruitmentRequirements(target_role="CM"),
        ClubContext(team_id=1, team="Example FC"),
        shortlist,
    )
    assert [item.player_id for item in report.ranked_recommendations] == [7, 8]
    assert [item.rank for item in report.ranked_recommendations] == [1, 2]
    assert [item.player_name for item in report.ranked_recommendations] == [
        "Example",
        "Second",
    ]


def test_decision_agent_compacts_weakest_only_in_prompt():
    gemini = SequenceGemini([
        DecisionReport(
            recruitment_brief_summary="Test brief",
            club_context_summary="Test club",
            final_conclusion="Evidence considered.",
        )
    ])
    club_context = ClubContext(
        team_id=1,
        team="Example FC",
        role_strengths=[
            {
                "role": "CM",
                "score": 72.5,
                "verdict": "Average",
                "weakest": {
                    "player_id": 8,
                    "player_name": "Example Player",
                    "role": "CM",
                    "primary_position": "CM",
                    "minutes": 1800,
                    "rating": 61.0,
                    "prog_passes_p90": 3.2,
                    "pct_prog_passes_p90": 0.4,
                },
            }
        ],
        weakest_metrics=[{"metric": "shots", "rank": 18, "of": 20}],
    )
    original_context = club_context.model_dump(mode="json")
    shortlist = ScoutingShortlist(
        candidates=[
            CandidateEvidence(
                player_id=7,
                player_name="Candidate",
                source="player_similarity",
                supporting_evidence={
                    "most_similar_on": ["prog_passes_p90"],
                    "biggest_differences": ["padj_tackles_p90"],
                },
            )
        ]
    )

    DecisionAgent(gemini).run(
        "We need a central midfielder.",
        RecruitmentRequirements(target_role="CM"),
        club_context,
        shortlist,
    )

    _, prompt, response_type, request_name = gemini.calls[0]
    context_json = prompt.split("Club context:\n", 1)[1].split(
        "\n\nCandidate evidence:\n", 1
    )[0]
    prompt_context = json.loads(context_json)
    assert prompt_context["role_strengths"][0]["weakest"] == {
        "player_id": 8,
        "player_name": "Example Player",
        "role": "CM",
        "primary_position": "CM",
        "minutes": 1800,
        "rating": 61.0,
    }
    assert prompt_context["role_strengths"][0]["verdict"] == "Average"
    assert prompt_context["weakest_metrics"] == [
        {"metric": "shots", "rank": 18, "of": 20}
    ]
    assert "most_similar_on" in prompt
    assert response_type is DecisionReport
    assert request_name == "decision_agent"
    assert club_context.model_dump(mode="json") == original_context


def test_orchestrator_assigns_default_providers_and_reuses_clients(
    monkeypatch, caplog
):
    instances = []

    class FakeLLMService:
        def __init__(self, provider):
            self.provider = provider
            self.model = provider + "-model"
            instances.append(self)

    monkeypatch.delenv("RECRUITMENT_AGENT_PROVIDER", raising=False)
    monkeypatch.delenv("SCOUTING_AGENT_PROVIDER", raising=False)
    monkeypatch.delenv("DECISION_AGENT_PROVIDER", raising=False)
    monkeypatch.setattr("agents.orchestrator.LLMService", FakeLLMService)

    with caplog.at_level(logging.INFO, logger="agents.orchestrator"):
        orchestrator = AgentOrchestrator()

    assert orchestrator.recruitment.llm is orchestrator.scouting.llm
    assert orchestrator.decision.llm is not orchestrator.recruitment.llm
    assert [instance.provider for instance in instances] == ["groq", "gemini"]
    assert "agent=RecruitmentAgent provider=groq model=groq-model" in caplog.text
    assert "agent=ScoutingAgent provider=groq model=groq-model" in caplog.text
    assert "agent=DecisionAgent provider=gemini model=gemini-model" in caplog.text


def test_orchestrator_honors_each_agent_provider_override(monkeypatch):
    instances = []

    class FakeLLMService:
        def __init__(self, provider):
            self.provider = provider
            self.model = provider + "-model"
            instances.append(self)

    monkeypatch.setenv("RECRUITMENT_AGENT_PROVIDER", "gemini")
    monkeypatch.setenv("SCOUTING_AGENT_PROVIDER", "gemini")
    monkeypatch.setenv("DECISION_AGENT_PROVIDER", "groq")
    monkeypatch.setattr("agents.orchestrator.LLMService", FakeLLMService)

    orchestrator = AgentOrchestrator()

    assert orchestrator.recruitment.llm is orchestrator.scouting.llm
    assert orchestrator.decision.llm is not orchestrator.recruitment.llm
    assert [instance.provider for instance in instances] == ["gemini", "groq"]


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


def test_llm_service_defaults_to_groq_and_requires_key(monkeypatch):
    monkeypatch.delenv("GROQ_MODEL", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    with pytest.raises(LLMConfigError, match="GROQ_API_KEY"):
        LLMService(provider="groq")
    service = LLMService(provider="groq", client=object())
    assert service.provider == "groq"
    assert service.model == "openai/gpt-oss-120b"


def _groq_client(response=None, fail=None):
    def create(**_kwargs):
        if fail is not None:
            raise fail
        return response

    return SimpleNamespace(
        chat=SimpleNamespace(
            completions=SimpleNamespace(create=create),
        )
    )


def test_groq_service_sends_structured_request(monkeypatch):
    monkeypatch.setenv("GROQ_MODEL", "openai/gpt-oss-120b")
    calls = {}

    def create(**kwargs):
        calls.update(kwargs)
        return SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content='{"target_role":"CM"}')
                )
            ]
        )

    client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create))
    )
    result = LLMService(provider="groq", client=client).generate_structured(
        system_instruction="system",
        prompt="prompt",
        response_type=RecruitmentRequirements,
    )

    assert result.target_role == "CM"
    assert calls["model"] == "openai/gpt-oss-120b"
    assert calls["messages"] == [
        {"role": "system", "content": "system"},
        {"role": "user", "content": "prompt"},
    ]
    assert calls["response_format"]["type"] == "json_schema"
    expected_schema, strict_supported = _to_strict_schema(
        RecruitmentRequirements.model_json_schema()
    )
    assert strict_supported
    assert calls["response_format"]["json_schema"]["strict"] is True
    assert calls["response_format"]["json_schema"]["schema"] == expected_schema
    assert calls["timeout"] == 30.0


def test_groq_service_parses_fenced_json_response(monkeypatch):
    monkeypatch.setenv("GROQ_MODEL", "openai/gpt-oss-120b")
    client = _groq_client(
        response=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(
                        content='```json\n{"target_role":"CM"}\n```'
                    )
                )
            ]
        )
    )
    result = LLMService(provider="groq", client=client).generate_structured(
        system_instruction="system",
        prompt="prompt",
        response_type=RecruitmentRequirements,
    )
    assert result.target_role == "CM"


def test_gemini_provider_remains_available(monkeypatch):
    monkeypatch.setenv("GEMINI_MODEL", "gemini-test")
    client = SimpleNamespace(
        models=SimpleNamespace(
            generate_content=lambda **_kwargs: SimpleNamespace(
                text='{"target_role":"CM"}', parsed=None
            )
        )
    )
    service = LLMService(provider="gemini", client=client)
    service._gemini_types = SimpleNamespace(
        GenerateContentConfig=lambda **kwargs: kwargs,
        HttpOptions=lambda **kwargs: kwargs,
    )
    result = service.generate_structured(
        system_instruction="test",
        prompt="test",
        response_type=RecruitmentRequirements,
    )

    assert service.model == "gemini-test"
    assert result.target_role == "CM"


def test_groq_service_malformed_response(monkeypatch):
    client = _groq_client(
        response=SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content="{not-json}"))]
        )
    )
    service = LLMService(provider="groq", client=client)
    with pytest.raises(LLMResponseError, match="malformed structured output"):
        service.generate_structured(
            system_instruction="test",
            prompt="test",
            response_type=RecruitmentRequirements,
        )


def test_groq_service_request_exception(monkeypatch):
    client = _groq_client(fail=RuntimeError("upstream failure"))
    service = LLMService(provider="groq", client=client)
    with pytest.raises(LLMResponseError, match="Groq request failed"):
        service.generate_structured(
            system_instruction="test",
            prompt="test",
            response_type=RecruitmentRequirements,
        )


def test_decision_groq_request_logs_size_model_and_error_without_prompt(
    monkeypatch, caplog
):
    monkeypatch.setenv("GROQ_MODEL", "openai/gpt-oss-120b")
    monkeypatch.setenv("GROQ_API_KEY", "test-secret-key")
    prompt = "private candidate evidence: Example Player"
    error = RuntimeError("fallback error")
    error.status_code = 413
    error.body = {"error": {"message": "Request payload is too large"}}
    service = LLMService(provider="groq", client=_groq_client(fail=error))
    strict_schema, _ = _to_strict_schema(DecisionReport.model_json_schema())
    request_body = {
        "model": "openai/gpt-oss-120b",
        "messages": [
            {"role": "system", "content": "decision system"},
            {"role": "user", "content": prompt},
        ],
        "response_format": {
            "type": "json_schema",
            "json_schema": {
                "name": "DecisionReport",
                "strict": True,
                "schema": strict_schema,
            },
        },
    }
    request_body_bytes = len(
        json.dumps(request_body, ensure_ascii=False, separators=(",", ":")).encode(
            "utf-8"
        )
    )

    with (
        caplog.at_level(logging.INFO, logger="agents.gemini_service"),
        pytest.raises(LLMResponseError),
    ):
        service.generate_structured(
            system_instruction="decision system",
            prompt=prompt,
            response_type=DecisionReport,
            request_name="decision_agent",
        )

    assert "model=openai/gpt-oss-120b" in caplog.text
    assert f"request_body_bytes={request_body_bytes}" in caplog.text
    assert "http_status=413" in caplog.text
    assert "Request payload is too large" in caplog.text
    assert prompt not in caplog.text
    assert "Example Player" not in caplog.text
    assert "test-secret-key" not in caplog.text


def test_agent_endpoint_validation():
    client = TestClient(app)
    response = client.post("/api/v1/agents/scout", json={"team_id": 0, "brief": "short"})
    assert response.status_code == 422


def test_agent_endpoint_missing_key(monkeypatch):
    monkeypatch.setenv("RECRUITMENT_AGENT_PROVIDER", "groq")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    client = TestClient(app)
    response = client.post(
        "/api/v1/agents/scout",
        json={"team_id": 1, "brief": "We need a central midfielder"},
    )
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "llm_not_configured"
