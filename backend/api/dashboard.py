import logging

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from backend.dependencies import get_current_user
from backend.schemas.dashboard import DashboardOverview
from backend.services.dashboard_service import get_dashboard_overview


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/dashboard",
    tags=["Dashboard"],
)


@router.get(
    "/overview",
    response_model=DashboardOverview,
)
def dashboard_overview(
    response: Response,
    months: int = Query(default=6, ge=1, le=24),
    context=Depends(get_current_user),
):
    response.headers["Cache-Control"] = "private, no-store"

    try:
        return get_dashboard_overview(
            client=context["client"],
            months=months,
        )
    except Exception as exc:
        logger.error(
            "Dashboard overview failed | Error type: %s",
            type(exc).__name__,
        )
        raise HTTPException(
            status_code=502,
            detail="Unable to load dashboard overview",
        ) from None
