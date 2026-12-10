from fastapi import APIRouter

from .. import database
from ..exceptions import ApiError

router = APIRouter(tags=["health"])


@router.get("/health")
def health():
    return {"status": "ok"}


@router.get("/health/ready")
def readiness():
    missing = database.check_required_tables()
    database.fetch_rows("SELECT 1 AS ready")
    if missing:
        raise ApiError(503, "database_not_ready", "Database is missing required tables")
    return {"status": "ready"}
