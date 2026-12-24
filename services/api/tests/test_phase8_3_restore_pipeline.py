"""Phase 8.3.3.2 tests: isolated encrypted backup verification, decryption,
atomic PostgreSQL 16 restoration, post-restore verification gate, and security guardrails.

Runs exclusively against disposable ephemeral `postgres:16-alpine` containers with no
published host ports, leaving primary `adx_os` and `adx_os_postgres` untouched.
"""

from __future__ import annotations

import dataclasses
import getpass
import json
import logging
import os
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
import uuid
from collections.abc import Iterator
from pathlib import Path

import pyrage
import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]
_BACKUP_DIR = _REPO_ROOT / "infrastructure" / "backup"
_INIT_ROLES_SQL_PATH = _REPO_ROOT / "infrastructure" / "docker" / "postgres-init-roles.sql"
_BACKUP_ROLE_SQL_PATH = _BACKUP_DIR / "postgres-backup-role.sql"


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
import restore_postgres  # noqa: E402
from backup_postgres import BackupConfig, create_encrypted_backup  # noqa: E402
from restore_postgres import (  # noqa: E402
    RestoreConfig,
    RestoreConfigError,
    RestoreDecryptionError,
    RestoreExecutionError,
    RestoreManifestError,
    RestoreTargetError,
    RestoreVerificationError,
    main as restore_cli_main,
    restore_and_verify,
    verify_restored_database,
)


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


def _start_ephemeral_pg(*, container_name: str, db_name: str, owner_user: str, owner_pw: str) -> None:
    docker_bin = shutil.which("docker")
    if not docker_bin:
        pytest.skip("Docker CLI is required for ephemeral PostgreSQL 16 restore tests.")

    proc = subprocess.run(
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
    if proc.returncode != 0:
        raise RuntimeError(f"Failed to start ephemeral Postgres container: {proc.stderr}")

    for _ in range(40):
        probe = _docker_exec(container_name, ["pg_isready", "-U", owner_user, "-d", db_name])
        if probe.returncode == 0:
            return
        time.sleep(0.5)
    raise RuntimeError(f"Container {container_name} did not become ready in time.")


@pytest.fixture(scope="module")
def restore_test_env() -> Iterator[dict[str, str]]:
    """Provision two isolated Postgres 16 containers: a seeded source and a clean restore target."""
    docker_bin = shutil.which("docker")
    if not docker_bin:
        pytest.skip("Docker CLI is required for Phase 8.3.3 restore tests.")

    src_container = f"adx_os_p83_rsrc_test_{uuid.uuid4().hex[:8]}"
    tgt_container = f"adx_os_p83_rtgt_test_{uuid.uuid4().hex[:8]}"
    src_db = "adx_os_restore_source_test"
    owner_user = "adx_os_user"
    owner_pw = f"RestoreOwner_{secrets.token_hex(12)}"
    backup_pw = f"RestoreBkp_{secrets.token_hex(12)}"
    app_pw = f"RestoreApp_{secrets.token_hex(12)}"

    _start_ephemeral_pg(
        container_name=src_container,
        db_name=src_db,
        owner_user=owner_user,
        owner_pw=owner_pw,
    )
    _start_ephemeral_pg(
        container_name=tgt_container,
        db_name="postgres",
        owner_user=owner_user,
        owner_pw=owner_pw,
    )

    artifact_tmp_dir = Path(tempfile.mkdtemp(prefix="adx_os_p83_rtest_"))
    try:
        # 1. Generate offline Alembic 001..004 DDL and apply to source container
        api_root = str(_REPO_ROOT / "services" / "api")
        alembic_env = os.environ.copy()
        alembic_env["DATABASE_URL"] = (
            f"postgresql+asyncpg://{owner_user}:offline@127.0.0.1:5432/{src_db}"
        )
        alembic_sql_proc = subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head", "--sql"],
            cwd=api_root,
            env=alembic_env,
            capture_output=True,
            text=True,
            check=False,
        )
        assert alembic_sql_proc.returncode == 0, alembic_sql_proc.stderr
        assert (
            _docker_exec(
                src_container,
                ["psql", "-v", "ON_ERROR_STOP=1", "-U", owner_user, "-d", src_db],
                stdin_text=alembic_sql_proc.stdout,
            ).returncode
            == 0
        )

        # 2. Seed ADG, 8 departments, 7 roles, 46 permissions, OWNER_DIRECTOR 46 grants,
        #    foundation seed audit log, synthetic bootstrapped Owner + user_session + PII markers
        from app.db.seed.catalog import (
            BASELINE_DEPARTMENTS,
            BASELINE_ROLES,
            GLOBAL_PERMISSIONS,
            INITIAL_ORGANISATION,
        )

        sql_lines: list[str] = [
            f"INSERT INTO public.organisations (code, name, slug, is_active, settings) "
            f"VALUES ('{INITIAL_ORGANISATION.code}', 'AD Graphics & Company', '{INITIAL_ORGANISATION.slug}', true, '{{}}'::jsonb);"
        ]
        for dept in BASELINE_DEPARTMENTS:
            d_name = dept.name.replace("'", "''")
            sql_lines.append(
                f"INSERT INTO public.departments (organisation_id, code, name, is_active) "
                f"SELECT id, '{dept.code}', '{d_name}', true FROM public.organisations WHERE code = 'ADG';"
            )
        for perm in GLOBAL_PERMISSIONS:
            p_desc = (perm.description or "").replace("'", "''")
            sql_lines.append(
                f"INSERT INTO public.permissions (code, module, resource, action, description) "
                f"VALUES ('{perm.code}', '{perm.module}', '{perm.resource}', '{perm.action}', '{p_desc}');"
            )
        for role in BASELINE_ROLES:
            r_name = role.name.replace("'", "''")
            r_desc = role.description.replace("'", "''")
            sql_lines.append(
                f"INSERT INTO public.roles (organisation_id, code, name, description, is_system, is_active) "
                f"SELECT id, '{role.code}', '{r_name}', '{r_desc}', {str(role.is_system).lower()}, true "
                f"FROM public.organisations WHERE code = 'ADG';"
            )
        sql_lines.append(
            """
            INSERT INTO public.role_permissions (organisation_id, role_id, permission_id)
            SELECT o.id, r.id, p.id
            FROM public.organisations o
            JOIN public.roles r ON r.organisation_id = o.id AND r.code = 'OWNER_DIRECTOR'
            CROSS JOIN public.permissions p
            WHERE o.code = 'ADG';

            INSERT INTO public.audit_logs (organisation_id, actor_type, action, entity_type, entity_id, metadata)
            SELECT id, 'system', 'seed.foundation.executed', 'organisation', id::text, '{"seeded": true}'::jsonb
            FROM public.organisations WHERE code = 'ADG';

            INSERT INTO public.users (email, full_name, password_hash, auth_provider, is_verified, is_active)
            VALUES (
                'synthetic.owner@example.invalid',
                'Synthetic Test Owner',
                '$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHQ$SyntheticHashValueNotReal99',
                'local',
                true,
                true
            );

            INSERT INTO public.organisation_memberships (organisation_id, user_id, status, joined_at)
            SELECT o.id, u.id, 'active', now()
            FROM public.organisations o
            JOIN public.users u ON u.email = 'synthetic.owner@example.invalid'
            WHERE o.code = 'ADG';

            INSERT INTO public.user_roles (organisation_id, membership_id, role_id, assigned_by_membership_id)
            SELECT o.id, m.id, r.id, m.id
            FROM public.organisations o
            JOIN public.organisation_memberships m ON m.organisation_id = o.id
            JOIN public.roles r ON r.organisation_id = o.id AND r.code = 'OWNER_DIRECTOR'
            WHERE o.code = 'ADG';

            INSERT INTO public.user_sessions (user_id, token_family_id, refresh_token_hash, token_version_snapshot, expires_at, active_organisation_id)
            SELECT u.id, gen_random_uuid(), 'synthetic_hmac_hash_64_chars_placeholder_00000000000000000000000', 1, now() + interval '7 days', o.id
            FROM public.users u
            JOIN public.organisations o ON o.code = 'ADG'
            WHERE u.email = 'synthetic.owner@example.invalid';

            INSERT INTO public.audit_logs (organisation_id, actor_membership_id, actor_type, action, entity_type, entity_id, metadata)
            SELECT o.id, m.id, 'user', 'bootstrap.owner.provisioned', 'organisation_membership', m.id::text,
                   '{"secret_note": "do-not-leak-in-restore-report"}'::jsonb
            FROM public.organisations o
            JOIN public.organisation_memberships m ON m.organisation_id = o.id
            WHERE o.code = 'ADG';
            """
        )
        seed_proc = _docker_exec(
            src_container,
            ["psql", "-v", "ON_ERROR_STOP=1", "-U", owner_user, "-d", src_db],
            stdin_text="\n".join(sql_lines),
        )
        assert seed_proc.returncode == 0, seed_proc.stderr

        # 3. Provision backup role on source container & create a genuine encrypted backup artifact
        assert (
            _docker_exec(
                src_container,
                ["psql", "-v", "ON_ERROR_STOP=1", "-U", owner_user, "-d", src_db],
                stdin_text=_BACKUP_ROLE_SQL_PATH.read_text(encoding="utf-8"),
            ).returncode
            == 0
        )
        assert (
            _docker_exec(
                src_container,
                ["psql", "-v", "ON_ERROR_STOP=1", "-U", owner_user, "-d", src_db],
                stdin_text=f"ALTER ROLE adx_os_backup WITH PASSWORD '{backup_pw}';\n",
            ).returncode
            == 0
        )

        # Pre-create least-privilege cluster roles on target container (simulating pre-provisioned DR host,
        # without DB grants yet; restore_postgres.py --apply-db-grants will apply DB-local grants only)
        target_role_sql = f"""
        CREATE ROLE adx_os_app WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD '{app_pw}';
        CREATE ROLE adx_os_backup WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD '{backup_pw}';
        """
        assert (
            _docker_exec(
                tgt_container,
                ["psql", "-v", "ON_ERROR_STOP=1", "-U", owner_user, "-d", "postgres"],
                stdin_text=target_role_sql,
            ).returncode
            == 0
        )

        # Create age keypair & identity file (0600) inside temp dir
        ident = pyrage.x25519.Identity.generate()
        pub_recipient = str(ident.to_public())
        identity_file = artifact_tmp_dir / "restore_identity.key"
        identity_file.write_text(str(ident) + "\n", encoding="utf-8")
        try:
            os.chmod(identity_file, 0o600)
        except OSError:
            pass

        backup_out = artifact_tmp_dir / "backups"
        backup_res = create_encrypted_backup(
            BackupConfig(
                environment="test",
                tier="daily",
                host="127.0.0.1",
                port=5432,
                database=src_db,
                user="adx_os_backup",
                password=backup_pw,
                docker_container=src_container,
                age_recipient=pub_recipient,
                output_dir=backup_out,
                encrypt_backend="pyrage",
            )
        )

        yield {
            "src_container": src_container,
            "tgt_container": tgt_container,
            "src_database": src_db,
            "owner_user": owner_user,
            "owner_password": owner_pw,
            "identity_file": str(identity_file),
            "pub_recipient": pub_recipient,
            "manifest_path": str(backup_res.manifest_path),
            "encrypted_path": str(backup_res.encrypted_path),
            "checksum_path": str(backup_res.checksum_path),
            "artifact_tmp_dir": str(artifact_tmp_dir),
        }
    finally:
        shutil.rmtree(artifact_tmp_dir, ignore_errors=True)
        for cname in (src_container, tgt_container):
            subprocess.run(
                [docker_bin, "rm", "-f", cname],
                capture_output=True,
                text=True,
                check=False,
            )


