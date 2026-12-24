# ADX OS RBAC Permission Matrix & Role Governance

Every protected endpoint in `/api/v1` resolves effective permissions live from PostgreSQL for the authenticated `(user, session, organisation_membership)`—never from JWT permission claims or hardcoded role bypasses.

## 1. Seeded Baseline Roles (`ADG`)

| Role Code | Display Name | Primary Responsibilities |
|---|---|---|
| `OWNER_DIRECTOR` | Owner / Director | Seeded with all 46 global permissions across every module and governance scope. |
| `OPERATIONS_MANAGER` | Operations Manager | Assign custom roles/permissions for project delivery, fabrication, site execution, and procurement. |
| `SALES_EXECUTIVE` | Sales Executive | CRM clients, inbound enquiries, opportunities, and commercial read access. |
| `ESTIMATION_TEAM` | Estimation Team | Commercial quotations, BOQs, rate library costing, and PDF export. |
| `ACCOUNTS` | Accounts | Operational billing, proforma/tax invoices, settlements, ageing, and Tally XML export. |
| `SITE_SUPERVISOR` | Site Supervisor | Project execution updates, stage-gate logs, and daily site crew reports. |
| `FABRICATION_TEAM` | Fabrication Team | Production work orders, workshop QC updates, and stock issue tracking. |

## 2. Global Permission Catalogue (46 Seeded Codes)

| Module | Permission Codes |
|---|---|
| `command_centre` (2) | `command_centre.overview.read`, `command_centre.exceptions.read` |
| `crm` (6) | `crm.client.read`, `crm.client.create`, `crm.client.update`, `crm.enquiry.read`, `crm.enquiry.create`, `crm.enquiry.update` |
| `commercial` (5) | `commercial.quotation.read`, `commercial.quotation.create`, `commercial.quotation.update`, `commercial.quotation.approve`, `commercial.quotation.export` |
| `projects` (4) | `projects.job.read`, `projects.job.create`, `projects.job.update`, `projects.stage_gate.approve` |
| `procurement` (3) | `procurement.requisition.read`, `procurement.requisition.create`, `procurement.purchase_order.approve` |
| `workforce` (2) | `workforce.roster.read`, `workforce.roster.manage` |
| `finance` (5) | `finance.invoice.read`, `finance.invoice.create`, `finance.invoice.issue`, `finance.receivables.reconcile`, `finance.ledger.export` |
| `government_tenders` (4) | `government_tenders.bid.read`, `government_tenders.bid.create`, `government_tenders.bid.update`, `government_tenders.bid.submit` |
| `documents` (3) | `documents.file.read`, `documents.file.upload`, `documents.file.approve` |
| `ai_automations` (2) | `ai_automations.rule.read`, `ai_automations.rule.manage` |
| `administration` (8) | `administration.organisation.read`, `administration.organisation.update`, `administration.department.manage`, `administration.membership.read`, `administration.membership.manage`, `administration.role.read`, `administration.role.manage`, `administration.audit_log.read` |
| `settings` (2) | `settings.workspace.read`, `settings.workspace.update` |

## 3. Governance Safety Invariants

- **Privilege Escalation Prevention**: Actors cannot assign permissions they do not personally hold.
- **Last-Governance-Holder Protection**: Suspended/revoked transitions or role removals that would leave an organisation with zero active holders of `administration.role.manage` + `administration.membership.manage` are rejected with HTTP 400/409 inside an organisation row lock (`SELECT ... FOR UPDATE`).
- **Bid Lock Separation**: `government_tenders.bid.update` cannot transition a tender to `"submitted"`; callers must invoke `POST /api/v1/tenders/{id}/submit` requiring `government_tenders.bid.submit`.
