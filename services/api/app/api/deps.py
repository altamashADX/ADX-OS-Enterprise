"""FastAPI dependencies for authentication, CSRF, CurrentPrincipal, and RBAC."""

from __future__ import annotations

import hmac
import ipaddress
import logging
import uuid
from collections.abc import Awaitable, Callable
from typing import Annotated
from urllib.parse import urlparse

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.logging import bind_tenant_context
from app.db.session import get_db_session, set_db_tenant_context, set_db_user_context
from app.models.session import UserSession
from app.models.user import User
from app.services.auth import AuthService, AuthenticationError
from app.services.membership import (
    CurrentPrincipal,
    InvalidOrganisationHeaderError,
    MembershipAccessDeniedError,
    MembershipService,
    OrganisationSelectionRequiredError,
)
from app.services.rbac import (
    AuthorizationDeniedError,
    AuthorizedPrincipal,
    RbacService,
)

security_logger = logging.getLogger("app.security")


def extract_client_ip(request: Request) -> str | None:
    """Return a valid IPv4/IPv6 client address or None (safe for PostgreSQL INET)."""
    if request.client is None or not request.client.host:
        return None
    try:
        return str(ipaddress.ip_address(request.client.host))
    except ValueError:
        return None


def extract_bearer_token(request: Request) -> str | None:
    auth_header = request.headers.get("Authorization")
    if not auth_header:
        return None
    scheme, _, credentials = auth_header.partition(" ")
    if scheme.lower() != "bearer" or not credentials.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return credentials.strip()


def _origin_is_allowed(origin_value: str, request: Request, settings: Settings) -> bool:
    parsed = urlparse(origin_value)
    if not parsed.scheme or not parsed.netloc:
        return False
    normalized_origin = f"{parsed.scheme.lower()}://{parsed.netloc.lower()}"

    allowed_origins = {o.rstrip("/").lower() for o in settings.CORS_ORIGINS}
    if normalized_origin in allowed_origins:
        return True

    host_header = request.headers.get("host")
    if host_header:
        same_origin = f"{request.url.scheme.lower()}://{host_header.lower()}"
        if normalized_origin == same_origin:
            return True
    return False


def enforce_csrf_for_cookie_auth(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    """Enforce Double-Submit CSRF + Origin validation when authenticating via cookies."""
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        return

    has_auth_cookie = bool(
        request.cookies.get(settings.ACCESS_COOKIE_NAME)
        or request.cookies.get(settings.REFRESH_COOKIE_NAME)
    )
    if not has_auth_cookie:
        return

    origin = request.headers.get("Origin")
    if origin is not None and not _origin_is_allowed(origin, request, settings):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF validation failed.",
        )

    if origin is None:
        referer = request.headers.get("Referer")
        if referer is not None and not _origin_is_allowed(referer, request, settings):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="CSRF validation failed.",
            )

    csrf_cookie = request.cookies.get(settings.CSRF_COOKIE_NAME)
    csrf_header = request.headers.get(settings.CSRF_HEADER_NAME)
    if not csrf_cookie or not csrf_header or not hmac.compare_digest(
        csrf_cookie,
        csrf_header,
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF validation failed.",
        )


async def get_current_auth(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> tuple[User, UserSession]:
    """Resolve and validate the active User and UserSession from Bearer or cookie."""
    token = extract_bearer_token(request)
    if token is None:
        token = request.cookies.get(settings.ACCESS_COOKIE_NAME)

    if not token:
        security_logger.warning(
            "auth.token.missing",
            extra={"event": "auth.token.missing"},
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        auth_pair = await AuthService.validate_access_token(
            db,
            token=token,
            settings=settings,
        )
        await set_db_user_context(db, auth_pair[0].id)
        return auth_pair
    except AuthenticationError as exc:
        security_logger.warning(
            "auth.token.rejected",
            extra={"event": "auth.token.rejected"},
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=exc.detail,
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


async def get_current_user(
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
) -> User:
    """Return the validated global User."""
    return auth[0]


async def get_current_principal(
    request: Request,
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> CurrentPrincipal:
    """Resolve and verify the active organisation membership for this request."""
    user, user_session = auth
    header_org_id = request.headers.get("X-Organisation-ID")

    try:
        principal = await MembershipService.resolve_principal(
            db,
            user=user,
            session=user_session,
            header_organisation_id=header_org_id,
        )
    except (InvalidOrganisationHeaderError, OrganisationSelectionRequiredError) as exc:
        security_logger.warning(
            "membership.context.invalid",
            extra={
                "event": "membership.context.invalid",
                "reason": type(exc).__name__,
            },
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.detail,
        ) from exc
    except MembershipAccessDeniedError as exc:
        security_logger.warning(
            "membership.context.denied",
            extra={
                "event": "membership.context.denied",
                "reason": type(exc).__name__,
            },
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=exc.detail,
        ) from exc

    bind_tenant_context(
        organisation_id=principal.organisation.id,
        actor_membership_id=principal.membership.id,
    )
    await set_db_tenant_context(db, principal.organisation.id)
    return principal


def _parse_request_id(request: Request) -> uuid.UUID | None:
    state = getattr(request, "state", None)
    state_req_id = getattr(state, "request_id", None) if state is not None else None
    if isinstance(state_req_id, uuid.UUID):
        return state_req_id
    if isinstance(state_req_id, str):
        try:
            return uuid.UUID(state_req_id.strip())
        except ValueError:
            pass

    raw_request_id = request.headers.get("X-Request-ID")
    if not raw_request_id:
        return None
    try:
        return uuid.UUID(raw_request_id.strip())
    except ValueError:
        return None


def require_permissions(
    *required_permissions: str,
    match_all: bool = True,
) -> Callable[..., Awaitable[AuthorizedPrincipal]]:
    """Return a FastAPI dependency enforcing live organisation-scoped RBAC permissions."""
    if not required_permissions:
        raise ValueError("require_permissions() requires at least one permission code.")

    normalized_codes: list[str] = []
    for code in required_permissions:
        if not isinstance(code, str):
            raise ValueError("Permission codes must be strings.")
        stripped = code.strip()
        if not stripped or stripped != code or stripped != stripped.lower():
            raise ValueError(
                f"Invalid permission code {code!r}: expected non-empty lowercase string."
            )
        normalized_codes.append(stripped)

    deduplicated_codes = tuple(dict.fromkeys(normalized_codes))

    async def _authorize_principal(
        request: Request,
        principal: Annotated[CurrentPrincipal, Depends(get_current_principal)],
        db: Annotated[AsyncSession, Depends(get_db_session)],
    ) -> AuthorizedPrincipal:
        try:
            return await RbacService.authorize(
                db,
                principal=principal,
                required_permissions=deduplicated_codes,
                match_all=match_all,
            )
        except AuthorizationDeniedError as exc:
            resolved_request_id = _parse_request_id(request)
            security_logger.warning(
                "rbac.permission.denied",
                extra={
                    "event": "rbac.permission.denied",
                    "required_permissions": list(exc.required_permissions),
                    "granted_roles": list(exc.granted_roles),
                },
            )
            await RbacService.record_permission_denied_audit(
                principal=principal,
                required_permissions=exc.required_permissions,
                match_all=exc.match_all,
                granted_roles=exc.granted_roles,
                method=request.method,
                path=request.url.path,
                request_id=resolved_request_id,
                ip_address=extract_client_ip(request),
                user_agent=request.headers.get("User-Agent"),
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=exc.detail,
            ) from exc

    return _authorize_principal