def _copy_artifact_bundle(env: dict[str, str], dest_dir: Path) -> Path:
    dest_dir.mkdir(parents=True, exist_ok=True)
    m_src = Path(env["manifest_path"])
    e_src = Path(env["encrypted_path"])
    s_src = Path(env["checksum_path"])
    shutil.copy2(m_src, dest_dir / m_src.name)
    shutil.copy2(e_src, dest_dir / e_src.name)
    shutil.copy2(s_src, dest_dir / s_src.name)
    return dest_dir / m_src.name


def test_scenario_1_end_to_end_restore_and_full_verification_no_pii(
    restore_test_env: dict[str, str],
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Scenario 1: Backup -> verify -> decrypt -> isolated restore -> full integrity + zero PII."""
    target_db = f"adx_os_restored_s1_test_{uuid.uuid4().hex[:6]}"
    with caplog.at_level(logging.INFO, logger="adx_restore"):
        report = restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=5432,
                target_database=target_db,
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=restore_test_env["tgt_container"],
                create_target_db=True,
                decrypt_backend="pyrage",
                apply_db_grants=True,
                verify_roles="required",
                expect_bootstrapped=True,
            )
        )

    exp = restore_postgres._resolve_schema_expectation(_expected_alembic_head())
    assert report.alembic_revision == _expected_alembic_head()
    assert report.tables_verified == len(exp.tables)
    assert report.sequences_verified == 0
    assert report.triggers_verified == len(exp.triggers)
    assert report.updated_at_probe_verified is True
    assert report.indexes_verified == len(exp.indexes)
    assert report.foreign_keys_verified == len(exp.foreign_keys)
    assert report.check_constraints_verified == len(exp.check_constraints)
    assert report.audit_immutability_verified is True
    assert report.adg_active is True
    assert report.owner_director_permission_count == 46
    assert report.foundation_seed_present is True
    assert report.bootstrap_seal_present is True
    assert report.bootstrap_owner_active is True
    assert report.counts["organisations"] == 1
    assert report.counts["departments"] == 8
    assert report.counts["roles"] == 7
    assert report.counts["permissions"] == 46
    assert report.counts["role_permissions"] == 46
    assert report.counts["users"] == 1
    assert report.counts["organisation_memberships"] == 1
    assert report.counts["user_roles"] == 1
    assert report.counts["user_sessions"] == 1
    assert report.counts["audit_logs"] == 2
    assert report.counts["enquiries"] == 0
    assert report.counts["projects"] == 0
    assert report.role_checks == {"adx_os_app": "verified", "adx_os_backup": "verified"}

    # Report & telemetry must NEVER expose PII, hashes, secrets, or audit metadata text
    serialized_report = json.dumps(dataclasses.asdict(report))
    all_logs = "\n".join(rec.message for rec in caplog.records)
    for sensitive in (
        "synthetic.owner@example.invalid",
        "Synthetic Test Owner",
        "SyntheticHashValueNotReal99",
        "do-not-leak-in-restore-report",
        restore_test_env["owner_password"],
        "AGE-SECRET-KEY-",
    ):
        assert sensitive not in serialized_report
        assert sensitive not in all_logs

    # Confirm container /tmp is clean (no leftover pgpass or restore dump files)
    leftover = _docker_exec(
        restore_test_env["tgt_container"],
        ["sh", "-c", "ls -A /tmp | grep -E 'adx_pgpass|adx_restore_in' || true"],
    )
    assert leftover.returncode == 0
    assert leftover.stdout.strip() == ""


def test_scenario_2_tampered_encrypted_artifact_and_sidecar_rejected_before_decrypt(
    restore_test_env: dict[str, str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Scenario 2: Encrypted SHA-256 mismatch or sidecar mismatch fails BEFORE decryption runs."""
    decrypt_called = False

    def _fail_if_decrypted(**kwargs):
        nonlocal decrypt_called
        decrypt_called = True
        raise AssertionError("Decryption must not execute when pre-decryption checksum fails.")

    monkeypatch.setattr(restore_postgres, "_decrypt_and_verify_dump", _fail_if_decrypted)

    # 2a. Flip 1 byte in .dump.age
    bundle_a = _copy_artifact_bundle(restore_test_env, tmp_path / "tamper_enc")
    enc_file = bundle_a.parent / Path(restore_test_env["encrypted_path"]).name
    raw = bytearray(enc_file.read_bytes())
    raw[-1] ^= 0xFF
    enc_file.write_bytes(bytes(raw))

    with pytest.raises(RestoreVerificationError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=bundle_a,
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_tamper_a_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=restore_test_env["tgt_container"],
                create_target_db=True,
                decrypt_backend="pyrage",
            )
        )
    assert decrypt_called is False

    # 2b. Tamper .sha256 sidecar
    bundle_b = _copy_artifact_bundle(restore_test_env, tmp_path / "tamper_sha")
    sha_file = bundle_b.parent / Path(restore_test_env["checksum_path"]).name
    sha_file.write_text(("f" * 64) + f"  {Path(restore_test_env['encrypted_path']).name}\n", encoding="utf-8")

    with pytest.raises(RestoreVerificationError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=bundle_b,
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_tamper_b_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=restore_test_env["tgt_container"],
                create_target_db=True,
                decrypt_backend="pyrage",
            )
        )
    assert decrypt_called is False


def test_scenario_3_corrupted_ciphertext_fails_decryption_cleanly(
    restore_test_env: dict[str, str],
    tmp_path: Path,
) -> None:
    """Scenario 3: Corrupted ciphertext whose manifest hash is updated still fails decryption cleanly."""
    bundle = _copy_artifact_bundle(restore_test_env, tmp_path / "corrupt_ct")
    enc_file = bundle.parent / Path(restore_test_env["encrypted_path"]).name
    sha_file = bundle.parent / Path(restore_test_env["checksum_path"]).name

    corrupted = b"age-encryption.org/v1\n-> corrupt-stanza\nAAAA"
    enc_file.write_bytes(corrupted)
    new_sha = restore_postgres._sha256_file(enc_file)
    sha_file.write_text(f"{new_sha}  {enc_file.name}\n", encoding="utf-8")

    m_data = json.loads(bundle.read_text(encoding="utf-8"))
    m_data["encrypted_bytes"] = len(corrupted)
    m_data["encrypted_sha256"] = new_sha
    bundle.write_text(json.dumps(m_data), encoding="utf-8")

    with pytest.raises(RestoreDecryptionError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=bundle,
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_corrupt_ct_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=restore_test_env["tgt_container"],
                create_target_db=True,
                decrypt_backend="pyrage",
            )
        )


