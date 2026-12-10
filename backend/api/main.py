import logging

import duckdb
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import get_cors_origins
from .exceptions import ApiError
from .routers import agents, health, matches, overview, players, scouting, teams

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Football Intelligence API",
    description="Football analytics and scouting data API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

for router in (health.router, overview.router, players.router, teams.router,
    matches.router, scouting.router, agents.router):
    app.include_router(router, prefix="/api/v1")


def _error_response(status_code: int, code: str, message: str, details=None) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": {"code": code, "message": message, "details": details}},
    )


@app.exception_handler(ApiError)
async def handle_api_error(_request: Request, exc: ApiError) -> JSONResponse:
    return _error_response(exc.status_code, exc.code, exc.message)


@app.exception_handler(StarletteHTTPException)
async def handle_http_error(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    message = exc.detail if isinstance(exc.detail, str) else "Request failed"
    code = "not_found" if exc.status_code == 404 else "http_error"
    return _error_response(exc.status_code, code, message)


@app.exception_handler(RequestValidationError)
async def handle_validation_error(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    return _error_response(422, "validation_error", "Request validation failed")


@app.exception_handler(FileNotFoundError)
async def handle_missing_database(_request: Request, _exc: FileNotFoundError) -> JSONResponse:
    logger.exception("Configured database is unavailable")
    return _error_response(503, "database_unavailable", "Database is unavailable")


@app.exception_handler(duckdb.Error)
async def handle_database_error(_request: Request, _exc: duckdb.Error) -> JSONResponse:
    logger.exception("Database request failed")
    return _error_response(503, "database_error", "Database request failed")


@app.exception_handler(Exception)
async def handle_unexpected_error(_request: Request, _exc: Exception) -> JSONResponse:
    logger.exception("Unhandled API error")
    return _error_response(500, "internal_error", "An internal error occurred")


@app.get("/")
def root():
    return {
        "message": "Football Intelligence API is running",
        "status": "healthy",
    }


@app.get("/health")
def health_check():
    return {"status": "ok"}
