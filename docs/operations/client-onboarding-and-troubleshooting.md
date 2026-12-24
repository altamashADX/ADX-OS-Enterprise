# Client Onboarding & Troubleshooting Playbook

## 1. Day-One Client Onboarding Sequence (`AD Graphics & Company`)

1. Sign in as Owner/Director (`owner@company.example`) at `/os/login`.
2. Navigate to `/os/administration` and click **Initialize Starter Catalogs** to load starter Fabrication & Signage Rate Library entries and default Automation Rules.
3. Navigate to `/os/settings` and verify theme preference (`Dark Mode` default `#0D0D0D` / `#D4AF37`, or `Light Mode`) and inspect `External Integrations` status.
4. Onboard staff accounts through administration governance workflows, assigning baseline roles (`OPERATIONS_MANAGER`, `SALES_EXECUTIVE`, `ESTIMATION_TEAM`, `ACCOUNTS`, `SITE_SUPERVISOR`, `FABRICATION_TEAM`) rather than granting `OWNER_DIRECTOR` broadly.
5. Verify automated backup and restore testing schedules per `docs/database/restore-and-verification-runbook.md`.

## 2. Common Troubleshooting Checks

| Symptom | Root Cause & Verification |
|---|---|
| Workspace shows `DEMO` banner after login | Check browser cookies on the same origin (`adx_access_token`, `adx_csrf_token`), or click **Sign In** -> `/os/login`. Verify `/api/v1/health` returns `200 OK`. |
| Mutation returns HTTP `403` | Confirm CSRF header (`X-CSRF-Token`) matches `adx_csrf_token` cookie and that the signed-in membership holds the specific module permission (inspect via `GET /api/v1/auth/permissions`). |
| Login returns HTTP `500` on startup | Verify `JWT_SECRET_KEY` is configured in `services/api/.env` (`>= 32` non-placeholder characters). |
| Document upload rejected (`400`) | Verify allowed extension (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.txt`, `.csv`, `.docx`, `.xlsx`), file size limits, and write access on `DOCUMENTS_UPLOAD_DIR`. |
| Inventory deduction fails (`400`) | Stock issuance prevents negative balances; verify current `quantity_on_hand` in `/os/inventory` or receive a GRN against an approved PO first. |
| Quotation acceptance returns (`400`) | Quotations must pass internal approval (`submit-approval` -> `approved`) before client acceptance (`accept`). |
| Tender `PATCH` blocked with `403` when setting `submitted` | Use `POST /api/v1/tenders/{id}/submit` with `government_tenders.bid.submit` permission. |
