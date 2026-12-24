"""Estimation rate libraries, BOQ lines, and commercial quotation ORM models."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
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
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class RateLibraryItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Standardized ADG material, fabrication, installation, and labour rate card."""

    __tablename__ = "estimation_rate_library"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id",
            "code",
            name="uq_estimation_rate_library_organisation_id_code",
        ),
        Index("ix_estimation_rate_library_org_category", "organisation_id", "category"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    specification: Mapped[str | None] = mapped_column(Text, nullable=True)
    unit: Mapped[str] = mapped_column(String(24), nullable=False, default="sqft")
    material_rate: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    labour_rate: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )


class Quotation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Commercial estimation & quotation dossier with GST and margin tracking."""

    __tablename__ = "commercial_quotations"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id",
            "code",
            name="uq_commercial_quotations_organisation_id_code",
        ),
        UniqueConstraint(
            "organisation_id",
            "id",
            name="uq_commercial_quotations_organisation_id_id",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "customer_id"],
            ["crm_customers.organisation_id", "crm_customers.id"],
            name="fk_commercial_quotations_org_customer",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "opportunity_id"],
            ["sales_opportunities.organisation_id", "sales_opportunities.id"],
            name="fk_commercial_quotations_org_opportunity",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "status IN ('draft', 'pending_approval', 'approved', 'sent', 'accepted', 'rejected', 'revised')",
            name="commercial_quotation_status_valid",
        ),
        CheckConstraint(
            "tax_mode IN ('intra_state', 'inter_state')",
            name="commercial_quotation_tax_mode_valid",
        ),
        CheckConstraint("revision_number >= 1", name="commercial_quotation_rev_positive"),
        Index("ix_commercial_quotations_org_status", "organisation_id", "status"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False)
    revision_number: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default=text("1")
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    opportunity_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    parent_quotation_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    project_title: Mapped[str] = mapped_column(String(220), nullable=False)
    site_location: Mapped[str] = mapped_column(String(200), nullable=False, default="Kolkata")
    work_category: Mapped[str] = mapped_column(String(64), nullable=False, default="signage")
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="draft", server_default=text("'draft'")
    )

    subtotal: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    manufacturing_cost: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    installation_cost: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    transport_cost: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    subcontractor_cost: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    overhead_pct: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("5.00"), server_default=text("5.00")
    )
    contingency_pct: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("3.00"), server_default=text("3.00")
    )
    margin_pct: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("18.00"), server_default=text("18.00")
    )
    discount_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    gst_pct: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("18.00"), server_default=text("18.00")
    )
    tax_mode: Mapped[str] = mapped_column(
        String(24), nullable=False, default="intra_state", server_default=text("'intra_state'")
    )
    is_tax_inclusive: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    cgst_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    sgst_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    igst_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    taxable_total: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    gst_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    grand_total: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )

    validity_days: Mapped[int] = mapped_column(
        Integer, nullable=False, default=30, server_default=text("30")
    )
    terms_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    prepared_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    approved_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    client_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    lines: Mapped[list[QuotationLineItem]] = relationship(
        back_populates="quotation", order_by="QuotationLineItem.line_order"
    )


class QuotationLineItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Individual BOQ cost line within a commercial quotation."""

    __tablename__ = "commercial_quotation_lines"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organisation_id", "quotation_id"],
            ["commercial_quotations.organisation_id", "commercial_quotations.id"],
            name="fk_commercial_quotation_lines_org_quote",
            ondelete="RESTRICT",
        ),
        Index(
            "ix_commercial_quotation_lines_org_quote",
            "organisation_id",
            "quotation_id",
            "line_order",
        ),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    quotation_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    line_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    item_code: Mapped[str | None] = mapped_column(String(48), nullable=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False, default="fabrication")
    description: Mapped[str] = mapped_column(String(240), nullable=False)
    specification: Mapped[str | None] = mapped_column(Text, nullable=True)
    unit: Mapped[str] = mapped_column(String(24), nullable=False, default="sqft")
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    length_val: Mapped[Decimal | None] = mapped_column(Numeric(10, 3), nullable=True)
    width_val: Mapped[Decimal | None] = mapped_column(Numeric(10, 3), nullable=True)
    material_rate: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    labour_rate: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    unit_rate: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)

    quotation: Mapped[Quotation] = relationship(back_populates="lines")
