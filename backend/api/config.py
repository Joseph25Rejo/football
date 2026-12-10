import os


def get_cors_origins() -> list[str]:
    configured = os.getenv("FIP_CORS_ORIGINS")
    if configured is None:
        return ["http://localhost:5173"]
    return [origin.strip() for origin in configured.split(",") if origin.strip()]
