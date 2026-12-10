import os
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

print("ENV FILE EXISTS:", (Path(__file__).resolve().parent.parent / ".env").exists())
print("API KEY LOADED:", bool(os.getenv("GEMINI_API_KEY")))

api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    raise SystemExit("GEMINI_API_KEY is missing from backend\\.env or the environment.")

model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
client = genai.Client(api_key=api_key)

try:
    response = client.models.generate_content(
        model=model,
        contents="Reply with exactly: Gemini connection successful",
        config=types.GenerateContentConfig(
            http_options=types.HttpOptions(timeout=30_000),
        ),
    )
except Exception as exc:
    message = str(exc).replace(api_key, "[redacted]")
    raise SystemExit(f"Gemini request failed ({type(exc).__name__}): {message}") from None

print(response.text or "<No text returned>")