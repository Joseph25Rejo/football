from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any, TypeVar

from pydantic import BaseModel

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None


load_dotenv_backend = Path(__file__).resolve().parent.parent / ".env"
if load_dotenv is not None:
    load_dotenv(load_dotenv_backend)

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class LLMConfigError(RuntimeError):
    pass


class LLMResponseError(RuntimeError):
    pass


def _to_strict_schema(schema: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    """Return a Groq strict-mode schema and whether strict mode is applicable.

    Groq's ``strict: true`` mode uses constrained decoding, but only accepts a
    JSON-schema subset: every object must list all properties in ``required`` and
    set ``additionalProperties: false``. Pydantic emits optional properties and
    reusable ``$defs``/``$ref`` entries, so normalise them here.

    A free-form object (e.g. ``dict[str, Any]``, which Pydantic emits as an
    object with ``additionalProperties: true`` and no ``properties``) cannot be
    represented under strict mode. In that case the normalised schema is still
    returned, but ``False`` signals that the request must use best-effort mode.
    """
    definitions = schema.get("$defs", {})
    strict_supported = True

    def resolve(node: Any) -> Any:
        nonlocal strict_supported
        if isinstance(node, list):
            return [resolve(item) for item in node]
        if not isinstance(node, dict):
            return node

        if "$ref" in node:
            ref_name = str(node["$ref"]).rsplit("/", 1)[-1]
            target = resolve(definitions[ref_name])
            siblings = {
                key: resolve(value)
                for key, value in node.items()
                if key != "$ref"
            }
            return {**target, **siblings} if siblings else target

        resolved = {
            key: resolve(value)
            for key, value in node.items()
            if key not in {"$defs", "default", "title"}
        }

        if isinstance(resolved.get("properties"), dict):
            resolved["required"] = list(resolved["properties"])
            resolved["additionalProperties"] = False
        elif (
            resolved.get("type") == "object"
            and resolved.get("additionalProperties") is not False
        ):
            # Free-form mapping: strict mode cannot express it.
            strict_supported = False
        return resolved

    return resolve(schema), strict_supported


def _extract_json(text: str) -> Any:
    """Parse JSON, tolerating Markdown fences and surrounding prose."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].lstrip().startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            return json.loads(cleaned[start : end + 1])
        raise


class LLMService:
    def __init__(
        self, client: Any | None = None, *, provider: str = "groq"
    ) -> None:
        self.provider = provider.strip().lower()
        if self.provider not in {"groq", "gemini"}:
            raise LLMConfigError("Provider must be either 'groq' or 'gemini'")

        self._gemini_types = None
        if self.provider == "groq":
            api_key = os.getenv("GROQ_API_KEY")
            if client is None and not api_key:
                raise LLMConfigError("GROQ_API_KEY is not configured")
            if client is None:
                try:
                    from groq import Groq
                except ImportError as exc:
                    raise LLMConfigError(
                        "The Groq provider requires the 'groq' package"
                    ) from exc
                client = Groq(api_key=api_key)
            self.model = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
        else:
            api_key = os.getenv("GEMINI_API_KEY")
            if client is None and not api_key:
                raise LLMConfigError("GEMINI_API_KEY is not configured")
            if client is None:
                try:
                    from google import genai
                    from google.genai import types
                except ImportError as exc:
                    raise LLMConfigError(
                        "The Gemini provider requires the 'google-genai' package"
                    ) from exc
                client = genai.Client(api_key=api_key)
                self._gemini_types = types
            self.model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

        self.client = client

    def generate_structured(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_type: type[T],
        request_name: str | None = None,
    ) -> T:
        request_body_bytes = None
        try:
            if self.provider == "groq":
                schema, strict_supported = _to_strict_schema(
                    response_type.model_json_schema()
                )
                json_schema: dict[str, Any] = {
                    "name": response_type.__name__,
                    "schema": schema,
                }
                if strict_supported:
                    # Constrained decoding guarantees the response matches the
                    # Pydantic model, so no schema-invalid JSON can reach
                    # model_validate(). Schemas containing free-form objects fall
                    # back to best-effort mode.
                    json_schema["strict"] = True
                request_body = {
                    "model": self.model,
                    "messages": [
                        {"role": "system", "content": system_instruction},
                        {"role": "user", "content": prompt},
                    ],
                    "response_format": {
                        "type": "json_schema",
                        "json_schema": json_schema,
                    },
                }
                request_body_bytes = len(
                    json.dumps(
                        request_body,
                        ensure_ascii=False,
                        separators=(",", ":"),
                    ).encode("utf-8")
                )
                if request_name is not None:
                    logger.info(
                        "LLM request prepared: stage=%s provider=groq model=%s "
                        "request_body_bytes=%d",
                        request_name,
                        self.model,
                        request_body_bytes,
                    )
                response = self.client.chat.completions.create(
                    **request_body,
                    timeout=30.0,
                )
            else:
                if self._gemini_types is None:
                    from google.genai import types

                    self._gemini_types = types
                response = self.client.models.generate_content(
                    model=self.model,
                    contents=prompt,
                    config=self._gemini_types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        response_mime_type="application/json",
                        response_schema=response_type,
                        http_options=self._gemini_types.HttpOptions(timeout=30_000),
                    ),
                )
        except Exception as exc:
            if self.provider == "groq" and request_name is not None:
                body = getattr(exc, "body", None)
                error = body.get("error") if isinstance(body, dict) else None
                message = error.get("message") if isinstance(error, dict) else None
                if not isinstance(message, str):
                    message = getattr(exc, "message", None)
                if not isinstance(message, str):
                    message = str(exc)
                for sensitive in (
                    os.getenv("GROQ_API_KEY"),
                    system_instruction,
                    prompt,
                ):
                    if sensitive:
                        message = message.replace(sensitive, "[redacted]")
                logger.error(
                    "LLM request failed: stage=%s provider=groq model=%s "
                    "request_body_bytes=%s http_status=%s error=%s",
                    request_name,
                    self.model,
                    request_body_bytes,
                    getattr(exc, "status_code", None),
                    message[:1000],
                )
            raise LLMResponseError(f"{self.provider.capitalize()} request failed") from exc

        try:
            parsed = getattr(response, "parsed", None)
            if isinstance(parsed, response_type):
                return parsed
            if self.provider == "groq":
                choices = getattr(response, "choices", None)
                text = choices[0].message.content if choices else None
            else:
                text = getattr(response, "text", None)
            if not text:
                raise LLMResponseError(
                    f"{self.provider.capitalize()} returned an empty response"
                )
            data = _extract_json(text)
            return response_type.model_validate(data)
        except LLMResponseError:
            raise
        except Exception as exc:
            logger.error(
                "LLM structured response rejected: stage=%s provider=%s model=%s "
                "error_type=%s error=%s",
                request_name,
                self.provider,
                self.model,
                type(exc).__name__,
                str(exc)[:1000],
            )
            raise LLMResponseError(
                f"{self.provider.capitalize()} returned malformed structured output"
            ) from exc


GeminiConfigError = LLMConfigError
GeminiResponseError = LLMResponseError
GeminiService = LLMService
