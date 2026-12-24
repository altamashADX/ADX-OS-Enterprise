"""Platform security, atomic sequence counters, auth recovery tokens, and outbox/webhook ORM models."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class OrganisationSequence(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Per-organisation atomic sequential reference counter replacing race-prone COUNT(+1)."""

    __tablename__ = "organisation_sequences"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id",
            "prefix",
            name="uq_organisation_sequences_organisation_id_prefix",
        ),
        CheckConstraint("current_val >= 0", name="org_sequence_non_neg"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    prefix: Mapped[str] = mapped_column(String(24), nullable=False)
    current_val: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )


class UserActionToken(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Single-use SHA-256 hashed tokens for admin staff invites and password resets."""

    __tablename__ = "user_action_tokens"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_user_action_tokens_token_hash"),
        CheckConstraint(
            "purpose IN ('invite', 'password_reset')",
            name="user_action_token_purpose_valid",
        ),
        Index("ix_user_action_tokens_user_purpose", "user_id", "purpose"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    organisation_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="SET NULL"),
        nullable=True,
    )
    purpose: Mapped[str] = mapped_column(String(24), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )


class WebhookEndpoint(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Tenant-scoped outbound HMAC-SHA256 signed webhook subscription for ADX AI and bridges."""

    __tablename__ = "webhook_endpoints"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id",
            "code",
            name="uq_webhook_endpoints_organisation_id_code",
        ),
        Index("ix_webhook_endpoints_org_active", "organisation_id", "is_active"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    target_url: Mapped[str] = mapped_column(String(500), nullable=False)
    signing_secret: Mapped[str] = mapped_column(String(160), nullable=False)
    subscribed_events: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )


class DomainOutboxEvent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Transactional outbox ensuring atomic domain event capture alongside DB mutations."""

    __tablename__ = "domain_outbox_events"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'delivered', 'dead_letter')",
            name="domain_outbox_status_valid",
        ),
        Index("ix_domain_outbox_org_status", "organisation_id", "status", "created_at"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    event_type: Mapped[str] = mapped_column(String(120), nullable=False)
    aggregate_type: Mapped[str] = mapped_column(String(64), nullable=False)
    aggregate_id: Mapped[str] = mapped_column(String(64), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb")
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="pending", server_default=text("'pending'")
    )
    attempts: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    max_attempts: Mapped[int] = mapped_column(
        Integer, nullable=False, default=5, server_default=text("5")
    )
    next_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ClientPortalLink(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Token-scoped client sign-off & live project tracker link."""

    __tablename__ = "client_portal_links"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_client_portal_links_token_hash"),
        CheckConstraint(
            "portal_type IN ('quotation', 'project')",
            name="client_portal_link_type_valid",
        ),
        CheckConstraint(
            "client_decision IN ('pending', 'accepted', 'revision_requested')",
            name="client_portal_decision_valid",
        ),
        Index("ix_client_portal_links_org_entity", "organisation_id", "portal_type", "entity_id"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    portal_type: Mapped[str] = mapped_column(String(24), nullable=False)
    entity_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    label: Mapped[str] = mapped_column(String(160), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_accessed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    client_decision: Mapped[str] = mapped_column(
        String(24), nullable=False, default="pending", server_default=text("'pending'")
    )
    client_decision_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decided_ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
