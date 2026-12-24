"""Pydantic schemas for authentication, session, and organisation context endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class RefreshRequest(BaseModel):
    refresh_token: str | None = Field(default=None, min_length=20, max_length=512)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    session_id: uuid.UUID
    csrf_token: str


class LogoutResponse(BaseModel):
    detail: str
    revoked_sessions: int = 1


class SessionInfoResponse(BaseModel):
    id: uuid.UUID
    user_agent: str | None
    ip_address: str | None
    active_organisation_id: uuid.UUID | None
    created_at: datetime
    last_used_at: datetime | None
    expires_at: datetime
    is_current: bool


class UserMeResponse(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    auth_provider: str
    is_active: bool
    is_verified: bool
    last_login_at: datetime | None
    session_id: uuid.UUID


class OrganisationSummary(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    slug: str


class DepartmentSummary(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    is_active: bool


class MembershipContextResponse(BaseModel):
    membership_id: uuid.UUID
    status: str
    job_title: str | None
    joined_at: datetime | None
    organisation: OrganisationSummary
    department: DepartmentSummary | None


class SelectOrganisationRequest(BaseModel):
    organisation_id: uuid.UUID


class EffectivePermissionsResponse(BaseModel):
    organisation_id: uuid.UUID
    membership_id: uuid.UUID
    roles: list[str]
    permissions: list[str]


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordResponse(BaseModel):
    detail: str
    recovery_path: str | None = None


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=256)
    new_password: str = Field(min_length=12, max_length=256)
    phone: str | None = Field(default=None, max_length=40)
    skills: list[str] | None = Field(default=None, max_length=20)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=12, max_length=256)
