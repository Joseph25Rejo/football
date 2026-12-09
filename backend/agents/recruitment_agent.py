from agents.gemini_service import GeminiService
from agents.models import RecruitmentRequirements
from agents.prompts.recruitment import SYSTEM


class RecruitmentAgent:
    def __init__(self, gemini: GeminiService) -> None:
        self.gemini = gemini

    def run(self, brief: str) -> RecruitmentRequirements:
        prompt = (
            "Extract a recruitment specification from this brief.\n\n"
            f"Brief:\n{brief}\n\n"
            "Return JSON matching the requested Pydantic schema."
        )
        return self.gemini.generate_structured(
            system_instruction=SYSTEM,
            prompt=prompt,
            response_type=RecruitmentRequirements,
        )
