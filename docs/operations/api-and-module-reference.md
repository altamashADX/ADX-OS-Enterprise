# ADX OS API & Module Reference (`v0.4.0`)

All OS endpoints sit under `/api/v1` (proxied from the browser at `/api/os/*`) and derive organisation scope strictly from `AuthorizedPrincipal.principal.organisation.id`.

| Domain | Endpoints | Frontend Workspace |
|---|---|---|
| **Health & Auth** | `GET /health`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`, `GET /auth/me`, `GET /auth/memberships`, `GET /auth/context`, `POST /auth/select-organisation`, `GET /auth/permissions`, `GET /auth/sessions` | `/os/login`, `/os/settings` |
| **Command Centre & BI** | `GET /command-centre/overview`, `GET /bi/analytics`, `GET /bi/export-csv` | `/os`, `/os/analytics` |
| **CRM & Sales** | `GET/POST /crm/enquiries`, `POST /crm/enquiries/{id}/convert`, `GET/POST /crm/customers`, `GET/POST /crm/opportunities`, `PATCH /crm/opportunities/{id}`, `GET/POST /crm/activities` | `/os/crm` |
| **Commercial & Rate Library** | `GET/POST /commercial/rate-library`, `GET/POST /commercial/quotations`, `POST /commercial/quotations/{id}/submit-approval`, `POST /commercial/quotations/{id}/accept`, `GET /commercial/quotations/{id}/pdf` | `/os/commercial` |
| **Projects & Site Ops** | `GET/POST/PATCH /projects`, `POST /projects/{id}/milestones`, `POST /projects/{id}/milestones/{ms_id}/complete`, `GET/POST /site-logs` | `/os/projects`, `/os/site-ops` |
| **Procurement, Inventory & Production** | `GET/POST /procurement/suppliers`, `GET/POST /procurement/orders`, `POST /procurement/orders/{id}/{submit-approval,approve,receive-grn}`, `GET/POST /inventory/items`, `GET /inventory/movements`, `POST /inventory/items/{id}/movements`, `GET/POST /production/work-orders`, `PATCH /production/work-orders/{id}` | `/os/procurement`, `/os/inventory`, `/os/production` |
| **Finance & Tally XML** | `GET/POST /finance/records`, `POST /finance/records/{id}/{issue,record-payment}`, `GET /finance/ageing`, `GET /finance/records/{id}/tally-xml` | `/os/finance` |
| **Tenders & Workforce** | `GET/POST /tenders`, `PATCH /tenders/{id}`, `POST /tenders/{id}/submit`, `GET/POST /workforce/employees`, `GET/POST /workforce/attendance` | `/os/tenders`, `/os/workforce` |
| **Documents, Tasks, Approvals & Notifications** | `GET /documents`, `POST /documents/upload`, `GET /documents/{id}/download`, `POST /documents/{id}/approve`, `GET/POST/PATCH /tasks`, `GET/POST /approvals`, `POST /approvals/{id}/decide`, `GET /notifications`, `POST /notifications/{id}/read` | `/os/documents`, `/os/tasks` |
| **AI, Automations & Integrations** | `GET /automations`, `PATCH /automations/{id}/toggle`, `POST /ai/assist`, `GET /integrations/status`, `POST /workspace/initialize-starter` | `/os/ai-automations`, `/os/settings` |
| **RBAC Governance, CMS & Audit** | `GET /admin/permissions`, `GET/POST/PATCH /admin/roles`, `PUT /admin/roles/{id}/permissions`, `GET /admin/memberships`, `POST/DELETE /admin/memberships/{id}/roles`, `PATCH /admin/memberships/{id}/status`, `GET /admin/audit-logs`, `GET /admin/audit-logs/{id}`, `GET/POST/PATCH/DELETE /cms/*` | `/os/administration` |
| **Public Site Intake** | `POST /public/enquiries`, `GET /public/cms/projects`, `GET /public/cms/insights`, `GET /public/cms/services` | `/`, `/quote`, `/projects`, `/insights`, `/services` |
