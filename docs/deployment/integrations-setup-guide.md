# ADX OS External Integrations Setup Guide

ADX OS runs cleanly out of the box with zero external SaaS dependencies: every adapter reports honest live configuration status via `GET /api/v1/integrations/status` and **System Settings → External Integrations**.

| Integration | Backend Env Variables | Default Behavior When Unset |
|---|---|---|
| **Tally Prime (Statutory Accounting)** | `TALLY_ENDPOINT_URL` (optional live server URL) | Standard Tally Voucher XML exports (`GET /api/v1/finance/records/{id}/tally-xml`) work immediately offline without configuration. |
| **Email / SMTP Notifications** | `PUBLIC_WEB_ORIGIN`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS`, `ENQUIRY_NOTIFICATION_FROM`, `ENQUIRY_NOTIFICATION_TO` | In-app `notifications` inbox stores all alerts; outbound invitation, recovery, and enquiry emails activate when `SMTP_HOST` is set. Test live via **Settings → Send Test Email**. |
| **Zoho Mail** | `ZOHO_CLIENT_ID` | Reported as `not_configured` until OAuth client ID is supplied in environment config. |
| **ClickUp Task Sync** | `CLICKUP_TEAM_ID` | ADX OS native Tasks (`POST /api/v1/tasks`) operates standalone; external bridge remains disabled until configured. |
| **WhatsApp Business Cloud** | `WHATSAPP_PHONE_NUMBER_ID` | Disabled safely; notifications stay internal to `/os/tasks` until WhatsApp Cloud credentials are configured. |
| **Object Storage (S3 / Cloudflare R2)** | `STORAGE_S3_BUCKET`, `STORAGE_S3_ENDPOINT`, `STORAGE_S3_REGION`, `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`, `DOCUMENTS_UPLOAD_DIR` | Controlled Documents upload securely to verified local path `DOCUMENTS_UPLOAD_DIR` with SHA-256 digests and size/type validation, or switch seamlessly to S3/R2 when bucket credentials are configured. |
| **AI Insights Provider** | `AI_PROVIDER_API_KEY`, `AI_PROVIDER_MODEL` | Operates in `deterministic_local` mode using live tenant-scoped SQL metrics; external LLM augmentation activates when API key is provided. |

## Security Rules for Credentials

1. Store secrets **only** in host `.env` or secret managers—never in repository files, Docker images, frontend environment variables (`NEXT_PUBLIC_*`), or audit logs.
2. AI Assist (`POST /api/v1/ai/assist`) strictly preserves `human_approval_required: true`: AI outputs never bypass RBAC or issue financial/commercial approvals.
3. Tally Prime remains the authoritative statutory ledger; ADX OS manages operational billing, milestones, payment tracking, ageing, and XML handoff vouchers.
