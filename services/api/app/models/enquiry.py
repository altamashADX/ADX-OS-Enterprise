"""Public and CRM enquiry ORM model."""

from __future__ import annotations

import uuid
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import INET
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.organisation import Organisation
    from app.models.user import OrganisationMembership


class Enquiry(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Persistent website and direct commercial enquiry record."""

    __tablename__ = "enquiries"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id",
            "reference_code",
            name="uq_enquiries_organisation_id_reference_code",
        ),
        UniqueConstraint(
            "organisation_id",
            "id",
            name="uq_enquiries_organisation_id_id",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "assigned_membership_id"],
            ["organisation_memberships.organisation_id", "organisation_memberships.id"],
            ondelete="RESTRICT",
            name="fk_enquiries_org_assigned_membership",
        ),
        CheckConstraint(
            "status IN ('new', 'qualified', 'quoted', 'won', 'lost', 'spam')",
            name="enquiry_status_valid",
        ),
        Index(
            "ix_enquiries_organisation_id_created_at_desc",
            "organisation_id",
            text("created_at DESC"),
        ),
        Index(
            "ix_enquiries_organisation_id_status",
            "organisation_id",
            "status",
        ),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    reference_code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False)
    company: Mapped[str | None] = mapped_column(String(180), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    service_required: Mapped[str] = mapped_column(String(160), nullable=False)
    project_location: Mapped[str] = mapped_column(String(200), nullable=False)
    approximate_dimensions: Mapped[str | None] = mapped_column(String(160), nullable=True)
    indicative_budget: Mapped[str | None] = mapped_column(String(120), nullable=True)
    project_description: Mapped[str] = mapped_column(Text, nullable=False)

    attachment_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    attachment_content_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    attachment_size_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    attachment_storage_key: Mapped[str | None] = mapped_column(String(255), nullable=True)

    source_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    landing_page: Mapped[str | None] = mapped_column(String(512), nullable=True)
    referrer: Mapped[str | None] = mapped_column(String(512), nullable=True)
    utm_source: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_medium: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_campaign: Mapped[str | None] = mapped_column(String(160), nullable=True)

    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="new",
        server_default=text("'new'"),
    )
    assigned_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=True,
    )
    internal_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    ip_address: Mapped[str | None] = mapped_column(INET, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(512), nullable=True)

    organisation: Mapped[Organisation] = relationship()
    assigned_membership: Mapped[OrganisationMembership | None] = relationship(
        overlaps="organisation"
    )
