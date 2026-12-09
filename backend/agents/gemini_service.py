from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Protocol, TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None


load_dotenv_backend = Path(__file__).resolve().parent.parent / ".env"
if load_dotenv is not None:
    load_dotenv(load_dotenv_backend)

T = TypeVar("T", bound=BaseModel)


class GeminiConfigError(RuntimeError):
    pass


class GeminiResponseError(RuntimeError):
    pass


class GeminiClient(Protocol):
    def generate_content(
        self,
        *,
        model: str,
        contents: str,
        config: Any,
    ) -> Any: ...


class GeminiService:
    def __init__(self, client: Any | None = None) -> None:
        api_key = os.getenv("GEMINI_API_KEY")
        if client is None:
            if not api_key:
                raise GeminiConfigError("GEMINI_API_KEY is not configured")
            client = genai.Client(api_key=api_key)
        self.client = client
        self.model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

    def generate_structured(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_type: type[T],
    ) -> T:
        try:
            response = self.client.models.generate_content(
                model=self.model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    response_schema=response_type,
                    http_options=types.HttpOptions(timeout=30_000),
                ),
            )
        except Exception as exc:
            raise GeminiResponseError("Gemini request failed") from exc

        try:
            parsed = getattr(response, "parsed", None)
            if isinstance(parsed, response_type):
                return parsed
            text = getattr(response, "text", None)
            if not text:
                raise GeminiResponseError("Gemini returned an empty response")
            data = json.loads(text)
            return response_type.model_validate(data)
        except GeminiResponseError:
            raise
        except Exception as exc:
            raise GeminiResponseError("Gemini returned malformed structured output") from exc
