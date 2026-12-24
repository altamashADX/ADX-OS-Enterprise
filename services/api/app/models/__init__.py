"""ORM model registry exporting all ADX OS core database models."""

from app.models.audit import AuditLog
from app.models.cms import CmsInsight, CmsProject, CmsServiceOverride
from app.models.crm_sales import (
    CrmActivity,
    CustomerAccount,
    CustomerContact,
    SalesOpportunity,
)
from app.models.enquiry import Enquiry
from app.models.estimation import Quotation, QuotationLineItem, RateLibraryItem
from app.models.finance_workforce import (
    ApprovalRequest,
    AutomationRule,
    ControlledDocument,
    EmployeeProfile,
    FinanceLedgerEntry,
    GovernmentTender,
    NotificationItem,
    WorkforceAttendanceLog,
    WorkspaceTask,
)
from app.models.operations import (
    InventoryItem,
    ProductionWorkOrder,
    Project,
    ProjectMilestone,
    PurchaseOrder,
    SiteDailyLog,
    StockMovement,
    Supplier,
)
from app.models.organisation import Department, Organisation
from app.models.platform_security import (
    ClientPortalLink,
    DomainOutboxEvent,
    OrganisationSequence,
    UserActionToken,
    WebhookEndpoint,
)
from app.models.rbac import Permission, Role, RolePermission, UserRole
from app.models.session import UserSession
from app.models.user import OrganisationMembership, User

__all__ = [
    "ApprovalRequest",
    "AuditLog",
    "AutomationRule",
    "ClientPortalLink",
    "CmsInsight",
    "CmsProject",
    "CmsServiceOverride",
    "ControlledDocument",
    "CrmActivity",
    "CustomerAccount",
    "CustomerContact",
    "Department",
    "DomainOutboxEvent",
    "EmployeeProfile",
    "Enquiry",
    "FinanceLedgerEntry",
    "GovernmentTender",
    "InventoryItem",
    "NotificationItem",
    "Organisation",
    "OrganisationMembership",
    "OrganisationSequence",
    "Permission",
    "ProductionWorkOrder",
    "Project",
    "ProjectMilestone",
    "PurchaseOrder",
    "Quotation",
    "QuotationLineItem",
    "RateLibraryItem",
    "Role",
    "RolePermission",
    "SalesOpportunity",
    "SiteDailyLog",
    "StockMovement",
    "Supplier",
    "User",
    "UserActionToken",
    "UserRole",
    "UserSession",
    "WebhookEndpoint",
    "WorkforceAttendanceLog",
    "WorkspaceTask",
]
