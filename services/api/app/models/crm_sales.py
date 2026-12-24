"""CRM accounts, contacts, activities, and sales pipeline ORM models."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.enquiry import Enquiry


class CustomerAccount(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Customer organisation / client account scoped to tenant organisation."""

    __tablename__ = "crm_customers"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id",
            "code",
            name="uq_crm_customers_organisation_id_code",
        ),
        UniqueConstraint(
            "organisation_id",
            "id",
            name="uq_crm_customers_organisation_id_id",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "source_enquiry_id"],
            ["enquiries.organisation_id", "enquiries.id"],
            name="fk_crm_customers_org_enquiry",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "customer_type IN ('enterprise', 'commercial', 'government', 'architectural')",
            name="crm_customer_type_valid",
        ),
        CheckConstraint(
            "status IN ('active', 'inactive', 'on_hold')",
            name="crm_customer_status_valid",
        ),
        Index("ix_crm_customers_organisation_id_status", "organisation_id", "status"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    customer_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="commercial", server_default=text("'commercial'")
    )
    industry_sector: Mapped[str] = mapped_column(String(120), nullable=False, default="Retail & Commercial")
    gstin: Mapped[str | None] = mapped_column(String(24), nullable=True)
    billing_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    state: Mapped[str | None] = mapped_column(String(120), nullable=True)
    lead_source: Mapped[str | None] = mapped_column(String(80), nullable=True)
    owner_membership_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    source_enquiry_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="active", server_default=text("'active'")
    )
    tags: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    contacts: Mapped[list[CustomerContact]] = relationship(back_populates="customer")
    source_enquiry: Mapped[Enquiry | None] = relationship()


class CustomerContact(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Stakeholder contact person associated with a CRM customer."""

    __tablename__ = "crm_contacts"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organisation_id", "customer_id"],
            ["crm_customers.organisation_id", "crm_customers.id"],
            name="fk_crm_contacts_org_customer",
            ondelete="RESTRICT",
        ),
        Index("ix_crm_contacts_organisation_id_customer_id", "organisation_id", "customer_id"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    designation: Mapped[str | None] = mapped_column(String(120), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_primary: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    customer: Mapped[CustomerAccount] = relationship(back_populates="contacts")


class SalesOpportunity(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Commercial sales pipeline opportunity linked to a customer account."""

    __tablename__ = "sales_opportunities"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id",
            "code",
            name="uq_sales_opportunities_organisation_id_code",
        ),
        UniqueConstraint(
            "organisation_id",
            "id",
            name="uq_sales_opportunities_organisation_id_id",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "customer_id"],
            ["crm_customers.organisation_id", "crm_customers.id"],
            name="fk_sales_opportunities_org_customer",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "source_enquiry_id"],
            ["enquiries.organisation_id", "enquiries.id"],
            name="fk_sales_opportunities_org_enquiry",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "stage IN ('qualification', 'site_survey', 'estimation', 'proposal_sent', 'negotiation', 'won', 'lost')",
            name="sales_opportunity_stage_valid",
        ),
        CheckConstraint(
            "probability_pct >= 0 AND probability_pct <= 100",
            name="sales_opportunity_prob_range",
        ),
        Index("ix_sales_opportunities_organisation_id_stage", "organisation_id", "stage"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    customer_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    source_enquiry_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    pillar: Mapped[str] = mapped_column(String(64), nullable=False, default="signage-branding")
    stage: Mapped[str] = mapped_column(
        String(32), nullable=False, default="qualification", server_default=text("'qualification'")
    )
    probability_pct: Mapped[int] = mapped_column(
        Integer, nullable=False, default=25, server_default=text("25")
    )
    estimated_value: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    expected_close_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    owner_membership_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    lost_reason: Mapped[str | None] = mapped_column(String(240), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class CrmActivity(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Logged call, meeting, site visit, note, or scheduled follow-up."""

    __tablename__ = "crm_activities"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organisation_id", "customer_id"],
            ["crm_customers.organisation_id", "crm_customers.id"],
            name="fk_crm_activities_org_customer",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "opportunity_id"],
            ["sales_opportunities.organisation_id", "sales_opportunities.id"],
            name="fk_crm_activities_org_opportunity",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "enquiry_id"],
            ["enquiries.organisation_id", "enquiries.id"],
            name="fk_crm_activities_org_enquiry",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "activity_type IN ('call', 'meeting', 'site_visit', 'follow_up', 'note')",
            name="crm_activity_type_valid",
        ),
        Index("ix_crm_activities_organisation_id_created", "organisation_id", "created_at"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    customer_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    opportunity_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    enquiry_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    activity_type: Mapped[str] = mapped_column(String(24), nullable=False)
    subject: Mapped[str] = mapped_column(String(200), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    outcome: Mapped[str | None] = mapped_column(String(160), nullable=True)
    follow_up_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    logged_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    meta_json: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb")
    )
