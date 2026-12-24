"""Version 1 API router aggregation."""

from fastapi import APIRouter

from app.api.routes import (
    admin,
    auth,
    cms,
    crm,
    erp_commercial,
    erp_crm_sales,
    erp_finance_workforce,
    erp_operations,
    erp_platform,
    health,
    platform_admin,
    public,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(admin.router)
api_router.include_router(public.router)
api_router.include_router(crm.router)
api_router.include_router(cms.router)
api_router.include_router(erp_crm_sales.router)
api_router.include_router(erp_commercial.router)
api_router.include_router(erp_operations.router)
api_router.include_router(erp_finance_workforce.router)
api_router.include_router(erp_platform.router)
api_router.include_router(platform_admin.router)