def test_scenario_4_wrong_key_and_disallowed_key_input_paths(
    restore_test_env: dict[str, str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Scenario 4: Wrong secret key, public key as identity, insecure file perms, CLI flag, and echoed prompt."""
    # 4a. Wrong age private key
    wrong_id_file = tmp_path / "wrong_identity.key"
    wrong_id_file.write_text(str(pyrage.x25519.Identity.generate()) + "\n", encoding="utf-8")
    with pytest.raises(RestoreDecryptionError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_wrong_key_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=wrong_id_file,
                docker_container=restore_test_env["tgt_container"],
                create_target_db=True,
                decrypt_backend="pyrage",
            )
        )

    # 4b. Public key supplied in identity file -> RestoreConfigError
    pub_as_id = tmp_path / "public_not_secret.key"
    pub_as_id.write_text(restore_test_env["pub_recipient"] + "\n", encoding="utf-8")
    with pytest.raises(RestoreConfigError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_pub_id_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=pub_as_id,
                docker_container=restore_test_env["tgt_container"],
                create_target_db=True,
                decrypt_backend="pyrage",
            )
        )

    # 4c. CLI rejects raw --identity private key argument (and never matches --identity-file)
    with pytest.raises(SystemExit) as cli_exc:
        restore_cli_main(
            [
                "--environment",
                "test",
                "--manifest",
                restore_test_env["manifest_path"],
                "--target-host",
                "127.0.0.1",
                "--target-port",
                "5432",
                "--docker-container",
                restore_test_env["tgt_container"],
                "--target-database",
                "adx_os_cli_key_test",
                "--identity",
                "AGE-SECRET-KEY-NEVERALLOWED",
            ]
        )
    assert cli_exc.value.code == 2

    # 4c-ii. CLI requires explicit --target-host and --target-port and rejects removed --approved-isolated-host
    for bad_cli_args in (
        [
            "--environment",
            "test",
            "--manifest",
            restore_test_env["manifest_path"],
            "--target-database",
            "adx_os_cli_missing_host_test",
            "--identity-file",
            restore_test_env["identity_file"],
        ],
        [
            "--environment",
            "test",
            "--manifest",
            restore_test_env["manifest_path"],
            "--target-host",
            "127.0.0.1",
            "--target-port",
            "5432",
            "--target-database",
            "adx_os_cli_removed_flag_test",
            "--identity-file",
            restore_test_env["identity_file"],
            "--approved-isolated-host",
        ],
    ):
        with pytest.raises(SystemExit) as bad_cli_exc:
            restore_cli_main(bad_cli_args)
        assert bad_cli_exc.value.code == 2

    # 4d. Simulated POSIX world-readable identity file (0644) fails closed
    with monkeypatch.context() as m:
        m.setattr(restore_postgres.os, "name", "posix")
        m.setattr(restore_postgres.stat, "S_IMODE", lambda _mode: 0o644)
        with pytest.raises(RestoreConfigError):
            restore_postgres._read_age_identities_from_file(Path(restore_test_env["identity_file"]))

    # 4e. Hidden prompt fallback warning (GetPassWarning) aborts safely
    def _echo_getpass(_prompt: str = "") -> str:
        import warnings

        warnings.warn("Can not control echo on the terminal.", getpass.GetPassWarning)
        return "AGE-SECRET-KEY-ECHOED"

    with monkeypatch.context() as m:
        m.setattr(restore_postgres.getpass, "getpass", _echo_getpass)
        with pytest.raises(RestoreConfigError):
            restore_postgres._prompt_age_identity()


def test_scenario_5_malformed_manifest_path_traversal_and_plaintext_tamper(
    restore_test_env: dict[str, str],
    tmp_path: Path,
) -> None:
    """Scenario 5: Malformed manifest, path traversal, and plaintext checksum/magic mismatches."""
    # 5a. Path traversal in encrypted_filename
    bundle_trav = _copy_artifact_bundle(restore_test_env, tmp_path / "trav")
    m_trav = json.loads(bundle_trav.read_text(encoding="utf-8"))
    m_trav["encrypted_filename"] = "../outside.dump.age"
    bundle_trav.write_text(json.dumps(m_trav), encoding="utf-8")
    with pytest.raises(RestoreManifestError):
        restore_postgres.validate_manifest_and_artifacts(bundle_trav)

    # 5b. Unsupported schema_version
    bundle_ver = _copy_artifact_bundle(restore_test_env, tmp_path / "bad_ver")
    m_ver = json.loads(bundle_ver.read_text(encoding="utf-8"))
    m_ver["schema_version"] = 99
    bundle_ver.write_text(json.dumps(m_ver), encoding="utf-8")
    with pytest.raises(RestoreManifestError):
        restore_postgres.validate_manifest_and_artifacts(bundle_ver)

    # 5c. Encrypted file containing non-PGDMP plaintext -> RestoreDecryptionError
    ident = pyrage.x25519.Identity.from_str(
        Path(restore_test_env["identity_file"]).read_text(encoding="utf-8").strip()
    )
    bundle_non_pg = _copy_artifact_bundle(restore_test_env, tmp_path / "non_pgdmp")
    fake_pt = b"NOT_PGDMP_AT_ALL_12345"
    enc_target = bundle_non_pg.parent / Path(restore_test_env["encrypted_path"]).name
    fake_pt_file = tmp_path / "fake.bin"
    fake_pt_file.write_bytes(fake_pt)
    pyrage.encrypt_file(str(fake_pt_file), str(enc_target), [ident.to_public()])
    enc_sha = restore_postgres._sha256_file(enc_target)
    pt_sha = restore_postgres._sha256_file(fake_pt_file)
    m_np = json.loads(bundle_non_pg.read_text(encoding="utf-8"))
    m_np["encrypted_bytes"] = enc_target.stat().st_size
    m_np["encrypted_sha256"] = enc_sha
    m_np["plaintext_bytes"] = len(fake_pt)
    m_np["plaintext_sha256"] = pt_sha
    bundle_non_pg.write_text(json.dumps(m_np), encoding="utf-8")
    (bundle_non_pg.parent / Path(restore_test_env["checksum_path"]).name).write_text(
        f"{enc_sha}  {enc_target.name}\n",
        encoding="utf-8",
    )

    with pytest.raises(RestoreDecryptionError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=bundle_non_pg,
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_non_pgdmp_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=restore_test_env["tgt_container"],
                create_target_db=True,
                decrypt_backend="pyrage",
            )
        )

    # 5d. Plaintext SHA-256 mismatch
    bundle_pt_bad = _copy_artifact_bundle(restore_test_env, tmp_path / "bad_pt_sha")
    m_pt_bad = json.loads(bundle_pt_bad.read_text(encoding="utf-8"))
    m_pt_bad["plaintext_sha256"] = "0" * 64
    bundle_pt_bad.write_text(json.dumps(m_pt_bad), encoding="utf-8")
    with pytest.raises(RestoreVerificationError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=bundle_pt_bad,
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_bad_pt_sha_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=restore_test_env["tgt_container"],
                create_target_db=True,
                decrypt_backend="pyrage",
            )
        )


def test_scenario_6_target_server_identity_forbidden_names_and_non_empty_db_guards(
    restore_test_env: dict[str, str],
) -> None:
    """Scenario 6: Server identity check, forbidden endpoints/containers/DBs, and non-empty DB refusal."""
    # 6a. Refuses adx_os, postgres, template0, template1
    for forbidden_db in ("adx_os", "postgres", "template0", "template1"):
        with pytest.raises(RestoreTargetError):
            restore_and_verify(
                RestoreConfig(
                    environment="recovery",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="127.0.0.1",
                    target_port=5432,
                    target_database=forbidden_db,
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    docker_container=restore_test_env["tgt_container"],
                )
            )

    # 6b. Refuses primary container `adx_os_postgres`
    with pytest.raises(RestoreTargetError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_other_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container="adx_os_postgres",
                create_target_db=True,
            )
        )

    # 6c. Refuses configured production endpoint even if placed in allowed_targets
    with pytest.raises(RestoreTargetError):
        restore_and_verify(
            RestoreConfig(
                environment="recovery",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="prod-db.internal",
                target_port=5432,
                target_database="adx_os_recovery_verify",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                allowed_targets=("prod-db.internal:5432",),
                forbidden_hosts=("prod-db.internal",),
                create_target_db=True,
            )
        )

    # 6d. Refuses host-targeted restore without explicit trusted target allowlist
    with pytest.raises(RestoreTargetError):
        restore_and_verify(
            RestoreConfig(
                environment="recovery",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="dr-isolated.internal",
                target_port=5432,
                target_database="adx_os_host_unlisted_restore",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
            )
        )

    # 6e. Refuses any target server hosting `adx_os` even under a non-adx_os target DB name
    c_src = restore_test_env["src_container"]
    own_u = restore_test_env["owner_user"]
    assert (
        _docker_exec(
            c_src,
            ["psql", "-v", "ON_ERROR_STOP=1", "-U", own_u, "-d", "postgres", "-c", "CREATE DATABASE adx_os;"],
        ).returncode
        == 0
    )
    try:
        with pytest.raises(RestoreTargetError):
            restore_and_verify(
                RestoreConfig(
                    environment="test",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="127.0.0.1",
                    target_port=5432,
                    target_database="isolated_copy_test",
                    target_user=own_u,
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    docker_container=c_src,
                    create_target_db=True,
                    decrypt_backend="pyrage",
                )
            )
    finally:
        _docker_exec(
            c_src,
            ["psql", "-U", own_u, "-d", "postgres", "-c", "DROP DATABASE IF EXISTS adx_os WITH (FORCE);"],
        )

    # 6f. Refuses existing non-empty target DB and refuses --create-target-db collision
    non_empty_db = f"adx_os_non_empty_test_{uuid.uuid4().hex[:6]}"
    c_tgt = restore_test_env["tgt_container"]
    assert (
        _docker_exec(
            c_tgt,
            ["psql", "-v", "ON_ERROR_STOP=1", "-U", own_u, "-d", "postgres", "-c", f'CREATE DATABASE "{non_empty_db}";'],
        ).returncode
        == 0
    )
    assert (
        _docker_exec(
            c_tgt,
            ["psql", "-v", "ON_ERROR_STOP=1", "-U", own_u, "-d", non_empty_db, "-c", "CREATE TABLE public.sentinel (x int);"],
        ).returncode
        == 0
    )

    with pytest.raises(RestoreTargetError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=5432,
                target_database=non_empty_db,
                target_user=own_u,
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=c_tgt,
                create_target_db=False,
                decrypt_backend="pyrage",
            )
        )

    with pytest.raises(RestoreTargetError):
        restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=5432,
                target_database=non_empty_db,
                target_user=own_u,
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=c_tgt,
                create_target_db=True,
                decrypt_backend="pyrage",
            )
        )


def test_scenario_7_interrupted_restore_and_mid_restore_error_cleanup(
    restore_test_env: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    """Scenario 7: Interrupted restore cleans temp files; mid-restore failure triggers atomic rollback."""
    observed_temp_dirs: list[Path] = []
    orig_mkdtemp = tempfile.mkdtemp

    def _spy_mkdtemp(*args, **kwargs):
        created = Path(orig_mkdtemp(*args, **kwargs))
        observed_temp_dirs.append(created)
        return str(created)

    # 7a. KeyboardInterrupt during pg_restore cleans up host plaintext dump & temp dir
    with monkeypatch.context() as m:
        m.setattr(restore_postgres.tempfile, "mkdtemp", _spy_mkdtemp)
        m.setattr(
            restore_postgres,
            "_execute_pg_restore",
            lambda *args, **kwargs: (_ for _ in ()).throw(KeyboardInterrupt()),
        )
        with pytest.raises(KeyboardInterrupt):
            restore_and_verify(
                RestoreConfig(
                    environment="test",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="127.0.0.1",
                    target_port=5432,
                    target_database=f"adx_os_intr_test_{uuid.uuid4().hex[:6]}",
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    docker_container=restore_test_env["tgt_container"],
                    create_target_db=True,
                    decrypt_backend="pyrage",
                )
            )
    assert observed_temp_dirs
    assert all(not d.exists() for d in observed_temp_dirs)

    # 7b. Mid-restore pg_restore SQL failure leaves target database completely empty (--single-transaction)
    observed_restore_args: list[list[str]] = []
    orig_exec_docker = restore_postgres._run_pg_command_docker

    def _failing_pg_restore(
        tool_args,
        *,
        config,
        database,
        payload_path=None,
        payload_bytes=None,
        pinned=None,
    ):
        if tool_args and tool_args[0] == "pg_restore":
            observed_restore_args.append(list(tool_args))
            # Pass truncated/invalid dump bytes so pg_restore genuinely fails non-zero
            return orig_exec_docker(
                tool_args,
                config=config,
                database=database,
                payload_bytes=b"PGDMP_CORRUPTED_STREAM",
                pinned=pinned,
            )
        return orig_exec_docker(
            tool_args,
            config=config,
            database=database,
            payload_path=payload_path,
            payload_bytes=payload_bytes,
            pinned=pinned,
        )

    rollback_db = f"adx_os_rback_test_{uuid.uuid4().hex[:6]}"
    with monkeypatch.context() as m:
        m.setattr(restore_postgres, "_run_pg_command_docker", _failing_pg_restore)
        with pytest.raises(RestoreExecutionError):
            restore_and_verify(
                RestoreConfig(
                    environment="test",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="127.0.0.1",
                    target_port=5432,
                    target_database=rollback_db,
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    docker_container=restore_test_env["tgt_container"],
                    create_target_db=True,
                    decrypt_backend="pyrage",
                )
            )
    assert observed_restore_args
    assert "--single-transaction" in observed_restore_args[0]
    assert "--exit-on-error" in observed_restore_args[0]
    assert "--clean" not in observed_restore_args[0]
    assert "--if-exists" not in observed_restore_args[0]

    tbl_count = _docker_exec(
        restore_test_env["tgt_container"],
        [
            "psql",
            "-U",
            restore_test_env["owner_user"],
            "-d",
            rollback_db,
            "-tAc",
            "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';",
        ],
    )
    assert tbl_count.returncode == 0
    assert tbl_count.stdout.strip() == "0"


def test_scenario_8_missing_trigger_bad_revision_and_no_cluster_role_creation(
    restore_test_env: dict[str, str],
) -> None:
    """Scenario 8: Post-restore gate catches dropped immutability trigger/bad Alembic rev and never creates cluster roles."""
    # Confirm restore SQL constants contain zero CREATE ROLE / ALTER ROLE
    for grant_sql in (restore_postgres._APP_DB_GRANTS_SQL, restore_postgres._BACKUP_DB_GRANTS_SQL):
        upper_sql = grant_sql.upper()
        assert "CREATE ROLE" not in upper_sql
        assert "ALTER ROLE" not in upper_sql
        assert "REVOKE CREATE ON SCHEMA PUBLIC" not in upper_sql

    verify_fail_db = f"adx_os_vfail_test_{uuid.uuid4().hex[:6]}"
    cfg = RestoreConfig(
        environment="test",
        manifest_path=Path(restore_test_env["manifest_path"]),
        target_host="127.0.0.1",
        target_port=5432,
        target_database=verify_fail_db,
        target_user=restore_test_env["owner_user"],
        password=restore_test_env["owner_password"],
        identity_file=Path(restore_test_env["identity_file"]),
        docker_container=restore_test_env["tgt_container"],
        create_target_db=True,
        decrypt_backend="pyrage",
        apply_db_grants=True,
        verify_roles="required",
        expect_bootstrapped=True,
    )
    report = restore_and_verify(cfg)
    assert report.audit_immutability_verified is True

    # Drop audit immutability trigger inside this isolated disposable DB and verify gate fails closed
    assert (
        _docker_exec(
            restore_test_env["tgt_container"],
            [
                "psql",
                "-v",
                "ON_ERROR_STOP=1",
                "-U",
                restore_test_env["owner_user"],
                "-d",
                verify_fail_db,
                "-c",
                "DROP TRIGGER trg_audit_logs_prevent_mutation ON public.audit_logs;",
            ],
        ).returncode
        == 0
    )
    manifest = restore_postgres.validate_manifest_and_artifacts(Path(restore_test_env["manifest_path"]))
    with tempfile.TemporaryDirectory() as tmp_d:
        with pytest.raises(RestoreVerificationError):
            verify_restored_database(config=cfg, manifest=manifest, tmp_dir=Path(tmp_d))

        # Also test wrong expected_alembic_revision fails closed
        bad_rev_cfg = dataclasses.replace(cfg, expected_alembic_revision="999")
        with pytest.raises(RestoreVerificationError):
            verify_restored_database(config=bad_rev_cfg, manifest=manifest, tmp_dir=Path(tmp_d))

    # Restore onto an isolated container WITHOUT pre-created cluster roles fails verify_roles="required"
    # and never auto-creates adx_os_app or adx_os_backup!
    no_roles_container = f"adx_os_p83_noroles_test_{uuid.uuid4().hex[:8]}"
    docker_bin = shutil.which("docker")
    assert docker_bin is not None
    _start_ephemeral_pg(
        container_name=no_roles_container,
        db_name="postgres",
        owner_user=restore_test_env["owner_user"],
        owner_pw=restore_test_env["owner_password"],
    )
    try:
        with pytest.raises(RestoreVerificationError):
            restore_and_verify(
                RestoreConfig(
                    environment="test",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="127.0.0.1",
                    target_port=5432,
                    target_database=f"adx_os_noroles_test_{uuid.uuid4().hex[:6]}",
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    docker_container=no_roles_container,
                    create_target_db=True,
                    decrypt_backend="pyrage",
                    apply_db_grants=True,
                    verify_roles="required",
                )
            )

        roles_cnt = _docker_exec(
            no_roles_container,
            [
                "psql",
                "-U",
                restore_test_env["owner_user"],
                "-d",
                "postgres",
                "-tAc",
                "SELECT count(*) FROM pg_roles WHERE rolname IN ('adx_os_app', 'adx_os_backup');",
            ],
        )
        assert roles_cnt.returncode == 0
        assert roles_cnt.stdout.strip() == "0"
    finally:
        subprocess.run(
            [docker_bin, "rm", "-f", no_roles_container],
            capture_output=True,
            text=True,
            check=False,
        )


def test_phase8_3_3_4_destination_identity_and_allowlist_hardening(
    restore_test_env: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Phase 8.3.3.4 HIGH-1: Destination normalization, DNS IP match, loopback, URI, and system_identifier."""
    import socket

    # 1. Host normalization (trailing dot, uppercase) catches forbidden production endpoint
    with pytest.raises(RestoreTargetError, match="forbidden"):
        restore_postgres.validate_restore_config(
            RestoreConfig(
                environment="recovery",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="PROD-DB.INTERNAL.",
                target_port=5432,
                target_database="adx_os_recovery_verify",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                allowed_targets=("prod-db.internal:5432",),
                forbidden_hosts=("prod-db.internal",),
            )
        )

    # 2. DNS alias resolution sharing a forbidden IP address is blocked even when allowlisted
    def _fake_getaddrinfo(host, port, *args, **kwargs):
        if host in {"prod-db.internal", "dr-alias.internal"}:
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.99.88.77", 0))]
        raise socket.gaierror(f"unmocked host: {host}")

    with monkeypatch.context() as m:
        m.setattr(restore_postgres.socket, "getaddrinfo", _fake_getaddrinfo)
        with pytest.raises(RestoreTargetError, match="IP address"):
            restore_postgres.validate_restore_config(
                RestoreConfig(
                    environment="recovery",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="dr-alias.internal",
                    target_port=5432,
                    target_database="adx_os_recovery_verify",
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    allowed_targets=("dr-alias.internal:5432",),
                    forbidden_hosts=("prod-db.internal",),
                )
            )

    # 3. URI target host is rejected fail-closed
    with pytest.raises(RestoreTargetError):
        restore_postgres.validate_restore_config(
            RestoreConfig(
                environment="recovery",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="postgresql://adx_os_user@127.0.0.1/adx_os",
                target_port=5432,
                target_database="adx_os_recovery_verify",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
            )
        )

    # 4. Development host restore on loopback port 5432 blocked even if placed in allowlist
    with pytest.raises(RestoreTargetError, match="loopback port 5432"):
        restore_postgres.validate_restore_config(
            RestoreConfig(
                environment="development",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_dev",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                allowed_targets=("127.0.0.1:5432",),
            )
        )

    # 5. Non-loopback jump from a Docker container without allowlist is blocked
    with pytest.raises(RestoreTargetError, match="allowlist"):
        restore_postgres.validate_restore_config(
            RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="10.20.30.40",
                target_port=5432,
                target_database="adx_os_jump_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=restore_test_env["tgt_container"],
            )
        )

    # 6. PostgreSQL cluster system_identifier check blocks forbidden server identity
    sys_id_proc = _docker_exec(
        restore_test_env["tgt_container"],
        [
            "psql",
            "-U",
            restore_test_env["owner_user"],
            "-d",
            "postgres",
            "-tAc",
            "SELECT system_identifier::text FROM pg_control_system();",
        ],
    )
    assert sys_id_proc.returncode == 0
    real_sys_id = sys_id_proc.stdout.strip()
    assert real_sys_id.isdigit()

    blocked_db = f"adx_os_sysid_blocked_test_{uuid.uuid4().hex[:6]}"
    with monkeypatch.context() as m:
        m.setenv("ADX_RESTORE_FORBIDDEN_SYSTEM_IDS", real_sys_id)
        with pytest.raises(RestoreTargetError, match="system_identifier"):
            restore_and_verify(
                RestoreConfig(
                    environment="test",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="127.0.0.1",
                    target_port=5432,
                    target_database=blocked_db,
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    docker_container=restore_test_env["tgt_container"],
                    create_target_db=True,
                    decrypt_backend="pyrage",
                )
            )


def test_phase8_3_3_4_catalog_wide_target_emptiness_rejections(
    restore_test_env: dict[str, str],
) -> None:
    """Phase 8.3.3.4 HIGH-2: Non-empty DB detection across schemas, matviews, enums, sequences, functions, extensions."""
    cases = [
        ("custom_schema", "CREATE SCHEMA analytics; CREATE TABLE analytics.events (id int);"),
        ("matview", "CREATE MATERIALIZED VIEW public.mv_probe AS SELECT 1 AS x;"),
        ("enum_type", "CREATE TYPE public.probe_enum AS ENUM ('open', 'closed');"),
        ("sequence", "CREATE SEQUENCE public.probe_seq;"),
        (
            "function",
            "CREATE FUNCTION public.probe_fn() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;",
        ),
        ("extension", "CREATE EXTENSION IF NOT EXISTS pg_trgm;"),
    ]
    for label, setup_sql in cases:
        db_name = f"adx_os_nonempty_{label}_test_{uuid.uuid4().hex[:5]}"
        assert (
            _docker_exec(
                restore_test_env["tgt_container"],
                [
                    "psql",
                    "-v",
                    "ON_ERROR_STOP=1",
                    "-U",
                    restore_test_env["owner_user"],
                    "-d",
                    "postgres",
                    "-c",
                    f"CREATE DATABASE {db_name};",
                ],
            ).returncode
            == 0
        )
        assert (
            _docker_exec(
                restore_test_env["tgt_container"],
                [
                    "psql",
                    "-v",
                    "ON_ERROR_STOP=1",
                    "-U",
                    restore_test_env["owner_user"],
                    "-d",
                    db_name,
                    "-c",
                    setup_sql,
                ],
            ).returncode
            == 0
        )
        with pytest.raises(RestoreTargetError, match="not empty"):
            restore_and_verify(
                RestoreConfig(
                    environment="test",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="127.0.0.1",
                    target_port=5432,
                    target_database=db_name,
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    docker_container=restore_test_env["tgt_container"],
                    create_target_db=False,
                    decrypt_backend="pyrage",
                )
            )


def test_phase8_3_3_4_bootstrap_defaults_grants_and_probe_hardening(
    restore_test_env: dict[str, str],
) -> None:
    """Phase 8.3.3.4 MEDIUM-1/2 & audit probe hardening against real PostgreSQL."""
    # Conflicting bootstrap flags rejected during config validation
    with pytest.raises(RestoreConfigError, match="combine"):
        restore_postgres.validate_restore_config(
            RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=5432,
                target_database="adx_os_flag_conflict_test",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=Path(restore_test_env["identity_file"]),
                docker_container=restore_test_env["tgt_container"],
                expect_bootstrapped=True,
                allow_unbootstrapped=True,
            )
        )

    db_name = f"adx_os_p834_gate_test_{uuid.uuid4().hex[:6]}"
    base_cfg = RestoreConfig(
        environment="test",
        manifest_path=Path(restore_test_env["manifest_path"]),
        target_host="127.0.0.1",
        target_port=5432,
        target_database=db_name,
        target_user=restore_test_env["owner_user"],
        password=restore_test_env["owner_password"],
        identity_file=Path(restore_test_env["identity_file"]),
        docker_container=restore_test_env["tgt_container"],
        create_target_db=True,
        decrypt_backend="pyrage",
        apply_db_grants=True,
        verify_roles="required",
    )
    restore_and_verify(base_cfg)

    manifest = restore_postgres.validate_manifest_and_artifacts(
        Path(restore_test_env["manifest_path"])
    )

    # Clear bootstrap seal/owner inside this isolated disposable DB to simulate unbootstrapped state
    strip_sql = """
    ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_prevent_mutation;
    UPDATE public.audit_logs SET action = 'test.bootstrap.removed' WHERE action = 'bootstrap.owner.provisioned';
    ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_prevent_mutation;
    """
    assert (
        _docker_exec(
            restore_test_env["tgt_container"],
            [
                "psql",
                "-v",
                "ON_ERROR_STOP=1",
                "-U",
                restore_test_env["owner_user"],
                "-d",
                db_name,
            ],
            stdin_text=strip_sql,
        ).returncode
        == 0
    )

    with tempfile.TemporaryDirectory() as tmp_d:
        # 1. staging environment defaults expect_bootstrapped=True -> fails on unbootstrapped DB
        staging_cfg = dataclasses.replace(
            base_cfg,
            environment="staging",
            allowed_targets=("127.0.0.1:5432",),
            expect_bootstrapped=None,
            allow_unbootstrapped=False,
        )
        with pytest.raises(RestoreVerificationError, match="bootstrap"):
            verify_restored_database(config=staging_cfg, manifest=manifest, tmp_dir=Path(tmp_d))

        # 2. production-origin manifest defaults expect_bootstrapped=True even in test environment
        prod_manifest = dataclasses.replace(manifest, source_environment="production")
        with pytest.raises(RestoreVerificationError, match="bootstrap"):
            verify_restored_database(config=base_cfg, manifest=prod_manifest, tmp_dir=Path(tmp_d))

        # 3. Explicit --allow-unbootstrapped overrides default when intended
        allowed_cfg = dataclasses.replace(
            staging_cfg,
            allow_unbootstrapped=True,
        )
        ok_rep = verify_restored_database(config=allowed_cfg, manifest=manifest, tmp_dir=Path(tmp_d))
        assert ok_rep.bootstrap_seal_present is False

        # 4. Audit immutability probe rejects generic insufficient_privilege without 'append-only'
        replace_fn_sql = """
        CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
            RAISE EXCEPTION 'permission denied for table audit_logs'
                USING ERRCODE = 'insufficient_privilege';
        END;
        $$;
        """
        assert (
            _docker_exec(
                restore_test_env["tgt_container"],
                [
                    "psql",
                    "-v",
                    "ON_ERROR_STOP=1",
                    "-U",
                    restore_test_env["owner_user"],
                    "-d",
                    db_name,
                ],
                stdin_text=replace_fn_sql,
            ).returncode
            == 0
        )
        with pytest.raises(RestoreVerificationError, match="append-only"):
            verify_restored_database(config=allowed_cfg, manifest=manifest, tmp_dir=Path(tmp_d))

    # apply_db_grants=True with verify_roles="if-present" still fails if cluster roles are missing
    no_roles_container = f"adx_os_p83_grantfail_test_{uuid.uuid4().hex[:8]}"
    docker_bin = shutil.which("docker")
    assert docker_bin is not None
    _start_ephemeral_pg(
        container_name=no_roles_container,
        db_name="postgres",
        owner_user=restore_test_env["owner_user"],
        owner_pw=restore_test_env["owner_password"],
    )
    try:
        with pytest.raises(RestoreVerificationError, match="cluster roles missing"):
            restore_and_verify(
                RestoreConfig(
                    environment="test",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="127.0.0.1",
                    target_port=5432,
                    target_database=f"adx_os_grantfail_test_{uuid.uuid4().hex[:6]}",
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    docker_container=no_roles_container,
                    create_target_db=True,
                    decrypt_backend="pyrage",
                    apply_db_grants=True,
                    verify_roles="if-present",
                )
            )
    finally:
        subprocess.run(
            [docker_bin, "rm", "-f", no_roles_container],
            capture_output=True,
            text=True,
            check=False,
        )


