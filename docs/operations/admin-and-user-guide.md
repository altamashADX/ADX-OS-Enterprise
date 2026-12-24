# ADX OS Administrator & User Operations Guide

## 1. Signing In & Navigating ADX OS

1. Open `/os/login` and authenticate with your global ADXverse email and password.
2. Sessions use `HttpOnly` encrypted/signed access & refresh cookies paired with CSRF verification (`X-CSRF-Token`).
3. Use `Ctrl+K` (or the Command Bar) anywhere inside `/os` to jump across all 17 enterprise workspaces.
4. When unauthenticated, workspaces display explicitly labeled `DEMO` records so evaluation layouts never leak live customer or financial data.

## 2. Standard End-to-End Business Flow (AD Graphics & Company)

1. **Enquiry & CRM (`/os/crm`)**: Review inbound enquiries submitted via the public site (`/quote` -> `POST /api/v1/public/enquiries`) or log new clients manually. Convert qualified enquiries directly into Customer Accounts + Sales Opportunities (`POST /api/v1/crm/enquiries/{id}/convert`).
2. **Estimation & Quotations (`/os/commercial`)**: Use starter Rate Library items to assemble BOQ lines with `sqft`, `rft`, or unit calculations, apply installation, overhead, contingency, discounts, and GST, submit for internal approval, accept the quotation, and download the generated PDF quotation (`GET /api/v1/commercial/quotations/{id}/pdf`).
3. **Projects & Stage Gates (`/os/projects`)**: Create an execution project (manually or from an accepted quote) and sign off sequential milestone stage gates (`Brief -> Design -> Fabrication -> QA -> Installation & Handover`).
4. **Procurement & Warehouse Inventory (`/os/procurement`, `/os/inventory`)**: Register vendors, raise Purchase Orders, submit & approve them, log GRN receipts (`POST /api/v1/procurement/orders/{id}/receive-grn`) which automatically credit Inventory SKUs via append-only `StockMovement` logs, and issue stock directly to project jobs without allowing negative balances.
5. **Workshop Production & Site Operations (`/os/production`, `/os/site-ops`)**: Raise CNC routing, metal fabrication, LED channel, or UV print work orders and record daily site logs, worker counts, progress %, and safety checklists.
6. **Operational Finance & Tally XML Handoff (`/os/finance`)**: Create draft invoices, proformas, advances, or vendor bills, issue records, log partial or full settlements (`UTR/NEFT`), review ageing buckets, and export Tally Prime-compatible voucher XML (`GET /api/v1/finance/records/{id}/tally-xml`).
7. **Tasks, Approvals, Tenders, HR & Documents (`/os/tasks`, `/os/tenders`, `/os/workforce`, `/os/documents`)**: Manage cross-module tasks, decide queued approval requests, lock government tender bids, log employee attendance, and store SHA-256 checksummed shop drawings and dossiers.
8. **AI Insights & Analytics (`/os/ai-automations`, `/os/analytics`)**: View live BI conversion, inventory valuation, and CSV exports, or run tenant-scoped operational risk briefings where critical approvals always remain human-controlled.

## 3. Governance & Audit Rules (`/os/administration`)

- `OWNER_DIRECTOR` possesses all 46 permissions through live RBAC—never via authorization bypasses.
- The organisation must always retain at least one active membership holding governance control (`administration.role.manage` + `administration.membership.manage`).
- Every write and audit-detail access event writes an append-only row into `audit_logs` protected at the PostgreSQL layer by trigger `trg_audit_logs_immutable`.
