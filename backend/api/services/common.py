from typing import Any

from ..database import fetch_rows


def paginated(
    select_sql: str,
    count_sql: str,
    parameters: tuple[Any, ...],
    limit: int,
    offset: int,
) -> dict[str, Any]:
    total = fetch_rows(count_sql, parameters)[0]["total"]
    items = fetch_rows(f"{select_sql} LIMIT ? OFFSET ?", (*parameters, limit, offset))
    return {"items": items, "total": total, "limit": limit, "offset": offset}


def id_placeholders(count: int) -> str:
    return ", ".join("?" for _ in range(count))
