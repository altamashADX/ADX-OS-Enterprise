"""Authentication, session management, and organisation context endpoints."""

from __future__ import annotations

import logging
import uuid
from typing import Annotated

from fastapi import APIRouter, Body, Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    enforce_csrf_for_cookie_auth,
    extract_client_ip,
    get_current_auth,
    get_current_principal,
)
from app.core.config import Settings, get_settings
from app.core.rate_limit import login_rate_limiter, recovery_rate_limiter, refresh_rate_limiter
from app.db.session import get_db_session
from app.models.session import UserSession
from app.models.user import OrganisationMembership, User
from app.schemas.auth import (
    ChangePasswordRequest,
    DepartmentSummary,
    EffectivePermissionsResponse,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    LogoutResponse,
    MembershipContextResponse,
    OrganisationSummary,
    RefreshRequest,
    ResetPasswordRequest,
    SelectOrganisationRequest,
    SessionInfoResponse,
    TokenResponse,
    UserMeResponse,
)
from app.services.auth import (
    AuthService,
    AuthSessionTokens,
    AuthenticationError,
    SessionNotFoundError,
)
from app.services.membership import (
    CurrentPrincipal,
    MembershipAccessDeniedError,
    MembershipService,
)
from app.services.rbac import RbacService
from app.services.rbac_governance import GovernanceValidationError
from app.services.user_recovery import UserRecoveryService

router = APIRouter(prefix="/auth", tags=["auth"])
security_logger = logging.getLogger("app.security")


def _extract_refresh_session_rate_key(raw_refresh: str | None) -> str | None:
    """Extract session UUID prefix cleanly for pre-lock rate limiting without DB lookup."""
    if not raw_refresh:
        return None
    session_str, sep, _ = raw_refresh[:64].partition(".")
    if not sep:
        return None
    try:
        parsed_sid = uuid.UUID(session_str)
    except ValueError:
        return None
    return f"refresh:sid:{parsed_sid}"


def _to_membership_response(
    membership: OrganisationMembership,
) -> MembershipContextResponse:
    dept = membership.department
    return MembershipContextResponse(
        membership_id=membership.id,
        status=membership.status,
        job_title=membership.job_title,
        joined_at=membership.joined_at,
        organisation=OrganisationSummary(
            id=membership.organisation.id,
            code=membership.organisation.code,
            name=membership.organisation.name,
            slug=membership.organisation.slug,
        ),
        department=(
            DepartmentSummary(
                id=dept.id,
                code=dept.code,
                name=dept.name,
                is_active=dept.is_active,
            )
            if dept is not None
            else None
        ),
    )


def _set_auth_cookies(
    response: Response,
    tokens: AuthSessionTokens,
    settings: Settings,
) -> None:
    access_max_age = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    refresh_max_age = settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400

    response.set_cookie(
        key=settings.ACCESS_COOKIE_NAME,
        value=tokens.access_token,
        max_age=access_max_age,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        domain=settings.COOKIE_DOMAIN,
        path=settings.API_V1_PREFIX,
    )
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=tokens.refresh_token,
        max_age=refresh_max_age,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        domain=settings.COOKIE_DOMAIN,
        path=f"{settings.API_V1_PREFIX}/auth",
    )
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=tokens.csrf_token,
        max_age=refresh_max_age,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        domain=settings.COOKIE_DOMAIN,
        path="/",
    )


def _clear_auth_cookies(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        key=settings.ACCESS_COOKIE_NAME,
        domain=settings.COOKIE_DOMAIN,
        path=settings.API_V1_PREFIX,
    )
    response.delete_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        domain=settings.COOKIE_DOMAIN,
        path=f"{settings.API_V1_PREFIX}/auth",
    )
    response.delete_cookie(
        key=settings.CSRF_COOKIE_NAME,
        domain=settings.COOKIE_DOMAIN,
        path="/",
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Authenticate global user and create session",
)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TokenResponse:
    client_ip = extract_client_ip(request)
    ip_key = f"login:ip:{client_ip or 'unknown'}"
    account_key = f"login:acct:{client_ip or 'unknown'}:{payload.email.strip().lower()}"

    allowed, retry_after = await login_rate_limiter.check_and_record(
        [ip_key, account_key],
        max_attempts=settings.LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )
    if not allowed:
        security_logger.warning(
            "auth.login.rate_limited",
            extra={
                "event": "auth.login.rate_limited",
                "client_ip": client_ip or "unknown",
                "retry_after": retry_after,
            },
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many authentication attempts. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )

    try:
        tokens = await AuthService.login(
            db,
            email=payload.email,
            password=payload.password,
            ip_address=client_ip,
            user_agent=request.headers.get("User-Agent"),
            settings=settings,
        )
    except AuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=exc.detail,
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    _set_auth_cookies(response, tokens, settings)
    return TokenResponse(
        access_token=tokens.access_token,
        refresh_token=tokens.refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        session_id=tokens.session.id,
        csrf_token=tokens.csrf_token,
    )


