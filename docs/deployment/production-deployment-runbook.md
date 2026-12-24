# ADX OS Production Deployment Runbook

## 1. Architecture Summary

- **Frontend**: `apps/web` (Next.js 16.5.1, React 19, Tailwind CSS 4) served via Node (`:3000`) behind a TLS reverse proxy (Caddy, Nginx, or Cloudflare Tunnel). Browser API traffic routes through `/api/os/[...path]` to the backend.
- **Backend**: `services/api` (FastAPI, SQLAlchemy 2.x async, Alembic, Argon2id, PyJWT) served via Uvicorn (`:8000`).
- **Database**: PostgreSQL 16 (`adx_os`) with separated roles:
  - `adx_os_user` (schema owner used ONLY for Alembic migrations)
  - `adx_os_app` (least-privilege DML runtime role; `INSERT, SELECT, UPDATE` without `DROP`/`TRUNCATE`, no `UPDATE/DELETE` on `audit_logs` or `inventory_movements`)
  - `adx_os_backup` (read-only logical dump role)

## 2. Pre-Deployment Checklist

1. Configure `.env.prod` from `infrastructure/docker/.env.prod.example` on the production host (never commit `.env*` to Git).
2. Generate high-entropy secrets (`>= 32` characters, non-placeholder) for `JWT_SECRET_KEY` and PostgreSQL passwords.
3. Confirm `ENVIRONMENT=production`, `COOKIE_SECURE=true`, `OWNER_BOOTSTRAP_ENABLED=false`, and `ENABLE_API_DOCS=false`.
4. Confirm exact origin values in `CORS_ORIGINS` (wildcards are rejected by backend configuration validation).

## 3. Database Provisioning, Migration & Seeding Sequence

1. Start PostgreSQL and provision database roles using `infrastructure/docker/postgres-init-roles.sql` and `infrastructure/backup/postgres-backup-role.sql` (following `docs/database/runtime-role-transition.md` and `docs/database/backup-role-provisioning.md`).
2. Take a pre-migration backup (`infrastructure/backup/backup_postgres.py`) if upgrading an existing environment.
3. Run Alembic migrations using the schema-owner connection string (`adx_os_user`):
   ```bash
   alembic upgrade head
   alembic check
   ```
   Expected head revision: `007`.
4. Run idempotent foundation seeding (organisation `ADG`, 8 departments, 7 system roles, 46 permissions):
   ```bash
   python -m app.db.seed.foundation
   ```
5. Provision the initial Owner/Director **only once** via CLI (temporarily set `OWNER_BOOTSTRAP_ENABLED=true` for the single command, then immediately revert to `false`):
   ```bash
   python -m app.cli.bootstrap_owner --email owner@company.example --full-name "Organisation Owner"
   ```
6. After authenticating as Owner/Director, click **Initialize Starter Catalogs** in `/os/administration` (or call `POST /api/v1/workspace/initialize-starter`) to load starter Rate Library items and Automation Rules.

## 4. Application Build, Reverse Proxy & Dual-Domain Launch

Using `infrastructure/docker/docker-compose.prod.yml` and `infrastructure/caddy/Caddyfile`:
```bash
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod up -d --build
```
The bundled Caddy proxy terminates automatic HTTPS for `adxverse.com` / `www.adxverse.com` (`adxverse:3003`, including `/adx-os`) and `os.adxverse.com` (`web:3000`). Do not expose PostgreSQL (`:5432`) or internal Uvicorn ports publicly.

## 5. Multi-Tenant Client Organisation Onboarding (SaaS Provisioning)

To provision a new client organisation with isolated PostgreSQL RLS, 8 departments, 7 baseline roles, 46 permissions, starter catalogs, and an initial Owner invite link:
```bash
python -m app.cli.provision_organisation \
  --code ACME \
  --name "Acme Infrastructure Pvt Ltd" \
  --owner-email founder@acme.example \
  --owner-name "Acme Founder"
```
Verify outbound email delivery anytime from **System Settings → External Integrations → SMTP Email Delivery Check** (`POST /api/v1/integrations/test-smtp`).

## 6. Health Checks, Logs & Monitoring

- **Health endpoint**: `GET /api/v1/health` returns service identity and API version.
- **Structured JSON logging**: `LOG_FORMAT=json` emits `request_id`, `organisation_id`, and `actor_membership_id` per request without logging passwords, tokens, or Authorization headers.
- **Audit immutability & RLS**: PostgreSQL triggers `trg_audit_logs_immutable` (`004`) and `trg_inventory_movements_immutable` (`007`) enforce append-only ledgers, while `FORCE ROW LEVEL SECURITY` (`007`) isolates every tenant table via transaction-local `app.organisation_id` session context.

## 6. Backup, Isolated Restore Verification & Rollback

1. **Automated encrypted backups**: Use `infrastructure/backup/backup_postgres.py` (uses `pg_dump -Fc` + `age` asymmetric public-key encryption + SHA-256 manifest). Retention target: 30 daily, 12 weekly, 12 monthly + pre-migration snapshots.
2. **Restore verification**: Periodically verify backups into an isolated disposable target with `infrastructure/backup/restore_postgres.py` following `docs/database/restore-and-verification-runbook.md`.
3. **Code/Migration rollback**:
   - Stop `api` and `web` containers before downgrading schema.
   - Roll back schema cleanly (`alembic downgrade 005` etc.) ONLY after verifying application version compatibility and taking a snapshot.
