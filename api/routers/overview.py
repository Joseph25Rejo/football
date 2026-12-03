from fastapi import APIRouter

from ..database import get_database_stats

router = APIRouter(prefix="/overview", tags=["overview"])


@router.get("")
def overview():
    return get_database_stats()
