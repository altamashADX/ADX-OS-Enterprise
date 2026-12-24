# ADX OS Production Deployment Runbook

## 1. Architecture Summary

- **Frontend**: `apps/web` (Next.js 16.5.1, React 19, Tailwind CSS 4) served via Node (`:3000`) behind Caddy TLS.
- **Backend**: `services/api` (FastAPI, SQLAlchemy 2.x async, Alembic, Argon2id, PyJWT) served via Uvicorn (`:8000`).
- **Database**: PostgreSQL 16 (`adx_os`) with separate schema-owner/migration and least-privilege runtime connections.
- **Worker**: standalone automation/outbox loop (`python -m app.worker`).

## 2. Pre-Deployment Checklist

1. Configure `.env.prod` from `infrastructure/docker/.env.prod.example` on the production host. Keep it outside Git and restrict file permissions (for example, `chmod 600 .env.prod`).
2. Generate unique high-entropy values for `POSTGRES_PASSWORD`, the `adx_os_app` password, and `JWT_SECRET_KEY`. Use a separate password for the migration and runtime database roles.
3. Set `MIGRATION_DATABASE_URL` to the schema-owner connection and `DATABASE_URL` to the least-privilege `adx_os_app` connection.
4. Confirm `ENVIRONMENT=production`, `COOKIE_SECURE=true`, `OWNER_BOOTSTRAP_ENABLED=false`, and `ENABLE_API_DOCS=false`.
5. Confirm exact HTTPS origins in `CORS_ORIGINS`; do not use wildcards.
6. Point only the `os.adxverse.com` DNS A/AAAA record to the production host. Do not change the existing `adxverse.com` or `www.adxverse.com` DNS/Cloudflare Workers deployment. Allow inbound TCP 80/443 only (plus restricted SSH); do not expose PostgreSQL or Uvicorn.

## 3. Database Provisioning, Migration & Seeding Sequence

Run these commands from the repository root on the production host. They deliberately start PostgreSQL first and run schema operations with the migration connection before starting API traffic.

```bash
COMPOSE="docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod"
# Export only the migration URL needed by the one-off schema commands.
export MIGRATION_DATABASE_URL="$(sed -n 's/^MIGRATION_DATABASE_URL=//p' .env.prod)"
test -n "$MIGRATION_DATABASE_URL" || { echo "MIGRATION_DATABASE_URL is missing"; exit 1; }

# Start only the database.
$COMPOSE up -d postgres

# Apply the current schema using the schema-owner URL.
$COMPOSE run --rm --no-deps -e DATABASE_URL="$MIGRATION_DATABASE_URL" --entrypoint alembic api upgrade head
$COMPOSE run --rm --no-deps -e DATABASE_URL="$MIGRATION_DATABASE_URL" --entrypoint alembic api check

# Seed the ADG foundation idempotently (organisation, departments, roles, permissions).
$COMPOSE run --rm --no-deps -e DATABASE_URL="$MIGRATION_DATABASE_URL" --entrypoint python api -m app.db.seed.foundation

# Create/refresh the least-privilege runtime role grants after migrations.
$COMPOSE exec -T postgres psql -U adx_os_user -d adx_os < infrastructure/docker/postgres-init-roles.sql
```

Set a strong password for the runtime role using an interactive `psql` session (do not put it in shell history or SQL files):

```bash
$COMPOSE exec postgres psql -U adx_os_user -d adx_os
```

At the `psql` prompt run `\\password adx_os_app`, then quit. Update `DATABASE_URL` in the host-only `.env.prod` with that password and verify that it connects. The `MIGRATION_DATABASE_URL` remains separate and is not passed to long-running API/worker containers.

If this is an existing database, take and verify a pre-migration backup before applying migrations.

## 4. Initial Owner Bootstrap

Provision the first Owner/Director exactly once after the schema and foundation data exist. Use the migration/schema-owner connection only for migrations and seeding; use the documented bootstrap CLI procedure with the runtime app connection for the application owner. Temporarily enable `OWNER_BOOTSTRAP_ENABLED=true` only for the one-off bootstrap command, then immediately restore it to `false`. Never leave owner bootstrap enabled in the running API service.

```bash
$COMPOSE run --rm --no-deps -e OWNER_BOOTSTRAP_ENABLED=true api python -m app.cli.bootstrap_owner --email owner@company.example --full-name "Organisation Owner"
```

After authenticating as Owner/Director, initialize starter catalogs in `/os/administration` and verify the initial owner can access only the intended organisation.

## 5. Application Build, Reverse Proxy & Dual-Domain Launch

Once migrations, role grants, and owner bootstrap are complete:

```bash
$COMPOSE up -d --build
$COMPOSE ps
$COMPOSE logs --tail=100 api web worker caddy
```

Caddy terminates HTTPS only for `os.adxverse.com` (`web:3000`). The public `adxverse.com` and `www.adxverse.com` website remains on its existing Cloudflare Workers deployment. PostgreSQL and Uvicorn are bound to loopback only. Confirm the API health endpoint through the internal network and the public OS sign-in page over HTTPS before inviting users.

## 6. Multi-Tenant Client Organisation Onboarding

Provision additional organisations only through the supported CLI after verifying the platform Owner workflow:

```bash
python -m app.cli.provision_organisation \
  --code ACME \
  --name "Acme Infrastructure Pvt Ltd" \
  --owner-email founder@acme.example \
  --owner-name "Acme Founder"
``

Verify outbound email delivery before relying on invitation links. Keep SMTP credentials in the host-only environment file or a secret manager.

## 7. Health Checks, Logs & Monitoring

- **Health endpoint**: `GET /api/v1/health` returns service identity and API version.
- **Structured JSON logging**: `LOG_FORMAT=json` emits request correlation and tenant/actor context without logging passwords, tokens, or Authorization headers.
- **Security**: verify HTTPS redirects, secure cookies, CSRF checks, rate limits, tenant isolation, RBAC, and append-only audit/inventory ledgers in staging before production sign-off.
- Configure uptime monitoring for both the public OS route and API health route; alert on failed health checks, repeated 5xx responses, disk pressure, and backup failures.

## 8. Backup, Restore Verification & Rollback

1. Configure the encrypted backup tooling using `infrastructure/backup/.env.backup.example` and the separate backup role. Keep encryption identities and private keys outside the application host/repository.
2. Run `infrastructure/backup/backup_postgres.py` on a defined schedule, store encrypted backups off-host, and verify SHA-256 manifests.
3. Periodically restore into an isolated disposable database using `infrastructure/backup/restore_postgres.py`; a successful backup job alone is not proof of recoverability.
4. Before upgrades, create and verify a pre-migration backup. Roll back application images first where schema compatibility permits. Never downgrade a production schema without a tested, version-specific recovery plan and a verified backup.
