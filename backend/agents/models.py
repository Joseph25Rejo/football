from typing import Literal

from pydantic import BaseModel, Field

SupportedRole = Literal["CB", "FB", "CM", "AM_W", "ST"]


class RecruitmentRequirements(BaseModel):
    target_role: SupportedRole | None = None
    role_uncertain: bool = False
    desired_characteristics: list[str] = Field(default_factory=list)
    tactical_requirements: list[str] = Field(default_factory=list)
    relevant_team_metrics: list[str] = Field(default_factory=list)
    explicit_requirements: list[str] = Field(default_factory=list)
    constraints: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    ambiguity_notes: list[str] = Field(default_factory=list)


class ClubContext(BaseModel):
    team_id: int
    team: str
    cluster_label: str | None = None
    role_strengths: list[dict] = Field(default_factory=list)
    weakest_metrics: list[dict] = Field(default_factory=list)
    report_markdown: str | None = None


class CandidateEvidence(BaseModel):
    player_id: int
    player_name: str
    team: str | None = None
    role: str | None = None
    minutes: float | None = None
    candidate_score: float | None = None
    similarity_score: float | None = None
    coverage: float | None = None
    low_minutes: bool | None = None
    strengths: list[str] = Field(default_factory=list)
    weaknesses_or_tradeoffs: list[str] = Field(default_factory=list)
    source: str
    supporting_evidence: dict = Field(default_factory=dict)


class ScoutingShortlist(BaseModel):
    candidates: list[CandidateEvidence] = Field(default_factory=list)
    data_sources_used: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)


class CandidateRecommendation(BaseModel):
    player_id: int
    player_name: str
    rank: int
    reasons: list[str] = Field(default_factory=list)
    tradeoffs: list[str] = Field(default_factory=list)
    evidence_strength: Literal["strong", "moderate", "weak"] = "weak"


class DecisionReport(BaseModel):
    recruitment_brief_summary: str
    club_context_summary: str
    candidate_comparison: list[str] = Field(default_factory=list)
    ranked_recommendations: list[CandidateRecommendation] = Field(default_factory=list)
    reasons: list[str] = Field(default_factory=list)
    tradeoffs_and_risks: list[str] = Field(default_factory=list)
    data_limitations: list[str] = Field(default_factory=list)
    final_conclusion: str


class ScoutRequest(BaseModel):
    team_id: int = Field(ge=1)
    brief: str = Field(min_length=10)
    candidate_limit: int = Field(default=10, ge=1, le=25)
    reference_player_id: int | None = Field(default=None, ge=1)
    min_minutes: float = Field(default=900, ge=0)


class ScoutResponse(BaseModel):
    recruitment_requirements: RecruitmentRequirements
    club_context: ClubContext
    candidate_shortlist: ScoutingShortlist
    decision_report: DecisionReport
