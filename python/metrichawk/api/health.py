from fastapi import APIRouter

from metrichawk.db.session import database_is_ready

router = APIRouter(tags=["health"])


@router.get("/health/live")
def live():
    return {"status": "alive", "service": "metrichawk-api"}


@router.get("/health/ready")
def ready():
    is_ready = database_is_ready()
    return {"status": "ready" if is_ready else "not_ready", "database": is_ready}