@router.post(
    "/refresh",
    response_model=TokenResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Rotate refresh token and issue new access token",
)
async def refresh_tokens(
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    payload: RefreshRequest | None = Body(default=None),
) -> TokenResponse:
    client_ip = extract_client_ip(request)
    raw_refresh = (
        payload.refresh_token
        if payload and payload.refresh_token
        else request.cookies.get(settings.REFRESH_COOKIE_NAME)
    )
    rate_keys = [f"refresh:ip:{client_ip or 'unknown'}"]
    session_rate_key = _extract_refresh_session_rate_key(raw_refresh)
    if session_rate_key is not None:
        rate_keys.append(session_rate_key)

    # Enforce IP and session-ID limits BEFORE any database session row lock
    allowed, retry_after = await refresh_rate_limiter.check_and_record(
        rate_keys,
        max_attempts=settings.REFRESH_RATE_LIMIT_MAX_ATTEMPTS,
        window_seconds=settings.REFRESH_RATE_LIMIT_WINDOW_SECONDS,
    )
    if not allowed:
        security_logger.warning(
            "auth.refresh.rate_limited",
            extra={
                "event": "auth.refresh.rate_limited",
                "client_ip": client_ip or "unknown",
                "has_session_id": session_rate_key is not None,
                "retry_after": retry_after,
            },
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many authentication attempts. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )

    if not raw_refresh or len(raw_refresh) > 512:
        reason = "missing_token" if not raw_refresh else "oversized_token"
        security_logger.warning(
            "auth.refresh.failed",
            extra={"event": "auth.refresh.failed", "reason": reason},
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        tokens = await AuthService.refresh(
            db,
            raw_refresh_token=raw_refresh,
            ip_address=client_ip,
            user_agent=request.headers.get("User-Agent"),
            settings=settings,
        )
    except AuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=exc.detail,
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    _set_auth_cookies(response, tokens, settings)
    return TokenResponse(
        access_token=tokens.access_token,
        refresh_token=tokens.refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        session_id=tokens.session.id,
        csrf_token=tokens.csrf_token,
    )


@router.post(
    "/logout",
    response_model=LogoutResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Revoke current session",
)
async def logout(
    response: Response,
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> LogoutResponse:
    user, current_session = auth
    await AuthService.logout_session(
        db,
        user_id=user.id,
        session_id=current_session.id,
    )
    _clear_auth_cookies(response, settings)
    return LogoutResponse(detail="Session revoked.", revoked_sessions=1)


@router.post(
    "/logout-all",
    response_model=LogoutResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Revoke all sessions and invalidate all tokens globally",
)
async def logout_all(
    response: Response,
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> LogoutResponse:
    user, _ = auth
    revoked_count = await AuthService.logout_all_sessions(db, user_id=user.id)
    _clear_auth_cookies(response, settings)
    return LogoutResponse(
        detail="All sessions revoked.",
        revoked_sessions=revoked_count,
    )


@router.get(
    "/sessions",
    response_model=list[SessionInfoResponse],
    summary="List active authentication sessions for current user",
)
async def list_sessions(
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[SessionInfoResponse]:
    user, current_session = auth
    sessions = await AuthService.list_sessions(db, user_id=user.id)
    return [
        SessionInfoResponse(
            id=item.id,
            user_agent=item.user_agent,
            ip_address=str(item.ip_address) if item.ip_address else None,
            active_organisation_id=item.active_organisation_id,
            created_at=item.created_at,
            last_used_at=item.last_used_at,
            expires_at=item.expires_at,
            is_current=item.id == current_session.id,
        )
        for item in sessions
    ]


@router.delete(
    "/sessions/{session_id}",
    response_model=LogoutResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Revoke a specific device session",
)
async def revoke_specific_session(
    session_id: uuid.UUID,
    response: Response,
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> LogoutResponse:
    user, current_session = auth
    try:
        await AuthService.logout_session(
            db,
            user_id=user.id,
            session_id=session_id,
        )
    except SessionNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=exc.detail,
        ) from exc

    if session_id == current_session.id:
        _clear_auth_cookies(response, settings)
    return LogoutResponse(detail="Session revoked.", revoked_sessions=1)


@router.get(
    "/me",
    response_model=UserMeResponse,
    summary="Return authenticated global user identity",
)
async def get_me(
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
) -> UserMeResponse:
    user, current_session = auth
    return UserMeResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        auth_provider=user.auth_provider,
        is_active=user.is_active,
        is_verified=user.is_verified,
        last_login_at=user.last_login_at,
        session_id=current_session.id,
    )


@router.get(
    "/memberships",
    response_model=list[MembershipContextResponse],
    summary="List active organisation memberships for authenticated user",
)
async def list_memberships(
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[MembershipContextResponse]:
    user, _ = auth
    memberships = await MembershipService.list_active_memberships(db, user_id=user.id)
    return [_to_membership_response(item) for item in memberships]


@router.get(
    "/context",
    response_model=MembershipContextResponse,
    summary="Resolve active organisation membership context",
)
async def get_context(
    principal: Annotated[CurrentPrincipal, Depends(get_current_principal)],
) -> MembershipContextResponse:
    return _to_membership_response(principal.membership)


@router.post(
    "/select-organisation",
    response_model=MembershipContextResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Persist selected active organisation on current device session",
)
async def select_organisation(
    payload: SelectOrganisationRequest,
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> MembershipContextResponse:
    user, current_session = auth
    try:
        principal = await MembershipService.select_organisation(
            db,
            user=user,
            session=current_session,
            organisation_id=payload.organisation_id,
        )
    except MembershipAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=exc.detail,
        ) from exc
    return _to_membership_response(principal.membership)


@router.get(
    "/permissions",
    response_model=EffectivePermissionsResponse,
    summary="Return effective RBAC roles and permissions for active organisation context",
)
async def get_effective_permissions(
    principal: Annotated[CurrentPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> EffectivePermissionsResponse:
    authorized = await RbacService.resolve_authorized_principal(
        db,
        principal=principal,
    )
    return EffectivePermissionsResponse(
        organisation_id=authorized.principal.organisation.id,
        membership_id=authorized.principal.membership.id,
        roles=list(authorized.roles),
        permissions=sorted(authorized.permissions),
    )


@router.post(
    "/forgot-password",
    response_model=ForgotPasswordResponse,
    summary="Request password reset link for an active account",
)
async def forgot_password(
    request: Request,
    payload: ForgotPasswordRequest,
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ForgotPasswordResponse:
    client_ip = extract_client_ip(request)
    allowed, retry_after = await recovery_rate_limiter.check_and_record(
        [
            f"recovery:ip:{client_ip or 'unknown'}",
            f"recovery:acct:{client_ip or 'unknown'}:{payload.email.strip().lower()}",
        ],
        max_attempts=5,
        window_seconds=300,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many password recovery attempts. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )
    result = await UserRecoveryService.request_password_reset(
        db,
        email=str(payload.email),
        settings=settings,
        ip_address=client_ip,
    )
    return ForgotPasswordResponse(
        detail="If an active account matches that email, a one-time recovery link has been issued.",
        recovery_path=(
            result.get("recovery_path")
            if isinstance(result.get("recovery_path"), str)
            else None
        ),
    )


@router.post(
    "/reset-password",
    response_model=LogoutResponse,
    summary="Complete staff invitation activation or password reset using one-time token",
)
async def reset_password(
    request: Request,
    response: Response,
    payload: ResetPasswordRequest,
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> LogoutResponse:
    client_ip = extract_client_ip(request)
    allowed, retry_after = await recovery_rate_limiter.check_and_record(
        [f"reset:ip:{client_ip or 'unknown'}"],
        max_attempts=10,
        window_seconds=300,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many password reset attempts. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )
    try:
        await UserRecoveryService.consume_token_and_set_password(
            db,
            raw_token=payload.token,
            new_password=payload.new_password,
            settings=settings,
            phone=payload.phone,
            skills=payload.skills,
        )
    except GovernanceValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.detail,
        ) from exc
    _clear_auth_cookies(response, settings)
    return LogoutResponse(
        detail="Credentials updated. You may now sign in.",
        revoked_sessions=1,
    )


@router.post(
    "/change-password",
    response_model=LogoutResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Change password for the currently signed-in user and revoke active sessions",
)
async def change_password(
    response: Response,
    payload: ChangePasswordRequest,
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> LogoutResponse:
    user, current_session = auth
    try:
        revoked = await UserRecoveryService.change_password_authenticated(
            db,
            user=user,
            current_session=current_session,
            current_password=payload.current_password,
            new_password=payload.new_password,
            settings=settings,
        )
    except GovernanceValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.detail,
        ) from exc
    _clear_auth_cookies(response, settings)
    return LogoutResponse(
        detail="Password updated. Please sign in with your new password.",
        revoked_sessions=revoked,
    )
