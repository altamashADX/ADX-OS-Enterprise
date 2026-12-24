"""Phase 8.3.2 tests: read-only backup role (`adx_os_backup`), encrypted pg_dump -Fc,
SHA-256 verification, manifest hygiene, no-overwrite, and fail-closed guarantees.

Runs exclusively against an isolated ephemeral PostgreSQL 16 Docker container with
no published host ports, leaving primary `adx_os` and its cluster roles untouched.
"""

from __future__ import annotations

import json
import logging
import os
import re
import secrets
import shutil
import subprocess
import sys
import time
import uuid
from collections.abc import Iterator
from pathlib import Path

import pyrage
import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]
_BACKUP_DIR = _REPO_ROOT / "infrastructure" / "backup"
_ROLE_SQL_PATH = _BACKUP_DIR / "postgres-backup-role.sql"


def _expected_alembic_head() -> str:
    from alembic.config import Config as AlembicConfig
    from alembic.script import ScriptDirectory

    cfg = AlembicConfig(str(_REPO_ROOT / "services" / "api" / "alembic.ini"))
    head = ScriptDirectory.from_config(cfg).get_current_head()
    assert head is not None
    return head

if str(_BACKUP_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKUP_DIR))

import backup_postgres  # noqa: E402
from backup_postgres import (  # noqa: E402
    BackupArtifactExistsError,
    BackupConfig,
    BackupConfigError,
    BackupDumpError,
    BackupEncryptionError,
    BackupVerificationError,
    create_encrypted_backup,
    main as backup_cli_main,
)


def _strip_sql_comments(sql_text: str) -> str:
    no_block = re.sub(r"/\*.*?\*/", "", sql_text, flags=re.DOTALL)
    return "\n".join(re.sub(r"--.*$", "", line) for line in no_block.splitlines())


def _docker_exec(
    container: str,
    args: list[str],
    *,
    stdin_text: str | None = None,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["docker", "exec", "-i", container, *args],
        input=stdin_text,
        capture_output=True,
        text=True,
        check=False,
    )


def _psql_in_container(
    container: str,
    *,
    user: str,
    password: str,
    database: str,
    sql: str,
) -> subprocess.CompletedProcess[str]:
    escaped_pw = password.replace("\\", "\\\\").replace(":", "\\:")
    pgpass_line = f"127.0.0.1:5432:{database}:{user}:{escaped_pw}"
    script = (
        'IFS= read -r pgpass_line || exit 91; '
        'tmp_pg=$(mktemp /tmp/adx_test_pgpass.XXXXXX) || exit 92; '
        'chmod 600 "$tmp_pg" && trap \'rm -f "$tmp_pg"\' EXIT; '
        'printf "%s\\n" "$pgpass_line" > "$tmp_pg"; '
        'export PGPASSFILE="$tmp_pg"; '
        'exec psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 5432 -U "$1" -d "$2" -tAc "$3"'
    )
    return _docker_exec(
        container,
        ["sh", "-c", script, "--", user, database, sql],
        stdin_text=pgpass_line + "\n",
    )


