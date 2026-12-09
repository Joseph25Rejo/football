from agents.gemini_service import LLMService
from agents.models import RecruitmentRequirements
from agents.prompts.recruitment import SYSTEM


class RecruitmentAgent:
    def __init__(self, llm: LLMService) -> None:
        self.llm = llm

    def run(self, brief: str) -> RecruitmentRequirements:
        prompt = (
            "Extract a recruitment specification from this brief.\n\n"
            f"Brief:\n{brief}\n\n"
            "Return JSON matching the requested Pydantic schema."
        )
        return self.llm.generate_structured(
            system_instruction=SYSTEM,
            prompt=prompt,
            response_type=RecruitmentRequirements,
        )
