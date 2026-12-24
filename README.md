# ADX OS — Enterprise Operating System & Digital Flagship

**Production Ecosystem:** `ADX OS ERP + AD Graphics & Company`
**Organisation:** AD Graphics & Company — Kolkata, West Bengal, India

---

## Architecture Overview

- **`apps/web`** — Next.js `16.5.1` (App Router, Turbopack, TypeScript, Tailwind CSS `4.3.3`)
  - **Public Acquisition Website (`/`)**: Editorial flagship, 10 priority Kolkata service landing pages (`/services/*`), portfolio dossiers (`/projects/*`), filterable project & workshop gallery (`/gallery`), technical insights (`/insights/*`), FAQs (`/faqs`), contact (`/contact`), and RFQ intake (`/quote`).
  - **SEO / AEO / GEO / LLMO**: `/robots.txt`, `/sitemap.xml`, `/llms.txt`, and unified `LocalBusiness` / `Service` / `Article` / `FAQPage` JSON-LD anchored to `@id: https://www.adgraphicscompany.com/#business`.
  - **Internal ADX OS Workspace (`/os/*`)**: Protected (`noindex, nofollow`) command centre, live website enquiry CRM inbox, RBAC governance, and CMS administration.
- **`services/api`** — FastAPI + SQLAlchemy Async + PostgreSQL `16` + Alembic (`001`–`005`)
  - Preserved auth, RBAC, immutable `audit_logs`, and encrypted backup/restore tooling.
  - Public enquiry intake (`POST /api/v1/public/enquiries`), CRM enquiry management (`/api/v1/crm/enquiries*`), and CMS endpoints (`/api/v1/cms/*`).

## Verified Business Context

- **Studio & Office:** 47 Muzaffar Ahmed Street, Kolkata – 700016, West Bengal, India
- **Fabrication Facility:** 8A, Ripon Street, Kolkata – 700016, West Bengal, India
- **Phone / WhatsApp:** `+91 98310 62459`

## Local Setup & Deployment

See [Deployment & Environment Guide](docs/architecture/deployment-and-env-guide.md) and [Technical Audit Report](docs/architecture/technical-audit-report.md).