@pytest.fixture(scope="module")
def ephemeral_backup_pg() -> Iterator[dict[str, str]]:
    """Spin up a self-contained disposable PostgreSQL 16 container for backup tests."""
    docker_bin = shutil.which("docker")
    if not docker_bin:
        pytest.skip("Docker CLI is required for ephemeral PostgreSQL 16 backup tests.")

    container_name = f"adx_os_p83_bkp_test_{uuid.uuid4().hex[:10]}"
    db_name = "adx_os_bkp_disposable_test"
    owner_user = "adx_os_user"
    owner_pw = f"OwnerTest_{secrets.token_hex(12)}"
    backup_pw = f"BackupTest_{secrets.token_hex(12)}"
    api_root = str(_REPO_ROOT / "services" / "api")

    run_proc = subprocess.run(
        [
            docker_bin,
            "run",
            "--rm",
            "-d",
            "--name",
            container_name,
            "-e",
            f"POSTGRES_DB={db_name}",
            "-e",
            f"POSTGRES_USER={owner_user}",
            "-e",
            f"POSTGRES_PASSWORD={owner_pw}",
            "postgres:16-alpine",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if run_proc.returncode != 0:
        raise RuntimeError(f"Failed to start ephemeral Postgres container: {run_proc.stderr}")

    try:
        # Wait for Postgres readiness inside isolated container
        ready = False
        for _ in range(40):
            probe = _docker_exec(
                container_name,
                ["pg_isready", "-U", owner_user, "-d", db_name],
            )
            if probe.returncode == 0:
                ready = True
                break
            time.sleep(0.5)
        if not ready:
            raise RuntimeError("Ephemeral PostgreSQL container did not become ready in time.")

        # Render offline Alembic SQL for 001..004 and apply cleanly inside the disposable container
        alembic_env = os.environ.copy()
        alembic_env["DATABASE_URL"] = (
            f"postgresql+asyncpg://{owner_user}:offline@127.0.0.1:5432/{db_name}"
        )
        alembic_sql_proc = subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head", "--sql"],
            cwd=api_root,
            env=alembic_env,
            capture_output=True,
            text=True,
            check=False,
        )
        if alembic_sql_proc.returncode != 0:
            raise RuntimeError(
                f"Offline Alembic SQL generation failed: {alembic_sql_proc.stderr}"
            )

        schema_apply = _docker_exec(
            container_name,
            [
                "psql",
                "-v",
                "ON_ERROR_STOP=1",
                "-U",
                owner_user,
                "-d",
                db_name,
            ],
            stdin_text=alembic_sql_proc.stdout,
        )
        if schema_apply.returncode != 0:
            raise RuntimeError(
                f"Failed to apply Alembic schema in ephemeral container: {schema_apply.stderr}"
            )

        # Insert representative sample ADX data (organisation, permission, role, audit_logs)
        sample_sql = """
        INSERT INTO public.organisations (code, name, slug, is_active, settings)
        VALUES ('ADG', 'AD Graphics & Company', 'ad-graphics', true, '{}'::jsonb);

        INSERT INTO public.permissions (code, module, resource, action, description)
        VALUES ('administration.audit_log.read', 'administration', 'audit_log', 'read', 'Read audit logs');

        INSERT INTO public.audit_logs (organisation_id, actor_type, action, entity_type, entity_id, metadata)
        SELECT id, 'system', 'seed.foundation.executed', 'organisation', id::text, '{"test": true}'::jsonb
        FROM public.organisations WHERE code = 'ADG';
        """
        seed_apply = _docker_exec(
            container_name,
            ["psql", "-v", "ON_ERROR_STOP=1", "-U", owner_user, "-d", db_name],
            stdin_text=sample_sql,
        )
        if seed_apply.returncode != 0:
            raise RuntimeError(f"Sample data setup failed: {seed_apply.stderr}")

        # Apply postgres-backup-role.sql verbatim + set out-of-band password for tests
        role_sql = _ROLE_SQL_PATH.read_text(encoding="utf-8")
        role_apply = _docker_exec(
            container_name,
            ["psql", "-v", "ON_ERROR_STOP=1", "-U", owner_user, "-d", db_name],
            stdin_text=role_sql,
        )
        if role_apply.returncode != 0:
            raise RuntimeError(
                f"postgres-backup-role.sql execution failed: {role_apply.stderr}"
            )

        pw_apply = _docker_exec(
            container_name,
            ["psql", "-v", "ON_ERROR_STOP=1", "-U", owner_user, "-d", db_name],
            stdin_text=f"ALTER ROLE adx_os_backup WITH PASSWORD '{backup_pw}';\n",
        )
        if pw_apply.returncode != 0:
            raise RuntimeError(f"Setting ephemeral test backup password failed: {pw_apply.stderr}")

        yield {
            "container": container_name,
            "database": db_name,
            "owner_user": owner_user,
            "owner_password": owner_pw,
            "backup_user": "adx_os_backup",
            "backup_password": backup_pw,
        }
    finally:
        subprocess.run(
            [docker_bin, "rm", "-f", container_name],
            capture_output=True,
            text=True,
            check=False,
        )


def test_backup_role_sql_static_and_live_least_privilege_and_future_tables(
    ephemeral_backup_pg: dict[str, str],
) -> None:
    sql_text = _ROLE_SQL_PATH.read_text(encoding="utf-8")
    non_comment_upper = _strip_sql_comments(sql_text).upper()
    assert "PASSWORD" not in non_comment_upper
    assert "REVOKE CREATE ON SCHEMA PUBLIC" not in non_comment_upper
    for attr in (
        "NOSUPERUSER",
        "NOCREATEDB",
        "NOCREATEROLE",
        "NOINHERIT",
        "NOREPLICATION",
        "NOBYPASSRLS",
    ):
        assert attr in non_comment_upper
    assert "ALTER DEFAULT PRIVILEGES IN SCHEMA PUBLIC" in non_comment_upper
    assert "GRANT SELECT ON ALL TABLES IN SCHEMA PUBLIC TO ADX_OS_BACKUP" in non_comment_upper
    assert "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA PUBLIC TO ADX_OS_BACKUP" in non_comment_upper
    for forbidden in ("GRANT INSERT", "GRANT UPDATE", "GRANT DELETE", "GRANT TRUNCATE"):
        assert forbidden not in non_comment_upper

    c = ephemeral_backup_pg["container"]
    db = ephemeral_backup_pg["database"]
    bkp_user = ephemeral_backup_pg["backup_user"]
    bkp_pw = ephemeral_backup_pg["backup_password"]
    own_user = ephemeral_backup_pg["owner_user"]
    own_pw = ephemeral_backup_pg["owner_password"]

    # 1. Verify exact pg_roles flags for adx_os_backup
    role_flags = _psql_in_container(
        c,
        user=own_user,
        password=own_pw,
        database=db,
        sql=(
            "SELECT rolcanlogin::text || ',' || rolsuper::text || ',' || rolcreatedb::text || ',' "
            "|| rolcreaterole::text || ',' || rolinherit::text || ',' || rolreplication::text || ',' "
            "|| rolbypassrls::text FROM pg_roles WHERE rolname = 'adx_os_backup';"
        ),
    )
    assert role_flags.returncode == 0
    assert role_flags.stdout.strip() == "true,false,false,false,false,false,false"

    # 2. Backup role can read alembic_version and application tables
    rev_check = _psql_in_container(
        c,
        user=bkp_user,
        password=bkp_pw,
        database=db,
        sql="SELECT version_num FROM public.alembic_version;",
    )
    assert rev_check.returncode == 0
    assert rev_check.stdout.strip() == _expected_alembic_head()

    # 3. Backup role cannot INSERT, UPDATE, DELETE, TRUNCATE, or CREATE TABLE
    for denied_sql in (
        "INSERT INTO public.permissions (code, module, resource, action) VALUES ('x.y.z', 'x', 'y', 'z');",
        "UPDATE public.organisations SET name = 'Tampered';",
        "DELETE FROM public.organisations;",
        "TRUNCATE public.organisations;",
        "CREATE TABLE public.backup_should_fail (id int);",
    ):
        denied_proc = _psql_in_container(
            c,
            user=bkp_user,
            password=bkp_pw,
            database=db,
            sql=denied_sql,
        )
        assert denied_proc.returncode != 0
        assert "permission denied" in denied_proc.stderr.lower()

    # 4. Future tables and sequences automatically grant SELECT / USAGE, SELECT via default privileges
    future_ddl = _psql_in_container(
        c,
        user=own_user,
        password=own_pw,
        database=db,
        sql=(
            "CREATE TABLE public.future_ledger_test (id SERIAL PRIMARY KEY, ref TEXT NOT NULL);"
            "INSERT INTO public.future_ledger_test (ref) VALUES ('LEDGER-001');"
        ),
    )
    assert future_ddl.returncode == 0

    future_select = _psql_in_container(
        c,
        user=bkp_user,
        password=bkp_pw,
        database=db,
        sql=(
            "SELECT ref FROM public.future_ledger_test;"
            "SELECT last_value FROM public.future_ledger_test_id_seq;"
        ),
    )
    assert future_select.returncode == 0
    assert "LEDGER-001" in future_select.stdout


def test_backup_config_rejects_forbidden_roles_private_keys_and_primary_db(
    tmp_path: Path,
) -> None:
    ident = pyrage.x25519.Identity.generate()
    pub = str(ident.to_public())
    priv = str(ident)

    # Disallowed roles (including adx_os_user and adx_os_app) must be rejected
    for forbidden_user in ("adx_os_user", "adx_os_app", "postgres", "custom_user"):
        with pytest.raises(BackupConfigError):
            create_encrypted_backup(
                BackupConfig(
                    environment="test",
                    tier="daily",
                    host="127.0.0.1",
                    port=5432,
                    database="adx_os_bkp_test",
                    user=forbidden_user,
                    password="dummy-test-password",
                    age_recipient=pub,
                    output_dir=tmp_path,
                )
            )

    # Private age secret key supplied instead of public key -> fail closed
    with pytest.raises(BackupEncryptionError):
        create_encrypted_backup(
            BackupConfig(
                environment="test",
                tier="daily",
                host="127.0.0.1",
                port=5432,
                database="adx_os_bkp_test",
                user="adx_os_backup",
                password="dummy-test-password",
                age_recipient=priv,
                output_dir=tmp_path,
            )
        )

    # Missing credentials -> fail closed
    with pytest.raises(BackupConfigError):
        create_encrypted_backup(
            BackupConfig(
                environment="test",
                tier="daily",
                host="127.0.0.1",
                port=5432,
                database="adx_os_bkp_test",
                user="adx_os_backup",
                age_recipient=pub,
                output_dir=tmp_path,
            )
        )

    # Primary adx_os protected in development, test, and unconfirmed production
    for env_name, allow_flag in (
        ("development", False),
        ("development", True),
        ("test", False),
        ("test", True),
        ("production", False),
    ):
        with pytest.raises(BackupConfigError):
            create_encrypted_backup(
                BackupConfig(
                    environment=env_name,  # type: ignore[arg-type]
                    tier="daily",
                    host="127.0.0.1",
                    port=5432,
                    database="adx_os",
                    user="adx_os_backup",
                    password="dummy-test-password",
                    age_recipient=pub,
                    output_dir=tmp_path,
                    allow_primary_db=allow_flag,
                )
            )

    # System databases rejected across environments
    for env_name in ("development", "production"):
        for sys_db in ("postgres", "template0", "template1"):
            with pytest.raises(BackupConfigError):
                create_encrypted_backup(
                    BackupConfig(
                        environment=env_name,  # type: ignore[arg-type]
                        tier="daily",
                        host="127.0.0.1",
                        port=5432,
                        database=sys_db,
                        user="adx_os_backup",
                        password="dummy-test-password",
                        age_recipient=pub,
                        output_dir=tmp_path,
                        allow_primary_db=True,
                    )
                )

    # Test environment rejects non-*_test database name
    with pytest.raises(BackupConfigError):
        create_encrypted_backup(
            BackupConfig(
                environment="test",
                tier="daily",
                host="127.0.0.1",
                port=5432,
                database="staging_live",
                user="adx_os_backup",
                password="dummy-test-password",
                age_recipient=pub,
                output_dir=tmp_path,
            )
        )

    # CLI must refuse --password argument cleanly
    with pytest.raises(SystemExit) as exit_info:
        backup_cli_main(
            [
                "--environment",
                "test",
                "--database",
                "adx_os_bkp_test",
                "--age-recipient",
                pub,
                "--password",
                "never-allowed",
            ]
        )
    assert exit_info.value.code == 2


def test_encrypted_backup_end_to_end_checksum_manifest_and_env_isolation(
    ephemeral_backup_pg: dict[str, str],
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    ident = pyrage.x25519.Identity.generate()
    pub = str(ident.to_public())
    priv = str(ident)

    # 1. End-to-end weekly backup using adx_os_backup against disposable container DB
    with caplog.at_level(logging.INFO, logger="adx_backup"):
        result = create_encrypted_backup(
            BackupConfig(
                environment="test",
                tier="weekly",
                host="127.0.0.1",
                port=5432,
                database=ephemeral_backup_pg["database"],
                user=ephemeral_backup_pg["backup_user"],
                password=ephemeral_backup_pg["backup_password"],
                docker_container=ephemeral_backup_pg["container"],
                age_recipient=pub,
                output_dir=tmp_path,
                encrypt_backend="pyrage",
            )
        )

    assert result.encrypted_path.parent == tmp_path / "test" / "weekly"
    assert result.encrypted_path.is_file()
    assert result.checksum_path.is_file()
    assert result.manifest_path.is_file()
    assert result.alembic_revision == _expected_alembic_head()
    assert result.plaintext_bytes > 0
    assert result.encrypted_bytes > 0

    # Plaintext PGDMP bytes must NEVER be present in the encrypted artifact
    raw_encrypted_head = result.encrypted_path.read_bytes()[:32]
    assert not raw_encrypted_head.startswith(b"PGDMP")
    assert raw_encrypted_head.startswith(b"age-encryption.org/")

    # Checksum file matches on-disk encrypted artifact
    sha_line = result.checksum_path.read_text(encoding="utf-8").strip()
    assert sha_line == f"{result.encrypted_sha256}  {result.encrypted_path.name}"

    # Decrypt in isolated test temp dir with private key and confirm plaintext PGDMP & sha256 match
    decrypted_dump = tmp_path / "decrypted_verify.dump"
    pyrage.decrypt_file(str(result.encrypted_path), str(decrypted_dump), [ident])
    decrypted_bytes = decrypted_dump.read_bytes()
    assert decrypted_bytes.startswith(b"PGDMP")
    assert len(decrypted_bytes) == result.plaintext_bytes
    assert backup_postgres._sha256_file(decrypted_dump) == result.plaintext_sha256

    # Verify pg_dump -Fc TOC as adx_os_backup includes all core tables, triggers, constraints, indexes, and alembic_version
    toc_proc = subprocess.run(
        ["docker", "exec", "-i", ephemeral_backup_pg["container"], "pg_restore", "--list"],
        input=decrypted_bytes,
        capture_output=True,
        check=False,
    )
    assert toc_proc.returncode == 0
    toc_text = toc_proc.stdout.decode("utf-8", errors="replace")
    for expected_obj in (
        "organisations",
        "departments",
        "roles",
        "permissions",
        "role_permissions",
        "users",
        "organisation_memberships",
        "user_roles",
        "user_sessions",
        "audit_logs",
        "alembic_version",
        "prevent_audit_log_mutation",
        "trg_audit_logs_prevent_mutation",
        "FK CONSTRAINT",
        "INDEX",
    ):
        assert expected_obj in toc_text

    # Verify container /tmp contains zero leftover .pgpass files after Docker runs
    leftover_pgpass = _docker_exec(
        ephemeral_backup_pg["container"],
        ["sh", "-c", "ls -A /tmp | grep adx_pgpass || true"],
    )
    assert leftover_pgpass.returncode == 0
    assert leftover_pgpass.stdout.strip() == ""

    # Manifest & telemetry logs must contain retention metadata and ZERO secrets
    manifest_text = result.manifest_path.read_text(encoding="utf-8")
    manifest = json.loads(manifest_text)
    assert manifest["retention_policy"] == {
        "tier": "weekly",
        "retention_count": 12,
        "retention_unit": "weeks",
        "retention_days_approx": 84,
    }
    assert manifest["alembic_revision"] == _expected_alembic_head()
    assert manifest["backup_role"] == "adx_os_backup"

    all_logs = "\n".join(rec.message for rec in caplog.records)
    for sensitive in (
        ephemeral_backup_pg["backup_password"],
        ephemeral_backup_pg["owner_password"],
        priv,
    ):
        assert sensitive not in manifest_text
        assert sensitive not in sha_line
        assert sensitive not in all_logs

    # 2. Verify PGPASSFILE input + pre_migration tier (in separate development directory)
    pgpass_file = tmp_path / "test_backup.pgpass"
    escaped_pw = (
        ephemeral_backup_pg["backup_password"]
        .replace("\\", "\\\\")
        .replace(":", "\\:")
    )
    pgpass_file.write_text(
        f"127.0.0.1:5432:{ephemeral_backup_pg['database']}:adx_os_backup:{escaped_pw}\n",
        encoding="utf-8",
    )
    pre_mig = create_encrypted_backup(
        BackupConfig(
            environment="development",
            tier="pre_migration",
            host="127.0.0.1",
            port=5432,
            database=ephemeral_backup_pg["database"],
            user="adx_os_backup",
            pgpass_file=pgpass_file,
            docker_container=ephemeral_backup_pg["container"],
            age_recipient=pub,
            output_dir=tmp_path,
            encrypt_backend="pyrage",
        )
    )
    assert pre_mig.encrypted_path.parent == tmp_path / "development" / "pre_migration"
    assert pre_mig.manifest["retention_policy"]["retention_count"] == 30
    assert pre_mig.manifest["retention_policy"]["tier"] == "pre_migration"


def test_backup_no_overwrite_and_fail_closed_guarantees(
    ephemeral_backup_pg: dict[str, str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ident = pyrage.x25519.Identity.generate()
    pub = str(ident.to_public())
    fixed_name = "fixed_collision_check"

    base_cfg = BackupConfig(
        environment="test",
        tier="daily",
        host="127.0.0.1",
        port=5432,
        database=ephemeral_backup_pg["database"],
        user=ephemeral_backup_pg["backup_user"],
        password=ephemeral_backup_pg["backup_password"],
        docker_container=ephemeral_backup_pg["container"],
        age_recipient=pub,
        output_dir=tmp_path,
        encrypt_backend="pyrage",
        artifact_name=fixed_name,
    )

    first = create_encrypted_backup(base_cfg)
    original_bytes = first.encrypted_path.read_bytes()

    # 1. Attempting to reuse the same artifact name fails closed without overwriting
    with pytest.raises(BackupArtifactExistsError):
        create_encrypted_backup(base_cfg)
    assert first.encrypted_path.read_bytes() == original_bytes

    # 2. Failed dump, empty dump, invalid header, encryption failure, checksum mismatch leave zero partial files
    fail_out_root = tmp_path / "fail_closed_checks"

    def _cfg(name: str) -> BackupConfig:
        return BackupConfig(
            environment="test",
            tier="monthly",
            host="127.0.0.1",
            port=5432,
            database=ephemeral_backup_pg["database"],
            user=ephemeral_backup_pg["backup_user"],
            password=ephemeral_backup_pg["backup_password"],
            docker_container=ephemeral_backup_pg["container"],
            age_recipient=pub,
            output_dir=fail_out_root,
            encrypt_backend="pyrage",
            artifact_name=name,
        )

    # 2a. Empty dump -> BackupVerificationError
    with monkeypatch.context() as m:
        m.setattr(
            backup_postgres,
            "_run_pg_command_docker",
            lambda args, *, config, stdout_path=None: (
                stdout_path.write_bytes(b"") if stdout_path is not None else None,
                subprocess.CompletedProcess(args, 0, b"004\n", b""),
            )[-1],
        )
        with pytest.raises(BackupVerificationError):
            create_encrypted_backup(_cfg("empty_dump"))

    # 2b. Invalid PGDMP header -> BackupVerificationError
    with monkeypatch.context() as m:
        m.setattr(
            backup_postgres,
            "_run_pg_command_docker",
            lambda args, *, config, stdout_path=None: (
                stdout_path.write_bytes(b"NOT_A_PG_DUMP_PAYLOAD")
                if stdout_path is not None
                else None,
                subprocess.CompletedProcess(args, 0, b"004\n", b""),
            )[-1],
        )
        with pytest.raises(BackupVerificationError):
            create_encrypted_backup(_cfg("bad_header"))

    # 2c. Non-zero pg_dump returncode -> BackupDumpError
    with monkeypatch.context() as m:
        def _fail_dump(args, *, config, stdout_path=None):
            if args and args[0] == "psql":
                return subprocess.CompletedProcess(args, 0, b"004\n", b"")
            if stdout_path is not None:
                stdout_path.write_bytes(b"PGDMP_truncated")
            return subprocess.CompletedProcess(args, 2, b"", b"simulated dump error")

        m.setattr(backup_postgres, "_run_pg_command_docker", _fail_dump)
        with pytest.raises(BackupDumpError):
            create_encrypted_backup(_cfg("failed_dump"))

    # 2d. Encryption error -> BackupEncryptionError
    with monkeypatch.context() as m:
        def _boom_encrypt(**kwargs):
            raise BackupEncryptionError("simulated encryption failure")

        m.setattr(backup_postgres, "_encrypt_with_age", _boom_encrypt)
        with pytest.raises(BackupEncryptionError):
            create_encrypted_backup(_cfg("encrypt_fail"))

    # 2e. Post-write SHA-256 verification mismatch -> BackupVerificationError + partial artifact deleted!
    with monkeypatch.context() as m:
        real_sha = backup_postgres._sha256_file
        calls = 0

        def _tampered_sha(path: Path) -> str:
            nonlocal calls
            calls += 1
            digest = real_sha(path)
            if path.name.startswith("mismatch_check"):
                return "0" * 64
            return digest

        m.setattr(backup_postgres, "_sha256_file", _tampered_sha)
        with pytest.raises(BackupVerificationError):
            create_encrypted_backup(_cfg("mismatch_check"))

    # 2f. KeyboardInterrupt during final write cleans up already-written encrypted artifact
    with monkeypatch.context() as m:
        def _interrupt_after_enc(target_path: Path, payload: bytes) -> None:
            raise KeyboardInterrupt()

        m.setattr(backup_postgres, "_write_exclusive_bytes", _interrupt_after_enc)
        with pytest.raises(KeyboardInterrupt):
            create_encrypted_backup(_cfg("interrupt_cleanup"))

    # 3. Alternate host/port are propagated accurately to Docker psql/pg_dump (never hardcoded 127.0.0.1:5432)
    observed_docker_cmds: list[list[str]] = []
    orig_docker_cmd = backup_postgres._run_pg_command_docker

    def _spy_docker(args, *, config, stdout_path=None):
        observed_docker_cmds.append(list(args))
        return orig_docker_cmd(args, config=config, stdout_path=stdout_path)

    alt_cfg = BackupConfig(
        environment="test",
        tier="daily",
        host="db-alt.internal",
        port=5433,
        database=ephemeral_backup_pg["database"],
        user=ephemeral_backup_pg["backup_user"],
        password=ephemeral_backup_pg["backup_password"],
        docker_container=ephemeral_backup_pg["container"],
        age_recipient=pub,
        output_dir=fail_out_root,
        encrypt_backend="pyrage",
        artifact_name="alt_host_port_probe",
    )
    with monkeypatch.context() as m:
        m.setattr(backup_postgres, "_run_pg_command_docker", _spy_docker)
        with pytest.raises(BackupDumpError):
            create_encrypted_backup(alt_cfg)
    assert observed_docker_cmds
    assert "-h" in observed_docker_cmds[0] and "db-alt.internal" in observed_docker_cmds[0]
    assert "-p" in observed_docker_cmds[0] and "5433" in observed_docker_cmds[0]

    # Confirm zero partial files left behind in fail_out_root
    leftover_files = [p for p in fail_out_root.rglob("*") if p.is_file()]
    assert leftover_files == []
