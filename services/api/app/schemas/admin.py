"""Pydantic request and response schemas for Phase 5 RBAC governance APIs."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.auth import DepartmentSummary


class PermissionCatalogItem(BaseModel):
    id: uuid.UUID
    code: str
    module: str
    resource: str
    action: str
    description: str | None


class RoleResponse(BaseModel):
    id: uuid.UUID
    organisation_id: uuid.UUID
    code: str
    name: str
    description: str | None
    is_system: bool
    is_active: bool
    permissions: list[str]
    created_at: datetime
    updated_at: datetime


class RoleCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=2, max_length=64)
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    permission_codes: list[str] = Field(default_factory=list)


class RoleUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    is_active: bool | None = None


class RolePermissionsUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    permission_codes: list[str]


class RoleSummaryItem(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    is_system: bool
    is_active: bool


class MemberUserSummary(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    is_active: bool
    is_verified: bool


class MembershipAdminResponse(BaseModel):
    id: uuid.UUID
    organisation_id: uuid.UUID
    status: str
    job_title: str | None
    invited_at: datetime | None
    joined_at: datetime | None
    suspended_at: datetime | None
    revoked_at: datetime | None
    created_at: datetime
    updated_at: datetime
    user: MemberUserSummary
    department: DepartmentSummary | None
    roles: list[RoleSummaryItem]


class AssignRoleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role_id: uuid.UUID


class MembershipRoleAssignmentResponse(BaseModel):
    id: uuid.UUID
    organisation_id: uuid.UUID
    membership_id: uuid.UUID
    role_id: uuid.UUID
    role_code: str
    role_name: str
    assigned_by_membership_id: uuid.UUID | None
    created_at: datetime


class MembershipRoleRemovalResponse(BaseModel):
    detail: str
    membership_id: uuid.UUID
    role_id: uuid.UUID
    role_code: str


class MembershipStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["active", "suspended", "revoked"]
    reason: str | None = Field(default=None, max_length=500)


class MembershipAllocationUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    department_id: uuid.UUID | None = None
    job_title: str | None = Field(default=None, max_length=120)


class DepartmentCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=2, max_length=24)
    name: str = Field(min_length=2, max_length=120)


class InviteMemberRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=5, max_length=320)
    full_name: str = Field(min_length=2, max_length=160)
    role_id: uuid.UUID
    department_id: uuid.UUID | None = None
    job_title: str | None = Field(default=None, max_length=120)
    create_employee_profile: bool = True
    employment_type: Literal["full_time", "contract", "site_crew"] = "full_time"
    shift_name: str = Field(default="General Shift (09:30-18:30)", max_length=80)


class InviteMemberResponse(BaseModel):
    membership_id: uuid.UUID
    user_id: uuid.UUID
    email: str
    full_name: str
    role_code: str
    department_name: str | None = None
    employee_code: str | None = None
    status: str
    activation_path: str
    expires_at: datetime
    email_dispatched: bool


class ResetLinkIssueResponse(BaseModel):
    membership_id: uuid.UUID
    email: str
    recovery_path: str
    expires_at: datetime


class WebhookCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=160)
    target_url: str = Field(min_length=8, max_length=500)
    subscribed_events: list[str] = Field(default_factory=lambda: ["*"])
    signing_secret: str | None = Field(default=None, min_length=16, max_length=160)


class WebhookResponse(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    target_url: str
    subscribed_events: list[str]
    is_active: bool
    signing_secret_preview: str
    created_at: datetime


class OutboxEventResponse(BaseModel):
    id: uuid.UUID
    event_type: str
    aggregate_type: str
    aggregate_id: str
    idempotency_key: str
    status: str
    attempts: int
    max_attempts: int
    last_error: str | None
    delivered_at: datetime | None
    created_at: datetime


class OutboxDispatchResponse(BaseModel):
    delivered: int
    retried: int
    dead_lettered: int
