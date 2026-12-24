"""Pydantic v2 schemas for ADX OS enterprise business modules."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class OrmBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- CRM & Sales ---

class ContactCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    designation: str | None = Field(default=None, max_length=120)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=40)
    is_primary: bool = False
    notes: str | None = None


class ContactResponse(OrmBase):
    id: uuid.UUID
    customer_id: uuid.UUID
    full_name: str
    designation: str | None
    email: str | None
    phone: str | None
    is_primary: bool
    notes: str | None
    created_at: datetime


class CustomerCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    customer_type: Literal["enterprise", "commercial", "government", "architectural"] = "commercial"
    industry_sector: str = Field(default="Retail & Commercial", max_length=120)
    gstin: str | None = Field(default=None, max_length=24)
    billing_address: str | None = None
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    lead_source: str | None = Field(default=None, max_length=80)
    source_enquiry_id: uuid.UUID | None = None
    tags: list[str] = Field(default_factory=list)
    notes: str | None = None
    primary_contact: ContactCreate | None = None


class CustomerResponse(OrmBase):
    id: uuid.UUID
    code: str
    name: str
    customer_type: str
    industry_sector: str
    gstin: str | None
    billing_address: str | None
    city: str | None
    state: str | None
    lead_source: str | None
    source_enquiry_id: uuid.UUID | None
    status: str
    tags: list[str]
    notes: str | None
    created_at: datetime


class OpportunityCreate(BaseModel):
    customer_id: uuid.UUID
    source_enquiry_id: uuid.UUID | None = None
    title: str = Field(min_length=3, max_length=220)
    pillar: str = Field(default="signage-branding", max_length=64)
    stage: Literal[
        "qualification", "site_survey", "estimation", "proposal_sent", "negotiation", "won", "lost"
    ] = "qualification"
    probability_pct: int = Field(default=25, ge=0, le=100)
    estimated_value: Decimal = Field(default=Decimal("0.00"), ge=0)
    expected_close_date: date | None = None
    notes: str | None = None


class OpportunityUpdate(BaseModel):
    stage: (
        Literal[
            "qualification", "site_survey", "estimation", "proposal_sent", "negotiation", "won", "lost"
        ]
        | None
    ) = None
    probability_pct: int | None = Field(default=None, ge=0, le=100)
    estimated_value: Decimal | None = Field(default=None, ge=0)
    expected_close_date: date | None = None
    lost_reason: str | None = Field(default=None, max_length=240)
    notes: str | None = None


class OpportunityResponse(OrmBase):
    id: uuid.UUID
    code: str
    customer_id: uuid.UUID
    source_enquiry_id: uuid.UUID | None
    title: str
    pillar: str
    stage: str
    probability_pct: int
    estimated_value: Decimal
    expected_close_date: date | None
    lost_reason: str | None
    notes: str | None
    created_at: datetime


class CrmActivityCreate(BaseModel):
    customer_id: uuid.UUID | None = None
    opportunity_id: uuid.UUID | None = None
    enquiry_id: uuid.UUID | None = None
    activity_type: Literal["call", "meeting", "site_visit", "follow_up", "note"]
    subject: str = Field(min_length=2, max_length=200)
    summary: str = Field(min_length=2)
    outcome: str | None = Field(default=None, max_length=160)
    follow_up_at: datetime | None = None


class CrmActivityResponse(OrmBase):
    id: uuid.UUID
    customer_id: uuid.UUID | None
    opportunity_id: uuid.UUID | None
    enquiry_id: uuid.UUID | None
    activity_type: str
    subject: str
    summary: str
    outcome: str | None
    follow_up_at: datetime | None
    created_at: datetime


# --- Estimation & Quotations ---

class RateLibraryCreate(BaseModel):
    code: str = Field(min_length=2, max_length=48)
    category: str = Field(min_length=2, max_length=64)
    name: str = Field(min_length=2, max_length=200)
    specification: str | None = None
    unit: str = Field(default="sqft", max_length=24)
    material_rate: Decimal = Field(default=Decimal("0.00"), ge=0)
    labour_rate: Decimal = Field(default=Decimal("0.00"), ge=0)


class RateLibraryResponse(OrmBase):
    id: uuid.UUID
    code: str
    category: str
    name: str
    specification: str | None
    unit: str
    material_rate: Decimal
    labour_rate: Decimal
    is_active: bool


class QuotationLineInputSchema(BaseModel):
    item_code: str | None = Field(default=None, max_length=48)
    category: str = Field(default="fabrication", max_length=64)
    description: str = Field(min_length=2, max_length=240)
    specification: str | None = None
    unit: str = Field(default="sqft", max_length=24)
    quantity: Decimal = Field(gt=0)
    length_val: Decimal | None = Field(default=None, gt=0)
    width_val: Decimal | None = Field(default=None, gt=0)
    material_rate: Decimal = Field(default=Decimal("0.00"), ge=0)
    labour_rate: Decimal = Field(default=Decimal("0.00"), ge=0)
    unit_rate: Decimal | None = Field(default=None, ge=0)


class QuotationLineResponse(OrmBase):
    id: uuid.UUID
    line_order: int
    item_code: str | None
    category: str
    description: str
    specification: str | None
    unit: str
    quantity: Decimal
    length_val: Decimal | None
    width_val: Decimal | None
    material_rate: Decimal
    labour_rate: Decimal
    unit_rate: Decimal
    line_total: Decimal


class QuotationCreate(BaseModel):
    customer_id: uuid.UUID
    opportunity_id: uuid.UUID | None = None
    project_title: str = Field(min_length=3, max_length=220)
    site_location: str = Field(default="Kolkata", max_length=200)
    work_category: str = Field(default="signage", max_length=64)
    manufacturing_cost: Decimal = Field(default=Decimal("0.00"), ge=0)
    installation_cost: Decimal = Field(default=Decimal("0.00"), ge=0)
    transport_cost: Decimal = Field(default=Decimal("0.00"), ge=0)
    subcontractor_cost: Decimal = Field(default=Decimal("0.00"), ge=0)
    overhead_pct: Decimal = Field(default=Decimal("5.00"), ge=0, le=100)
    contingency_pct: Decimal = Field(default=Decimal("3.00"), ge=0, le=100)
    margin_pct: Decimal = Field(default=Decimal("18.00"), ge=0, le=200)
    discount_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    gst_pct: Decimal = Field(default=Decimal("18.00"), ge=0, le=28)
    tax_mode: Literal["intra_state", "inter_state"] = "intra_state"
    is_tax_inclusive: bool = False
    validity_days: int = Field(default=30, ge=1, le=365)
    terms_text: str | None = None
    lines: list[QuotationLineInputSchema] = Field(min_length=1)


class QuotationUpdate(BaseModel):
    project_title: str | None = Field(default=None, min_length=3, max_length=220)
    site_location: str | None = Field(default=None, max_length=200)
    work_category: str | None = Field(default=None, max_length=64)
    manufacturing_cost: Decimal | None = Field(default=None, ge=0)
    installation_cost: Decimal | None = Field(default=None, ge=0)
    transport_cost: Decimal | None = Field(default=None, ge=0)
    subcontractor_cost: Decimal | None = Field(default=None, ge=0)
    overhead_pct: Decimal | None = Field(default=None, ge=0, le=100)
    contingency_pct: Decimal | None = Field(default=None, ge=0, le=100)
    margin_pct: Decimal | None = Field(default=None, ge=0, le=200)
    discount_amount: Decimal | None = Field(default=None, ge=0)
    gst_pct: Decimal | None = Field(default=None, ge=0, le=28)
    tax_mode: Literal["intra_state", "inter_state"] | None = None
    is_tax_inclusive: bool | None = None
    validity_days: int | None = Field(default=None, ge=1, le=365)
    terms_text: str | None = None
    lines: list[QuotationLineInputSchema] | None = Field(default=None, min_length=1)


class QuotationResponse(OrmBase):
    id: uuid.UUID
    code: str
    revision_number: int
    parent_quotation_id: uuid.UUID | None = None
    customer_id: uuid.UUID
    opportunity_id: uuid.UUID | None
    project_title: str
    site_location: str
    work_category: str
    status: str
    subtotal: Decimal
    manufacturing_cost: Decimal
    installation_cost: Decimal
    transport_cost: Decimal
    subcontractor_cost: Decimal
    overhead_pct: Decimal
    contingency_pct: Decimal
    margin_pct: Decimal
    discount_amount: Decimal
    gst_pct: Decimal
    tax_mode: str = "intra_state"
    is_tax_inclusive: bool = False
    taxable_total: Decimal
    gst_amount: Decimal
    cgst_amount: Decimal = Decimal("0.00")
    sgst_amount: Decimal = Decimal("0.00")
    igst_amount: Decimal = Decimal("0.00")
    grand_total: Decimal
    validity_days: int
    terms_text: str | None
    approved_at: datetime | None
    client_accepted_at: datetime | None
    created_at: datetime
    lines: list[QuotationLineResponse] = Field(default_factory=list)


# --- Projects, Production, Site Ops ---

class ProjectCreate(BaseModel):
    customer_id: uuid.UUID
    quotation_id: uuid.UUID | None = None
    name: str = Field(min_length=3, max_length=220)
    scope_summary: str | None = None
    pillar: str = Field(default="signage-branding", max_length=64)
    budget_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    start_date: date | None = None
    target_end_date: date | None = None
    site_address: str | None = Field(default=None, max_length=260)


class ProjectUpdate(BaseModel):
    stage: Literal["brief", "design", "fabrication", "qa", "installation", "handover", "closed"] | None = None
    status: Literal["in_progress", "on_hold", "delayed", "completed", "cancelled"] | None = None
    progress_pct: int | None = Field(default=None, ge=0, le=100)
    actual_cost: Decimal | None = Field(default=None, ge=0)
    target_end_date: date | None = None
    scope_summary: str | None = None


class MilestoneCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    sequence_order: int = Field(default=1, ge=1)
    start_date: date | None = None
    due_date: date | None = None
    variation_notes: str | None = None


class MilestoneResponse(OrmBase):
    id: uuid.UUID
    project_id: uuid.UUID
    code: str
    title: str
    sequence_order: int
    start_date: date | None
    due_date: date | None
    completed_at: datetime | None
    status: str
    variation_notes: str | None


class ProjectResponse(OrmBase):
    id: uuid.UUID
    code: str
    customer_id: uuid.UUID
    quotation_id: uuid.UUID | None
    name: str
    scope_summary: str | None
    pillar: str
    stage: str
    status: str
    budget_amount: Decimal
    actual_cost: Decimal
    progress_pct: int
    start_date: date | None
    target_end_date: date | None
    actual_end_date: date | None
    site_address: str | None
    created_at: datetime
    milestones: list[MilestoneResponse] = Field(default_factory=list)


class WorkOrderCreate(BaseModel):
    project_id: uuid.UUID
    title: str = Field(min_length=2, max_length=200)
    workflow_type: str = Field(default="fabrication", max_length=40)
    machine_name: str | None = Field(default=None, max_length=120)
    assigned_team_name: str | None = Field(default=None, max_length=120)
    planned_qty: int = Field(default=1, ge=1)
    scheduled_start: date | None = None
    scheduled_end: date | None = None
    qc_notes: str | None = None


class WorkOrderUpdate(BaseModel):
    status: Literal["planned", "in_progress", "rework", "qc_pending", "completed", "on_hold"] | None = None
    completed_qty: int | None = Field(default=None, ge=0)
    scrap_qty: int | None = Field(default=None, ge=0)
    qc_notes: str | None = None


class WorkOrderResponse(OrmBase):
    id: uuid.UUID
    code: str
    project_id: uuid.UUID
    title: str
    workflow_type: str
    machine_name: str | None
    assigned_team_name: str | None
    status: str
    planned_qty: int
    completed_qty: int
    scrap_qty: int
    scheduled_start: date | None
    scheduled_end: date | None
    qc_notes: str | None
    created_at: datetime


class SiteDailyLogCreate(BaseModel):
    project_id: uuid.UUID
    log_date: date
    workers_present: int = Field(default=0, ge=0)
    progress_pct: int = Field(default=0, ge=0, le=100)
    work_completed: str = Field(min_length=2)
    materials_consumed: str | None = None
    safety_observations: str | None = None
    issues_delays: str | None = None
    client_approval_status: Literal["pending", "approved", "action_required"] = "pending"
    handover_notes: str | None = None
    photo_refs: list[str] = Field(default_factory=list)


class SiteDailyLogResponse(OrmBase):
    id: uuid.UUID
    project_id: uuid.UUID
    log_date: date
    workers_present: int
    progress_pct: int
    work_completed: str
    materials_consumed: str | None
    safety_observations: str | None
    issues_delays: str | None
    client_approval_status: str
    handover_notes: str | None
    photo_refs: list[str]
    created_at: datetime


# --- Procurement & Inventory ---

class SupplierCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=120)
    gstin: str | None = Field(default=None, max_length=24)
    contact_person: str | None = Field(default=None, max_length=140)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=255)
    city: str | None = Field(default=None, max_length=120)
    payment_terms: str | None = Field(default=None, max_length=120)


class SupplierResponse(OrmBase):
    id: uuid.UUID
    code: str
    name: str
    category: str
    gstin: str | None
    contact_person: str | None
    phone: str | None
    email: str | None
    city: str | None
    payment_terms: str | None
    is_active: bool


class PurchaseOrderLine(BaseModel):
    sku: str | None = None
    item_name: str = Field(min_length=2, max_length=200)
    unit: str = Field(default="nos", max_length=24)
    qty_ordered: Decimal = Field(gt=0)
    qty_received: Decimal = Field(default=Decimal("0"), ge=0)
    unit_price: Decimal = Field(ge=0)


class PurchaseOrderCreate(BaseModel):
    order_type: Literal["requisition", "purchase_order"] = "requisition"
    supplier_id: uuid.UUID | None = None
    project_id: uuid.UUID | None = None
    expected_delivery_date: date | None = None
    comparative_notes: str | None = None
    gst_pct: Decimal = Field(default=Decimal("18.00"), ge=0, le=28)
    items: list[PurchaseOrderLine] = Field(min_length=1)


class GrnReceiptRequest(BaseModel):
    received_qtys: dict[str, Decimal] = Field(description="Map of SKU or item_name -> qty received in this GRN")
    notes: str | None = None


class PurchaseOrderResponse(OrmBase):
    id: uuid.UUID
    code: str
    order_type: str
    supplier_id: uuid.UUID | None
    project_id: uuid.UUID | None
    status: str
    expected_delivery_date: date | None
    subtotal: Decimal
    gst_amount: Decimal
    total_amount: Decimal
    comparative_notes: str | None
    items_json: list[dict[str, Any]]
    created_at: datetime


class InventoryItemCreate(BaseModel):
    sku: str = Field(min_length=2, max_length=48)
    name: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=64)
    unit: str = Field(default="sheet", max_length=24)
    warehouse_location: str = Field(default="Kolkata Main Store", max_length=120)
    bin_code: str | None = Field(default=None, max_length=40)
    quantity_on_hand: Decimal = Field(default=Decimal("0.000"), ge=0)
    reorder_level: Decimal = Field(default=Decimal("10.000"), ge=0)
    avg_unit_cost: Decimal = Field(default=Decimal("0.00"), ge=0)


class StockMovementCreate(BaseModel):
    movement_type: Literal["receipt_grn", "issue", "return", "transfer", "adjustment", "reserve", "reconciliation"]
    quantity: Decimal = Field(gt=0)
    project_id: uuid.UUID | None = None
    reference_code: str | None = Field(default=None, max_length=64)
    notes: str | None = None
    is_deduction: bool = True


class InventoryItemResponse(OrmBase):
    id: uuid.UUID
    sku: str
    name: str
    category: str
    unit: str
    warehouse_location: str
    bin_code: str | None
    quantity_on_hand: Decimal
    quantity_reserved: Decimal
    reorder_level: Decimal
    avg_unit_cost: Decimal
    is_active: bool


class StockMovementResponse(OrmBase):
    id: uuid.UUID
    item_id: uuid.UUID
    project_id: uuid.UUID | None
    movement_type: str
    quantity_delta: Decimal
    balance_after: Decimal
    reference_code: str | None
    notes: str | None
    created_at: datetime


# --- Finance, Tenders, Workforce ---

class FinanceRecordCreate(BaseModel):
    record_type: Literal["invoice", "proforma", "advance", "payable_bill", "expense"]
    customer_id: uuid.UUID | None = None
    supplier_id: uuid.UUID | None = None
    project_id: uuid.UUID | None = None
    quotation_id: uuid.UUID | None = None
    tally_voucher_ref: str | None = Field(default=None, max_length=80)
    issue_date: date
    due_date: date | None = None
    total_amount: Decimal = Field(gt=0)
    milestone_label: str | None = Field(default=None, max_length=140)
    notes: str | None = None


class PaymentAllocationRequest(BaseModel):
    amount: Decimal = Field(gt=0)
    reference: str = Field(min_length=2, max_length=80)
    mode: str = Field(default="NEFT/RTGS", max_length=40)


class FinanceRecordResponse(OrmBase):
    id: uuid.UUID
    code: str
    record_type: str
    customer_id: uuid.UUID | None
    supplier_id: uuid.UUID | None
    project_id: uuid.UUID | None
    quotation_id: uuid.UUID | None
    tally_voucher_ref: str | None
    issue_date: date
    due_date: date | None
    total_amount: Decimal
    paid_amount: Decimal
    status: str
    milestone_label: str | None
    payment_history: list[dict[str, Any]]
    notes: str | None
    created_at: datetime


class TenderCreate(BaseModel):
    tender_number: str = Field(min_length=2, max_length=120)
    authority_name: str = Field(min_length=2, max_length=200)
    title: str = Field(min_length=3, max_length=240)
    emd_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    estimated_value: Decimal = Field(default=Decimal("0.00"), ge=0)
    submission_deadline: date | None = None
    checklist: list[dict[str, Any]] = Field(default_factory=list)
    notes: str | None = None


class TenderUpdate(BaseModel):
    status: Literal["identified", "preparing", "compliance_review", "submitted", "awarded", "lost", "cancelled"] | None = None
    checklist: list[dict[str, Any]] | None = None
    notes: str | None = None


class TenderResponse(OrmBase):
    id: uuid.UUID
    code: str
    tender_number: str
    authority_name: str
    title: str
    emd_amount: Decimal
    estimated_value: Decimal
    submission_deadline: date | None
    status: str
    checklist: list[dict[str, Any]]
    notes: str | None
    created_at: datetime


class EmployeeCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    designation: str = Field(min_length=2, max_length=120)
    employment_type: Literal["full_time", "contract", "site_crew"] = "full_time"
    department_id: uuid.UUID | None = None
    phone_masked: str | None = Field(default=None, max_length=40)
    skills: list[str] = Field(default_factory=list)
    shift_name: str = Field(default="General Shift (09:30-18:30)", max_length=64)
    leave_balance_days: int = Field(default=18, ge=0, le=90)


class EmployeeResponse(OrmBase):
    id: uuid.UUID
    membership_id: uuid.UUID | None = None
    employee_code: str
    full_name: str
    designation: str
    employment_type: str
    department_id: uuid.UUID | None
    phone_masked: str | None
    skills: list[str]
    shift_name: str
    leave_balance_days: int
    onboarding_status: str = "approved"
    onboarding_checklist: list[dict[str, Any]] = Field(default_factory=list)
    is_active: bool


class MyWorkforceProfileUpdate(BaseModel):
    phone_masked: str | None = Field(default=None, max_length=40)
    skills: list[str] | None = Field(default=None, max_length=20)
    onboarding_checklist: list[dict[str, Any]] | None = None


class LeaveRequestCreate(BaseModel):
    log_date: date
    hours_requested: Decimal = Field(default=Decimal("8.00"), gt=0, le=24)
    reason: str = Field(min_length=3, max_length=500)


class BulkEmployeeImportItem(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    designation: str = Field(min_length=2, max_length=120)
    employment_type: Literal["full_time", "contract", "site_crew"] = "full_time"
    shift_name: str = Field(default="General Shift (09:30-18:30)", max_length=64)
    phone_masked: str | None = Field(default=None, max_length=40)
    skills: list[str] = Field(default_factory=list)


class BulkEmployeeImportRequest(BaseModel):
    employees: list[BulkEmployeeImportItem] = Field(min_length=1, max_length=100)


class AttendanceCreate(BaseModel):
    employee_id: uuid.UUID
    log_date: date
    check_in_status: Literal["present", "absent", "half_day", "on_leave", "site_duty"] = "present"
    project_id: uuid.UUID | None = None
    hours_worked: Decimal = Field(default=Decimal("8.00"), ge=0, le=24)
    overtime_hours: Decimal = Field(default=Decimal("0.00"), ge=0, le=16)
    leave_status: Literal["none", "pending", "approved", "rejected"] = "none"
    notes: str | None = None


class AttendanceResponse(OrmBase):
    id: uuid.UUID
    employee_id: uuid.UUID
    log_date: date
    check_in_status: str
    project_id: uuid.UUID | None
    hours_worked: Decimal
    overtime_hours: Decimal
    leave_status: str
    notes: str | None


# --- Shared Platform (Documents, Tasks, Approvals, Notifications, Automations, AI) ---

class ControlledDocResponse(OrmBase):
    id: uuid.UUID
    code: str
    folder: str
    title: str
    version_label: str
    original_filename: str | None
    content_type: str | None
    size_bytes: int | None
    sha256_hex: str | None
    entity_type: str | None
    entity_id: str | None
    approval_status: str
    expiry_date: date | None
    created_at: datetime


class TaskCreate(BaseModel):
    title: str = Field(min_length=2, max_length=220)
    description: str | None = None
    module_code: str = Field(default="projects", max_length=48)
    entity_type: str | None = Field(default=None, max_length=64)
    entity_id: str | None = Field(default=None, max_length=64)
    priority: Literal["low", "medium", "high", "critical"] = "medium"
    due_date: date | None = None
    is_recurring: bool = False
    recurrence_rule: str | None = Field(default=None, max_length=80)
    checklist: list[dict[str, Any]] = Field(default_factory=list)


class TaskUpdate(BaseModel):
    status: Literal["todo", "in_progress", "blocked", "review", "done"] | None = None
    priority: Literal["low", "medium", "high", "critical"] | None = None
    checklist: list[dict[str, Any]] | None = None
    comment: str | None = None


class TaskResponse(OrmBase):
    id: uuid.UUID
    code: str
    title: str
    description: str | None
    module_code: str
    entity_type: str | None
    entity_id: str | None
    priority: str
    status: str
    due_date: date | None
    is_recurring: bool
    checklist: list[dict[str, Any]]
    comments: list[dict[str, Any]]
    created_at: datetime


class ApprovalCreate(BaseModel):
    approval_type: Literal[
        "quotation",
        "discount",
        "purchase_order",
        "payment",
        "budget_change",
        "stock_adjustment",
        "variation_order",
        "leave_request",
        "tender_submit",
        "document",
    ]
    entity_type: str = Field(min_length=2, max_length=64)
    entity_id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=3, max_length=220)
    summary: str | None = None
    amount: Decimal | None = Field(default=None, ge=0)


class ApprovalDecisionRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    decision_notes: str | None = None


class ApprovalResponse(OrmBase):
    id: uuid.UUID
    code: str
    approval_type: str
    entity_type: str
    entity_id: str
    title: str
    summary: str | None
    amount: Decimal | None
    status: str
    reviewed_at: datetime | None
    decision_notes: str | None
    created_at: datetime


class NotificationResponse(OrmBase):
    id: uuid.UUID
    category: str
    title: str
    message: str
    entity_type: str | None
    entity_id: str | None
    is_read: bool
    channel: str
    delivery_status: str
    created_at: datetime


class AutomationRuleResponse(OrmBase):
    id: uuid.UUID
    code: str
    name: str
    trigger_event: str
    action_summary: str
    schedule_cron: str | None
    is_enabled: bool
    last_run_at: datetime | None
    last_status: str | None


class AiAssistRequest(BaseModel):
    mode: Literal[
        "executive_summary",
        "sales_insights",
        "project_risk",
        "procurement_inventory_advice",
        "quotation_costing_check",
        "natural_language_query",
    ] = "executive_summary"
    prompt: str | None = Field(default=None, max_length=600)
