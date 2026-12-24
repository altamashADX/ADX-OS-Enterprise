# ADX OS — Isolated PostgreSQL Restore & Verification Runbook

## 1. Safety & Target Isolation Architecture

1. **Never overwrite `adx_os` in-place:** [restore_postgres.py](file:///c:/Users/altam/Downloads/adx-os/infrastructure/backup/restore_postgres.py) restores **only** into a newly created or verified-empty database on an isolated PostgreSQL 16 server or container.
2. **Fail-Closed Destination Identity (No Boolean Override):**
   - `--target-host` and `--target-port` are always **mandatory** (no default `127.0.0.1:5432`).
   - Host-targeted restores (and any non-loopback jump from a container) resolve the target hostname once, verify **every** returned IP address against **`ADX_RESTORE_ALLOWED_TARGETS`** (`host:port` list, e.g. `127.0.0.1:55432,10.20.0.10:5432`) and **`ADX_RESTORE_PRODUCTION_HOSTS`**, and pin the validated IP (`PGHOSTADDR` for `psql`/`pg_restore`, direct IP for `alembic check`) across all connections while stripping inherited `PGHOSTADDR`, `PGHOST`, `PGSERVICE`, `PGSERVICEFILE`, `PGPASSWORD`, and routing overrides.
   - Refuses `adx_os`, `postgres`, `template0`, `template1`, Docker container `adx_os_postgres` (and `ADX_RESTORE_FORBIDDEN_CONTAINERS`), any endpoint or resolved IP matching **`ADX_RESTORE_PRODUCTION_HOSTS`**, any server whose `pg_control_system().system_identifier` is missing, non-numeric, or matches **`ADX_RESTORE_FORBIDDEN_SYSTEM_IDS`**, and any PostgreSQL instance hosting an existing `adx_os` database.
   - Refuses combining `--docker-container` with `--alembic-api-root` (preventing Docker-container `pg_restore` from splitting across a host loopback `alembic check` target).
   - Development/test host restores cannot target loopback port `5432` and require isolated database names (`*_dev`/`*_test`/`*_restore`).
   - **TLS & Alembic Note:** `psql`/`pg_restore` support `PGHOSTADDR` IP pinning alongside `-h <hostname>` TLS certificate hostname/SNI verification (`--ssl-mode verify-full --ssl-root-cert <ca.crt>`). Because `asyncpg` does not separate TCP `hostaddr` from TLS SNI/certificate hostname, `--alembic-api-root` with `--ssl-mode verify-ca`/`verify-full` requires an explicit IP literal target (with IP SAN certificate); otherwise omit `--alembic-api-root` or run `alembic check` locally against the pinned IP.
3. **Catalog-Wide Emptiness & Non-Destructive Guarantee:**
   - Never runs `DROP DATABASE`, `pg_restore --clean`, or `pg_restore --if-exists`.
   - Verifies zero non-system schemas, relations (tables, views, materialized views, sequences, foreign tables), functions, custom types, non-default extensions, and event triggers before restoring.
4. **Private Key & Temp File Security:**
   - Decryption private keys (`AGE-SECRET-KEY-...`) are **never** accepted as CLI flags or environment variables. Supply a protected `--identity-file` or hidden `--prompt-identity` (which keeps prompted keys out of disk files).
   - **POSIX:** Temp directories (`0700`) and sensitive files (`0600`) fail closed if permissions fail verification.
   - **Windows:** POSIX `chmod` does not protect NTFS files; `restore_postgres.py` enforces NTFS DACL verification via `icacls` and fails closed if broad principals (`Everyone`, `BUILTIN\Users`, `Authenticated Users`) have access. Linux/POSIX recovery hosts remain the primary supported production DR environment.
5. **No Automatic Cluster Role Creation:**
   - `restore_postgres.py` never runs `CREATE ROLE` or `ALTER ROLE`. Pre-provision `adx_os_app` ([postgres-init-roles.sql](file:///c:/Users/altam/Downloads/adx-os/infrastructure/docker/postgres-init-roles.sql)) and `adx_os_backup` ([postgres-backup-role.sql](file:///c:/Users/altam/Downloads/adx-os/infrastructure/backup/postgres-backup-role.sql)) separately before passing `--apply-db-grants`. Missing roles fail closed when `--apply-db-grants` is set.

---

## 2. Isolated Restore & Verification Workflow

### Step 1 — Pre-Flight on Isolated Recovery Server

Start a clean PostgreSQL 16 container or isolated recovery database instance (ensure `adx_os` does not exist on that instance). Pre-create `adx_os_app` and `adx_os_backup` out-of-band as PostgreSQL administrator if verifying roles.

### Step 2 — Run Verified Isolated Restore

```bash
export ADX_RESTORE_ALLOWED_TARGETS="127.0.0.1:55432"
export ADX_RESTORE_PRODUCTION_HOSTS="prod-db.internal"
export PGPASSFILE="/secure/restore.pgpass"

python infrastructure/backup/restore_postgres.py \
  --environment recovery \
  --manifest /path/to/adx_os_production_daily_<stamp>_rev004_<id>.manifest.json \
  --target-host 127.0.0.1 \
  --target-port 55432 \
  --target-database adx_os_restore_verify \
  --target-user adx_os_user \
  --identity-file /secure/offline_age_identity.key \
  --create-target-db \
  --apply-db-grants \
  --alembic-api-root services/api
```

*(For container-based local drills, pass `--docker-container <isolated_container> --target-host 127.0.0.1 --target-port 5432`. In `staging`/`recovery` or for `production`-origin backups, bootstrap seal verification and role verification default to required unless `--allow-unbootstrapped` or `--verify-roles skip` is passed explicitly.)*

### Step 3 — Verification Gate Output

A passing run prints `"status": "verified"` and confirms:
- Encrypted SHA-256 and `.sha256` sidecar match manifest prior to decryption.
- Plaintext byte count, `PGDMP` magic header, plaintext SHA-256, and streamed `pg_restore --list` TOC pass prior to restore.
- Atomic `--exit-on-error --single-transaction` `pg_restore` succeeds.
- `alembic_version == 005` (validated via cumulative migration-aware schema expectations, plus passwordless ephemeral `ADX_ALEMBIC_CREDENTIAL_FILE` -> `URL.create()` `alembic check` when `--alembic-api-root` is given in host mode, supporting special characters `@`, `:`, `/`, `#`, `?`, `%`, and `\` without exposing passwords in env, URLs, argv, or logs).
- All 15 tables (including `enquiries`, `cms_projects`, `cms_insights`, `cms_service_overrides`), sequences, `set_updated_at()` + `prevent_audit_log_mutation()`, 7 triggers (including functional `set_updated_at()` probe), 22 indexes, 21 foreign keys, 13 check constraints, and 4 explicit unique constraints are present.
- Rolled-back `UPDATE`/`DELETE` probes on `audit_logs` are rejected explicitly by the trigger (`append-only` message + `ERRCODE 42501`).
- Active `ADG` organisation, 46 global permissions, and 46 `OWNER_DIRECTOR` grants match; `bootstrap.owner.provisioned` + active `OWNER_DIRECTOR` user verified without exposing PII.
- Rolled-back `adx_os_app` (`SELECT`, `INSERT` on `audit_logs`, denied `UPDATE`/`DELETE` on `audit_logs`, denied `DELETE` on `users`, denied DDL) and `adx_os_backup` least-privilege probes pass.

---

## 3. Residual Temporary-File Recovery (Power Loss / `SIGKILL`)

Normal errors, `KeyboardInterrupt`, and `SIGTERM`/`SIGHUP` invoke `finally` cleanup to delete `adx_os_restore_*` temp directories (containing ephemeral plaintext `.dump` and `.pgpass` files). Because OS `SIGKILL` (`kill -9`) or sudden power loss bypasses user-space cleanup handlers:

1. Immediately inspect the OS temp directory (`/tmp/adx_os_restore_*` or `%TEMP%\adx_os_restore_*`) and container `/tmp/adx_pgpass.*` / `/tmp/adx_restore_in.*` after any unclean crash.
2. Securely remove any leftover `adx_os_restore_*` directories before resuming operations:
   ```bash
   rm -rf /tmp/adx_os_restore_*
   ```

---

## 4. Controlled Production Cutover Checklist *(Manual Operator Gate Only)*

Promotion to live traffic is intentionally **not automated** in `restore_postgres.py`. After isolated verification passes:

1. Confirm Owner/Director approval of the verified `VerificationReport` counts and latest audit timestamp (acceptable RPO).
2. Enable maintenance mode / freeze writes on the broken or old primary and retain a forensic snapshot if investigating an incident.
3. Verify the target recovery server runs `adx_os_app` for runtime `DATABASE_URL`, `adx_os_user` for migrations only, and `adx_os_backup` for scheduled backups.
4. Rotate `JWT_SECRET_KEY`, `REFRESH_TOKEN_HMAC_SECRET`, and DB passwords (and revoke sessions if the incident involved credential compromise).
5. Cut over `DATABASE_URL` / DNS, verify `/api/v1/health` and Owner login, and trigger a fresh encrypted baseline backup immediately.