def test_phase8_3_3_4_key_acl_diskless_prompt_and_signal_cleanup(
    restore_test_env: dict[str, str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Phase 8.3.3.4 HIGH-3 & cleanup: POSIX chmod failure, Windows ACL check, diskless prompt, SIGTERM."""
    import signal

    # 1. POSIX chmod failure is fail-closed (never swallowed)
    probe_file = tmp_path / "chmod_fail.txt"
    probe_file.write_text("x", encoding="utf-8")
    with monkeypatch.context() as m:
        m.setattr(restore_postgres.os, "name", "posix")

        def _fail_chmod(_p, _mode):
            raise PermissionError("simulated chmod denial")

        m.setattr(restore_postgres.os, "chmod", _fail_chmod)
        with pytest.raises(RestoreConfigError, match="Failed to set restrictive POSIX"):
            restore_postgres._chmod_and_verify_posix(probe_file, 0o600)

    # 2. Windows NTFS ACL check rejects broad principals (BUILTIN\Users, Everyone)
    fake_bad_icacls = subprocess.CompletedProcess(
        args=["icacls", str(probe_file)],
        returncode=0,
        stdout=(
            f"{probe_file} BUILTIN\\Administrators:(I)(F)\n"
            "               BUILTIN\\Users:(I)(RX)\n"
            "Successfully processed 1 files; Failed processing 0 files\n"
        ),
        stderr="",
    )
    with monkeypatch.context() as m:
        m.setattr(restore_postgres.subprocess, "run", lambda *a, **kw: fake_bad_icacls)
        with pytest.raises(RestoreConfigError, match="unauthorized principal"):
            restore_postgres._verify_windows_ntfs_acl(probe_file)

    # Real Windows NTFS ACL verification passes on user temp file created by _write_restricted_file
    if os.name == "nt":
        real_restricted = tmp_path / "real_restricted.bin"
        restore_postgres._write_restricted_file(real_restricted, b"secret-bytes")
        assert real_restricted.read_bytes() == b"secret-bytes"

    # 3. --prompt-identity diskless decryption restores cleanly without creating any identity file
    raw_secret = Path(restore_test_env["identity_file"]).read_text(encoding="utf-8").strip()
    seen_tmp_dirs: list[Path] = []
    orig_mkdtemp = restore_postgres.tempfile.mkdtemp

    def _track_mkdtemp(*args, **kwargs):
        d = Path(orig_mkdtemp(*args, **kwargs))
        seen_tmp_dirs.append(d)
        return str(d)

    with monkeypatch.context() as m:
        m.setattr(restore_postgres.getpass, "getpass", lambda _prompt="": raw_secret)
        m.setattr(restore_postgres.tempfile, "mkdtemp", _track_mkdtemp)
        rep = restore_and_verify(
            RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=5432,
                target_database=f"adx_os_prompt_diskless_test_{uuid.uuid4().hex[:6]}",
                target_user=restore_test_env["owner_user"],
                password=restore_test_env["owner_password"],
                identity_file=None,
                prompt_identity=True,
                docker_container=restore_test_env["tgt_container"],
                create_target_db=True,
                decrypt_backend="pyrage",
                apply_db_grants=True,
            )
        )
        assert rep.alembic_revision == _expected_alembic_head()

    assert len(seen_tmp_dirs) == 1
    assert not seen_tmp_dirs[0].exists()

    # 4. SIGTERM termination handler triggers SystemExit and finally cleans up tmp_root
    seen_sig_dirs: list[Path] = []

    def _track_sig_mkdtemp(*args, **kwargs):
        d = Path(orig_mkdtemp(*args, **kwargs))
        seen_sig_dirs.append(d)
        return str(d)

    def _abort_on_restore(*_args, **_kwargs):
        restore_postgres._handle_termination_signal(signal.SIGTERM, None)

    with monkeypatch.context() as m:
        m.setattr(restore_postgres.tempfile, "mkdtemp", _track_sig_mkdtemp)
        m.setattr(restore_postgres, "_execute_pg_restore", _abort_on_restore)
        with pytest.raises(SystemExit) as sig_exc:
            restore_and_verify(
                RestoreConfig(
                    environment="test",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="127.0.0.1",
                    target_port=5432,
                    target_database=f"adx_os_sigterm_test_{uuid.uuid4().hex[:6]}",
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    docker_container=restore_test_env["tgt_container"],
                    create_target_db=True,
                    decrypt_backend="pyrage",
                )
            )
        assert sig_exc.value.code == 128 + signal.SIGTERM

    assert len(seen_sig_dirs) == 1
    assert not seen_sig_dirs[0].exists()


def test_phase8_3_3_4_alembic_check_uses_pgpassfile_without_url_password(
    restore_test_env: dict[str, str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Phase 8.3.3.6: Special password passed via ephemeral ADX_ALEMBIC_CREDENTIAL_FILE; never in DATABASE_URL, env, argv, or logs."""
    special_pw = "p@ss:w/ord#1?%\\special"
    captured: dict[str, object] = {}

    orig_subproc_run = restore_postgres.subprocess.run

    def _fake_alembic_subproc(cmd, **kwargs):
        if cmd and cmd[0] == "icacls":
            return orig_subproc_run(cmd, **kwargs)
        env = kwargs["env"]
        cred_file = Path(env["ADX_ALEMBIC_CREDENTIAL_FILE"])
        captured["cmd"] = list(cmd)
        captured["db_url"] = env["DATABASE_URL"]
        captured["env_values"] = {
            k: v for k, v in env.items() if k != "ADX_ALEMBIC_CREDENTIAL_FILE"
        }
        captured["cred_path"] = cred_file
        captured["cred_existed"] = cred_file.is_file()
        captured["cred_json"] = json.loads(cred_file.read_text(encoding="utf-8"))
        return subprocess.CompletedProcess(cmd, 0, stdout="", stderr="")

    cfg = RestoreConfig(
        environment="test",
        manifest_path=Path(restore_test_env["manifest_path"]),
        target_host="127.0.0.1",
        target_port=55432,
        target_database="adx_os_alembic_creds_test",
        target_user=restore_test_env["owner_user"],
        password=special_pw,
        identity_file=Path(restore_test_env["identity_file"]),
        allowed_targets=("127.0.0.1:55432",),
        alembic_api_root=_REPO_ROOT / "services" / "api",
    )
    with caplog.at_level(logging.INFO), monkeypatch.context() as m:
        m.setattr(restore_postgres.subprocess, "run", _fake_alembic_subproc)
        ok = restore_postgres._run_optional_alembic_check(cfg, tmp_dir=tmp_path)

    assert ok is True
    assert captured["cred_existed"] is True
    assert not Path(captured["cred_path"]).exists()
    db_url = str(captured["db_url"])
    assert db_url == (
        f"postgresql+asyncpg://{restore_test_env['owner_user']}@127.0.0.1:55432/adx_os_alembic_creds_test"
    )
    assert special_pw not in " ".join(str(x) for x in captured["cmd"])  # type: ignore[union-attr]
    assert all(special_pw not in str(v) for v in captured["env_values"].values())  # type: ignore[union-attr]
    assert special_pw not in caplog.text
    assert captured["cred_json"]["password"] == special_pw  # type: ignore[index]


def test_phase8_3_3_4_streaming_large_payload_without_read_bytes(
    restore_test_env: dict[str, str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Phase 8.3.3.4 MEDIUM-4: Large (>3 MiB) payload and pg_restore/TOC stream without Path.read_bytes."""
    # 1. Stream a > 3 MiB file through _run_pg_command_docker while Path.read_bytes is forbidden
    big_file = tmp_path / "large_stream.bin"
    chunk = secrets.token_bytes(1024 * 1024)
    big_bytes = chunk * 3 + b"ADX_OS_STREAM_TAIL"
    big_file.write_bytes(big_bytes)
    expected_sha = restore_postgres._sha256_file(big_file)

    orig_read_bytes = Path.read_bytes

    def _forbid_large_read_bytes(self: Path) -> bytes:
        if self == big_file or self.suffix == ".dump":
            raise AssertionError(f"Full-file read_bytes() is forbidden for {self.name}")
        return orig_read_bytes(self)

    stream_cfg = RestoreConfig(
        environment="test",
        manifest_path=Path(restore_test_env["manifest_path"]),
        target_host="127.0.0.1",
        target_port=5432,
        target_database=f"adx_os_stream_test_{uuid.uuid4().hex[:6]}",
        target_user=restore_test_env["owner_user"],
        password=restore_test_env["owner_password"],
        identity_file=Path(restore_test_env["identity_file"]),
        docker_container=restore_test_env["tgt_container"],
        create_target_db=True,
        decrypt_backend="pyrage",
        apply_db_grants=True,
    )

    with monkeypatch.context() as m:
        m.setattr(Path, "read_bytes", _forbid_large_read_bytes)
        proc = restore_postgres._run_pg_command_docker(
            ["sha256sum"],
            config=stream_cfg,
            database="postgres",
            payload_path=big_file,
        )
        assert proc.returncode == 0
        got_sha = proc.stdout.decode("utf-8").strip().split()[0]
        assert got_sha == expected_sha

        # 2. Full real restore_and_verify also runs without Path.read_bytes on decrypted *.dump
        rep = restore_and_verify(stream_cfg)
        assert rep.alembic_revision == _expected_alembic_head()


def test_phase8_3_3_6_real_alembic_subprocess_special_passwords_and_cleanup(
    restore_test_env: dict[str, str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Phase 8.3.3.6 A/C: Real alembic check subprocess auth with ':', '\\', '@/#?%' and cleanup."""
    import socket

    docker_bin = shutil.which("docker")
    if not docker_bin:
        pytest.skip("Docker CLI required.")

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        host_port = sock.getsockname()[1]

    cname = f"adx_os_p83_alembic_real_test_{uuid.uuid4().hex[:8]}"
    db_name = f"adx_os_alembic_real_test_{uuid.uuid4().hex[:6]}"
    owner_user = restore_test_env["owner_user"]
    init_pw = f"Init_{secrets.token_hex(8)}"
    api_root = _REPO_ROOT / "services" / "api"

    proc = subprocess.run(
        [
            docker_bin,
            "run",
            "--rm",
            "-d",
            "--name",
            cname,
            "-p",
            f"127.0.0.1:{host_port}:5432",
            "-e",
            f"POSTGRES_DB={db_name}",
            "-e",
            f"POSTGRES_USER={owner_user}",
            "-e",
            f"POSTGRES_PASSWORD={init_pw}",
            "postgres:16-alpine",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr

    try:
        for _ in range(40):
            if _docker_exec(cname, ["pg_isready", "-U", owner_user, "-d", db_name]).returncode == 0:
                break
            time.sleep(0.25)
        for _ in range(20):
            try:
                with socket.create_connection(("127.0.0.1", host_port), timeout=0.5):
                    break
            except OSError:
                time.sleep(0.2)

        mig_env = os.environ.copy()
        mig_env["DATABASE_URL"] = (
            f"postgresql+asyncpg://{owner_user}:{init_pw}@127.0.0.1:{host_port}/{db_name}"
        )
        mig = subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=str(api_root),
            env=mig_env,
            capture_output=True,
            text=True,
            check=False,
        )
        assert mig.returncode == 0, mig.stderr

        # Test colon, backslash, and combined special characters with REAL alembic check subprocesses
        for label, pw in (
            ("colon", "Pass:With:Colon123"),
            ("backslash", "Pass\\With\\Backslash123"),
            ("all_special", "p@ss:w/ord#1?%\\special"),
        ):
            esc_sql = pw.replace("'", "''")
            assert (
                _docker_exec(
                    cname,
                    [
                        "psql",
                        "-v",
                        "ON_ERROR_STOP=1",
                        "-U",
                        owner_user,
                        "-d",
                        db_name,
                        "-c",
                        f"ALTER USER {owner_user} WITH PASSWORD '{esc_sql}';",
                    ],
                ).returncode
                == 0
            )

            observed: dict[str, object] = {}
            orig_run = restore_postgres.subprocess.run

            def _spy_real_alembic(cmd, *args, **kwargs):
                if cmd and cmd[0] != "icacls" and "alembic" in " ".join(str(x) for x in cmd):
                    env = kwargs["env"]
                    cred_path = Path(env["ADX_ALEMBIC_CREDENTIAL_FILE"])
                    observed["cmd"] = list(cmd)
                    observed["env_copy"] = dict(env)
                    observed["cred_path"] = cred_path
                    observed["cred_exists_during"] = cred_path.is_file()
                return orig_run(cmd, *args, **kwargs)

            sub_tmp = tmp_path / f"run_{label}"
            sub_tmp.mkdir(parents=True, exist_ok=True)
            cfg = RestoreConfig(
                environment="test",
                manifest_path=Path(restore_test_env["manifest_path"]),
                target_host="127.0.0.1",
                target_port=host_port,
                target_database=db_name,
                target_user=owner_user,
                password=pw,
                identity_file=Path(restore_test_env["identity_file"]),
                allowed_targets=(f"127.0.0.1:{host_port}",),
                alembic_api_root=api_root,
            )

            with caplog.at_level(logging.INFO), monkeypatch.context() as m:
                m.setattr(restore_postgres.subprocess, "run", _spy_real_alembic)
                ok = restore_postgres._run_optional_alembic_check(cfg, tmp_dir=sub_tmp)

            assert ok is True
            assert observed["cred_exists_during"] is True
            assert not Path(observed["cred_path"]).exists()
            assert pw not in " ".join(str(x) for x in observed["cmd"])  # type: ignore[union-attr]
            env_copy = observed["env_copy"]  # type: ignore[assignment]
            assert all(pw not in str(v) for v in env_copy.values())
            assert pw not in caplog.text

        # Failure path (wrong password) also fails closed and cleans up credential file
        fail_observed: dict[str, Path] = {}
        orig_run2 = restore_postgres.subprocess.run

        def _spy_fail_alembic(cmd, *args, **kwargs):
            if cmd and cmd[0] != "icacls" and "alembic" in " ".join(str(x) for x in cmd):
                fail_observed["cred_path"] = Path(kwargs["env"]["ADX_ALEMBIC_CREDENTIAL_FILE"])
            return orig_run2(cmd, *args, **kwargs)

        bad_cfg = RestoreConfig(
            environment="test",
            manifest_path=Path(restore_test_env["manifest_path"]),
            target_host="127.0.0.1",
            target_port=host_port,
            target_database=db_name,
            target_user=owner_user,
            password="Wrong:Password\\Here%1",
            identity_file=Path(restore_test_env["identity_file"]),
            allowed_targets=(f"127.0.0.1:{host_port}",),
            alembic_api_root=api_root,
        )
        with monkeypatch.context() as m:
            m.setattr(restore_postgres.subprocess, "run", _spy_fail_alembic)
            with pytest.raises(RestoreVerificationError, match="alembic check failed"):
                restore_postgres._run_optional_alembic_check(bad_cfg, tmp_dir=tmp_path)
        assert "cred_path" in fail_observed
        assert not fail_observed["cred_path"].exists()
    finally:
        subprocess.run([docker_bin, "rm", "-f", cname], capture_output=True, check=False)


def test_phase8_3_3_6_destination_identity_pinning_overrides_and_tls(
    restore_test_env: dict[str, str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Phase 8.3.3.6 B/C: Multi-A rejection, DNS rebinding immunity, PGHOSTADDR/PGSERVICE strip, and real TLS hostname validation."""
    import base64
    import socket

    docker_bin = shutil.which("docker")
    if not docker_bin:
        pytest.skip("Docker CLI required.")

    # 1. Multi-A DNS response containing one unapproved address MUST fail closed
    def _multi_a_getaddrinfo(host, port, *args, **kwargs):
        if host == "dr-multi.internal":
            return [
                (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 0)),
                (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.99.99.99", 0)),
            ]
        raise socket.gaierror(f"unmocked: {host}")

    with monkeypatch.context() as m:
        m.setattr(restore_postgres.socket, "getaddrinfo", _multi_a_getaddrinfo)
        with pytest.raises(RestoreTargetError, match="outside the trusted isolated allowlist"):
            restore_postgres.validate_restore_config(
                RestoreConfig(
                    environment="recovery",
                    manifest_path=Path(restore_test_env["manifest_path"]),
                    target_host="dr-multi.internal",
                    target_port=5432,
                    target_database="adx_os_multi_a_restore",
                    target_user=restore_test_env["owner_user"],
                    password=restore_test_env["owner_password"],
                    identity_file=Path(restore_test_env["identity_file"]),
                    allowed_targets=("127.0.0.1:5432",),
                )
            )

    # 2. Spin up a real TLS-enabled PostgreSQL 16 container on an ephemeral host port
    openssl_bin = shutil.which("openssl")
    if not openssl_bin:
        for candidate in (
            r"C:\Program Files\Git\mingw64\bin\openssl.exe",
            r"C:\Program Files\Git\usr\bin\openssl.exe",
        ):
            if Path(candidate).is_file():
                openssl_bin = candidate
                break
    if not openssl_bin:
        pytest.skip("openssl binary is required for TLS hostname verification tests.")

    tls_dir = tmp_path / "tls"
    tls_dir.mkdir(parents=True, exist_ok=True)
    ca_key = tls_dir / "ca.key"
    ca_crt = tls_dir / "ca.crt"
    srv_key = tls_dir / "server.key"
    srv_csr = tls_dir / "server.csr"
    srv_crt = tls_dir / "server.crt"
    ext_cfg = tls_dir / "server_ext.cnf"
    ext_cfg.write_text(
        "[v3_req]\nbasicConstraints = CA:FALSE\nkeyUsage = critical, digitalSignature, keyEncipherment\nextendedKeyUsage = serverAuth\nsubjectAltName = DNS:dr-tls.internal,IP:127.0.0.1\n",
        encoding="utf-8",
    )
    subprocess.run(
        [
            openssl_bin,
            "req",
            "-x509",
            "-newkey",
            "rsa:2048",
            "-nodes",
            "-days",
            "2",
            "-subj",
            "/CN=ADX-Test-CA",
            "-addext",
            "basicConstraints=critical,CA:TRUE",
            "-addext",
            "keyUsage=critical,keyCertSign,cRLSign",
            "-addext",
            "subjectKeyIdentifier=hash",
            "-keyout",
            str(ca_key),
            "-out",
            str(ca_crt),
        ],
        check=True,
        capture_output=True,
    )
    subprocess.run(
        [openssl_bin, "req", "-new", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=dr-tls.internal", "-keyout", str(srv_key), "-out", str(srv_csr)],
        check=True,
        capture_output=True,
    )
    subprocess.run(
        [openssl_bin, "x509", "-req", "-in", str(srv_csr), "-CA", str(ca_crt), "-CAkey", str(ca_key), "-CAcreateserial", "-out", str(srv_crt), "-days", "2", "-extfile", str(ext_cfg), "-extensions", "v3_req"],
        check=True,
        capture_output=True,
    )

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        host_tls_port = sock.getsockname()[1]

    tls_cname = f"adx_os_p83_tls_test_{uuid.uuid4().hex[:8]}"
    tls_db = f"adx_os_tls_restore_{uuid.uuid4().hex[:6]}"
    owner_user = restore_test_env["owner_user"]
    owner_pw = restore_test_env["owner_password"]
    proc = subprocess.run(
        [
            docker_bin,
            "run",
            "--rm",
            "-d",
            "--name",
            tls_cname,
            "-p",
            f"127.0.0.1:{host_tls_port}:5432",
            "-e",
            f"POSTGRES_DB={tls_db}",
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
    assert proc.returncode == 0, proc.stderr

    try:
        # Wait for the real TCP listener (avoids false-positive readiness during initdb's temporary Unix socket)
        ready = False
        for _ in range(60):
            if (
                subprocess.run(
                    [docker_bin, "exec", "-i", "-e", f"PGPASSWORD={owner_pw}", tls_cname, "psql", "-h", "127.0.0.1", "-U", owner_user, "-d", tls_db, "-c", "SELECT 1"],
                    capture_output=True,
                    check=False,
                ).returncode
                == 0
            ):
                ready = True
                break
            time.sleep(0.25)
        assert ready, "TLS test container did not accept TCP PostgreSQL connections in time."

        # Install TLS cert/key inside container and restart PostgreSQL cleanly with ssl=on
        b64_crt = base64.b64encode(srv_crt.read_bytes()).decode("ascii")
        b64_key = base64.b64encode(srv_key.read_bytes()).decode("ascii")
        tls_setup = (
            f"echo '{b64_crt}' | base64 -d > /tmp/pg_srv.crt && "
            f"echo '{b64_key}' | base64 -d > /tmp/pg_srv.key && "
            "chown postgres:postgres /tmp/pg_srv.crt /tmp/pg_srv.key && "
            "chmod 600 /tmp/pg_srv.key && chmod 644 /tmp/pg_srv.crt && "
            "echo \"ssl = on\" >> /var/lib/postgresql/data/postgresql.conf && "
            "echo \"ssl_cert_file = '/tmp/pg_srv.crt'\" >> /var/lib/postgresql/data/postgresql.conf && "
            "echo \"ssl_key_file = '/tmp/pg_srv.key'\" >> /var/lib/postgresql/data/postgresql.conf"
        )
        assert _docker_exec(tls_cname, ["sh", "-c", tls_setup]).returncode == 0
        # Verify SSL active via restart so server picks up ssl=on cleanly
        subprocess.run([docker_bin, "restart", tls_cname], check=True, capture_output=True)
        for _ in range(60):
            if (
                subprocess.run(
                    [docker_bin, "exec", "-i", "-e", f"PGPASSWORD={owner_pw}", tls_cname, "psql", "-h", "127.0.0.1", "-U", owner_user, "-d", tls_db, "-c", "SELECT 1"],
                    capture_output=True,
                    check=False,
                ).returncode
                == 0
            ):
                break
            time.sleep(0.25)

        # Apply Alembic schema so _run_optional_alembic_check works against the TLS container
        mig_env = os.environ.copy()
        mig_env["DATABASE_URL"] = (
            f"postgresql+asyncpg://{owner_user}:{owner_pw}@127.0.0.1:{host_tls_port}/{tls_db}"
        )
        assert (
            subprocess.run(
                [sys.executable, "-m", "alembic", "upgrade", "head"],
                cwd=str(_REPO_ROOT / "services" / "api"),
                env=mig_env,
                capture_output=True,
                check=False,
            ).returncode
            == 0
        )

        # 2a. DNS rebinding + inherited PGHOSTADDR / PGSERVICE / PGSERVICEFILE / PGPASSWORD overrides
        dns_phase = {"rebound": False}

        def _rebinding_getaddrinfo(host, port, *args, **kwargs):
            if host == "dr-tls.internal" or host == "wrong-host.internal":
                ip = "198.51.100.77" if dns_phase["rebound"] else "127.0.0.1"
                return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, 0))]
            raise socket.gaierror(f"unmocked host: {host}")

        bad_service_file = tmp_path / "pg_service.conf"
        bad_service_file.write_text("[evil_svc]\nhost=198.51.100.250\nport=5432\n", encoding="utf-8")

        tls_cfg = RestoreConfig(
            environment="recovery",
            manifest_path=Path(restore_test_env["manifest_path"]),
            target_host="dr-tls.internal",
            target_port=5432,
            target_database=tls_db,
            target_user=owner_user,
            password=owner_pw,
            identity_file=Path(restore_test_env["identity_file"]),
            docker_container=tls_cname,
            allowed_targets=("127.0.0.1:5432",),
            ssl_mode="verify-full",
            ssl_root_cert=ca_crt,
        )

        with monkeypatch.context() as m:
            m.setattr(restore_postgres.socket, "getaddrinfo", _rebinding_getaddrinfo)
            m.setenv("PGHOSTADDR", "198.51.100.250")
            m.setenv("PGHOST", "evil.internal")
            m.setenv("PGSERVICE", "evil_svc")
            m.setenv("PGSERVICEFILE", str(bad_service_file))
            m.setenv("PGPASSWORD", "wrong-inherited-password")

            # Validate when DNS points to 127.0.0.1
            pinned = restore_postgres.validate_restore_config(tls_cfg)
            assert pinned.pinned_ip == "127.0.0.1"

            # Simulate DNS answer changing to rogue 198.51.100.77 AFTER validation
            dns_phase["rebound"] = True

            # Verify sanitized host env strips all inherited routing/credential vars
            sanitized = restore_postgres._sanitized_host_env()
            for stripped_key in (
                "PGHOSTADDR",
                "PGHOST",
                "PGSERVICE",
                "PGSERVICEFILE",
                "PGPASSWORD",
            ):
                assert stripped_key not in sanitized

            # Execute real psql via pinned target: MUST still connect to validated 127.0.0.1
            # AND pass TLS verify-full against SAN DNS:dr-tls.internal
            ssl_probe = restore_postgres._exec_psql(
                "SELECT json_build_object('ssl', ssl, 'addr', COALESCE(host(inet_server_addr()), 'local'))::text FROM pg_stat_ssl WHERE pid = pg_backend_pid();",
                config=tls_cfg,
                database=tls_db,
                tmp_dir=tmp_path,
                pinned=pinned,
            )
            assert ssl_probe.returncode == 0, ssl_probe.stderr.decode("utf-8", errors="replace")
            info = json.loads(ssl_probe.stdout.decode("utf-8").strip())
            assert info["ssl"] is True
            assert info["addr"] == "127.0.0.1"

            # Same validated IP with WRONG hostname must fail TLS verify-full hostname validation
            dns_phase["rebound"] = False
            wrong_host_cfg = dataclasses.replace(tls_cfg, target_host="wrong-host.internal")
            wrong_pinned = restore_postgres.validate_restore_config(wrong_host_cfg)
            bad_tls = restore_postgres._exec_psql(
                "SELECT 1;",
                config=wrong_host_cfg,
                database=tls_db,
                tmp_dir=tmp_path,
                pinned=wrong_pinned,
            )
            assert bad_tls.returncode != 0

        # 2b. Validate asyncpg/alembic TLS IP-literal rule + real TLS alembic check over pinned IP
        with monkeypatch.context() as m:
            m.setattr(restore_postgres.socket, "getaddrinfo", _rebinding_getaddrinfo)
            with pytest.raises(RestoreConfigError, match="IP literal"):
                restore_postgres.validate_restore_config(
                    dataclasses.replace(
                        tls_cfg,
                        docker_container=None,
                        target_port=host_tls_port,
                        allowed_targets=(f"127.0.0.1:{host_tls_port}",),
                        alembic_api_root=_REPO_ROOT / "services" / "api",
                    )
                )

        ip_tls_alembic_cfg = RestoreConfig(
            environment="recovery",
            manifest_path=Path(restore_test_env["manifest_path"]),
            target_host="127.0.0.1",
            target_port=host_tls_port,
            target_database=tls_db,
            target_user=owner_user,
            password=owner_pw,
            identity_file=Path(restore_test_env["identity_file"]),
            allowed_targets=(f"127.0.0.1:{host_tls_port}",),
            alembic_api_root=_REPO_ROOT / "services" / "api",
            ssl_mode="verify-full",
            ssl_root_cert=ca_crt,
        )
        assert (
            restore_postgres._run_optional_alembic_check(
                ip_tls_alembic_cfg, tmp_dir=tmp_path
            )
            is True
        )
    finally:
        subprocess.run([docker_bin, "rm", "-f", tls_cname], capture_output=True, check=False)


def test_phase8_3_3_7_migration_005_drift_and_grants_alignment() -> None:
    """Section 1.1: Verify restore schema/grant registry matches Base.metadata & postgres-init-roles.sql."""
    import re
    import app.models  # noqa: F401
    from app.db.base import Base

    assert restore_postgres.TOOL_VERSION == "0.6.0-phase8.3.3.7"
    head_rev = _expected_alembic_head()
    assert head_rev == "008"

    exp = restore_postgres._resolve_schema_expectation(head_rev)
    model_tables = set(Base.metadata.tables.keys()) | {"alembic_version"}
    assert set(exp.tables) == model_tables

    assert "enquiries" in exp.tables
    assert "cms_projects" in exp.tables
    assert "cms_insights" in exp.tables
    assert "cms_service_overrides" in exp.tables
    assert "crm_customers" in exp.tables
    assert "commercial_quotations" in exp.tables
    assert "projects" in exp.tables
    assert "inventory_items" in exp.tables
    assert "finance_records" in exp.tables
    assert "approval_requests" in exp.tables

    # Unknown revision fails closed rather than silently falling back
    with pytest.raises(RestoreVerificationError, match="Unsupported schema verification revision"):
        restore_postgres._resolve_schema_expectation("999_unknown")

    # Every GRANT in postgres-init-roles.sql must match _resolve_schema_expectation(head_rev).app_table_grants
    init_sql = _INIT_ROLES_SQL_PATH.read_text(encoding="utf-8")
    sql_grants: dict[str, set[str]] = {}
    for m in re.finditer(
        r"GRANT\s+([A-Z,\s]+?)\s+ON\s+TABLE\s+public\.([a-z_]+)\s+TO\s+adx_os_app\s*;",
        init_sql,
    ):
        privs = {p.strip().upper() for p in m.group(1).split(",") if p.strip()}
        sql_grants[m.group(2)] = privs

    reg_grants = {
        tbl: {p.strip().upper() for p in privs.split(",") if p.strip()}
        for tbl, privs in exp.app_table_grants
    }
    assert reg_grants == sql_grants

    # Migration 004 backwards-compatible resolution omits 005/006/007 tables while 007 includes all 43
    exp_004 = restore_postgres._resolve_schema_expectation("004")
    assert "enquiries" not in exp_004.tables
    assert len(exp_004.tables) == 11
    exp_005 = restore_postgres._resolve_schema_expectation("005")
    assert "enquiries" in exp_005.tables
    assert len(exp_005.tables) == 15
    exp_006 = restore_postgres._resolve_schema_expectation("006")
    assert len(exp_006.tables) == 39
    exp_007 = restore_postgres._resolve_schema_expectation("007")
    assert len(exp_007.tables) == 43
    assert len(exp.tables) == 44


def test_phase8_3_3_7_docker_split_target_rejected_before_any_call(
    restore_test_env: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Section 1.2: Combining --docker-container with --alembic-api-root fails closed pre-flight."""
    def _forbid_exec(*_args, **_kwargs):
        raise AssertionError("Subprocess/Docker/DB must never run when split-target combination is rejected.")

    monkeypatch.setattr(restore_postgres.subprocess, "run", _forbid_exec)
    monkeypatch.setattr(restore_postgres.subprocess, "Popen", _forbid_exec)

    split_cfg = RestoreConfig(
        environment="test",
        manifest_path=Path(restore_test_env["manifest_path"]),
        target_host="127.0.0.1",
        target_port=5432,
        target_database="adx_os_split_target_test",
        target_user=restore_test_env["owner_user"],
        password=restore_test_env["owner_password"],
        identity_file=Path(restore_test_env["identity_file"]),
        docker_container=restore_test_env["tgt_container"],
        alembic_api_root=_REPO_ROOT / "services" / "api",
    )
    with pytest.raises(RestoreConfigError, match="Cannot combine --docker-container with --alembic-api-root"):
        restore_postgres.validate_restore_config(split_cfg)


def test_phase8_3_3_7_system_identifier_fail_closed_and_host_hardening(
    restore_test_env: dict[str, str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Section 1.3 & 1.5: Fail-closed system_identifier checks + pgpass/host/env hardening."""
    base_cfg = RestoreConfig(
        environment="recovery",
        manifest_path=Path(restore_test_env["manifest_path"]),
        target_host="DR-TLS.INTERNAL.",
        target_port=55432,
        target_database="adx_os_sysid_probe_test",
        target_user=restore_test_env["owner_user"],
        password=restore_test_env["owner_password"],
        identity_file=Path(restore_test_env["identity_file"]),
        allowed_targets=("127.0.0.1:55432",),
        forbidden_system_ids=("7000000000000000001",),
    )

    bad_probes = [
        subprocess.CompletedProcess(["psql"], 1, b"", b"connection refused"),
        subprocess.CompletedProcess(["psql"], 0, b"not-json", b""),
        subprocess.CompletedProcess(["psql"], 0, b"{}", b""),
        subprocess.CompletedProcess(["psql"], 0, b'{"has_adx_os": false, "system_identifier": null}', b""),
        subprocess.CompletedProcess(["psql"], 0, b'{"has_adx_os": false, "system_identifier": ""}', b""),
        subprocess.CompletedProcess(["psql"], 0, b'{"has_adx_os": false, "system_identifier": "   "}', b""),
        subprocess.CompletedProcess(["psql"], 0, b'{"has_adx_os": false, "system_identifier": "abc123"}', b""),
        subprocess.CompletedProcess(["psql"], 0, b'{"has_adx_os": false, "system_identifier": "123-456"}', b""),
        subprocess.CompletedProcess(["psql"], 0, b'{"has_adx_os": false, "system_identifier": "7000000000000000001"}', b""),
    ]
    for fake_proc in bad_probes:
        calls: list[str] = []

        def _fake_exec(sql, **_kw):
            calls.append(sql)
            return fake_proc

        with monkeypatch.context() as m:
            m.setattr(restore_postgres, "_exec_psql", _fake_exec)
            m.setattr(
                restore_postgres,
                "_exec_psql_file_bytes",
                lambda *_a, **_kw: (_ for _ in ()).throw(AssertionError("Must not issue CREATE DATABASE")),
            )
            with pytest.raises(RestoreTargetError):
                restore_postgres._prepare_and_validate_target_database(
                    config=base_cfg, tmp_dir=tmp_path
                )
        assert len(calls) == 1

    # Section 1.5: Normalized host matching in _lookup_pgpass_password()
    pgpass_path = tmp_path / "norm.pgpass"
    pgpass_path.write_text(
        "dr-tls.internal:55432:adx_os_sysid_probe_test:adx_os_user:Sec\\:ret\\\\Pass\n",
        encoding="utf-8",
    )
    assert (
        restore_postgres._lookup_pgpass_password(
            pgpass_path,
            host="DR-TLS.INTERNAL.",
            port=55432,
            database="adx_os_sysid_probe_test",
            user="adx_os_user",
        )
        == "Sec:ret\\Pass"
    )

    # Section 1.5: _sanitized_host_env strips extra libpq overrides while preserving explicit TLS
    with monkeypatch.context() as m:
        for var in ("PGSYSCONFDIR", "PGSSLCERT", "PGSSLKEY", "PGSSLCRL", "PGTARGETSESSIONATTRS"):
            m.setenv(var, "/evil/override")
        sanitized = restore_postgres._sanitized_host_env()
        for var in ("PGSYSCONFDIR", "PGSSLCERT", "PGSSLKEY", "PGSSLCRL", "PGTARGETSESSIONATTRS"):
            assert var not in sanitized

        observed_env: dict[str, str] = {}
        ca_file = tmp_path / "ca.crt"
        ca_file.write_text("dummy-ca", encoding="utf-8")
        tls_cfg = dataclasses.replace(
            base_cfg,
            ssl_mode="verify-full",
            ssl_root_cert=ca_file,
        )
        orig_run = subprocess.run

        def _fake_run(cmd, **kw):
            if cmd and cmd[0] == "icacls":
                return orig_run(cmd, **kw)
            observed_env.update(kw["env"])
            return subprocess.CompletedProcess(cmd, 0, b"", b"")

        m.setattr(restore_postgres.subprocess, "run", _fake_run)
        restore_postgres._run_pg_command_host(
            ["psql", "-c", "SELECT 1"],
            config=tls_cfg,
            database="adx_os_sysid_probe_test",
            tmp_dir=tmp_path,
            pinned=restore_postgres._PinnedTarget(
                norm_host="dr-tls.internal",
                pinned_ip="127.0.0.1",
                is_ip_literal=False,
            ),
        )
        assert observed_env.get("PGSSLMODE") == "verify-full"
        assert observed_env.get("PGSSLROOTCERT") == str(ca_file)
        assert observed_env.get("PGHOSTADDR") == "127.0.0.1"
        assert "PGSYSCONFDIR" not in observed_env


def test_phase8_3_3_7_alembic_credential_file_security_hardening(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Section 1.4: alembic/env.py rejects symlinks, permissive POSIX modes, wrong UID, and bad Windows ACLs."""
    env_path = _REPO_ROOT / "services" / "api" / "alembic" / "env.py"
    env_src = env_path.read_text(encoding="utf-8")
    ns: dict[str, object] = {"__file__": str(env_path)}
    prefix_end = env_src.index("async def run_async_migrations()")
    compile_src = "\n".join(
        line
        for line in env_src[:prefix_end].splitlines()
        if not line.startswith(
            ("from alembic", "import app.models", "from app.", "config =", "if config.", "target_metadata")
        )
    )
    exec(compile(compile_src, str(env_path), "exec"), ns)
    read_payload = ns["_read_verified_credential_payload"]  # type: ignore[assignment]

    real_file = tmp_path / "creds.json"
    real_file.write_text('{"drivername":"postgresql+asyncpg"}', encoding="utf-8")

    # 1. Symlink / reparse point rejection
    with monkeypatch.context() as m:
        fake_lstat = os.stat_result((0o120777, 1, 1, 1, 0, 0, 10, 0, 0, 0))
        m.setattr(os, "lstat", lambda _p: fake_lstat)
        with pytest.raises(RuntimeError, match="symbolic link"):
            read_payload(str(real_file))  # type: ignore[operator]

    # 2. POSIX permissive mode & unexpected UID checks
    with monkeypatch.context() as m:
        m.setattr(os, "name", "posix")
        m.setattr(os, "getuid", lambda: 1000, raising=False)
        m.setattr(os, "lstat", lambda _p: os.stat_result((0o100600, 10, 20, 1, 1000, 1000, 34, 0, 0, 0)))
        m.setattr(os, "fstat", lambda _fd: os.stat_result((0o100644, 10, 20, 1, 1000, 1000, 34, 0, 0, 0)))
        with pytest.raises(RuntimeError, match="0600"):
            read_payload(str(real_file))  # type: ignore[operator]

        m.setattr(os, "fstat", lambda _fd: os.stat_result((0o100600, 10, 20, 1, 9999, 9999, 34, 0, 0, 0)))
        with pytest.raises(RuntimeError, match="unexpected user"):
            read_payload(str(real_file))  # type: ignore[operator]

    # 3. Windows NTFS broad ACL rejection
    if os.name == "nt":
        bad_icacls = subprocess.CompletedProcess(
            args=["icacls", str(real_file)],
            returncode=0,
            stdout=f"{real_file} Everyone:(R)\nSuccessfully processed 1 files; Failed processing 0 files\n",
            stderr="",
        )
        with monkeypatch.context() as m:
            m.setattr(subprocess, "run", lambda *a, **kw: bad_icacls)
            with pytest.raises(RuntimeError, match="Insecure Windows NTFS ACL"):
                read_payload(str(real_file))  # type: ignore[operator]

        # Real restricted file written via restore_postgres._write_restricted_file passes cleanly
        restricted_cred = tmp_path / "restricted_ok.json"
        restore_postgres._write_restricted_file(
            restricted_cred,
            b'{"drivername":"postgresql+asyncpg","username":"u","password":"p","host":"127.0.0.1","port":5432,"database":"d"}',
        )
        loaded = read_payload(str(restricted_cred))  # type: ignore[operator]
        assert loaded["password"] == "p"
