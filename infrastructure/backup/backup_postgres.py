"""Provider-neutral encrypted PostgreSQL logical backup CLI for ADX OS.

Security and reliability invariants:
- Uses dedicated read-only role `adx_os_backup` (never `adx_os_user` or `adx_os_app`).
- Never accepts passwords via CLI flags or prints credentials/secrets/DSNs to logs.
- Never accepts private `age` secret identities (`AGE-SECRET-KEY-*`); encrypts with
  public recipient key (`age1...`) inside a restricted temp directory before output.
- Produces PostgreSQL custom-format dumps (`pg_dump -Fc`), verifies `PGDMP` header,
  generates and verifies SHA-256 checksums, writes a non-sensitive JSON manifest, and
  enforces strict no-overwrite artifact protection.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import re
import secrets
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

try:
    import pyrage  # type: ignore[import-untyped]
except ImportError:  # pragma: no cover - optional when `age` CLI binary is installed
    pyrage = None  # type: ignore[assignment]

BackupEnvironment = Literal["development", "test", "staging", "production"]
BackupTier = Literal["daily", "weekly", "monthly", "pre_migration", "manual"]
EncryptionBackend = Literal["auto", "cli", "pyrage"]

TOOL_VERSION = "0.6.0-phase8.3.2"

_ALLOWED_ENVIRONMENTS: frozenset[str] = frozenset(
    {"development", "test", "staging", "production"}
)
_ALLOWED_TIERS: frozenset[str] = frozenset(
    {"daily", "weekly", "monthly", "pre_migration", "manual"}
)
_FORBIDDEN_BACKUP_ROLES: frozenset[str] = frozenset(
    {
        "adx_os_user",
        "adx_os_app",
        "postgres",
        "rdsadmin",
        "cloudsqlsuperuser",
        "azure_pg_admin",
    }
)
_SYSTEM_DB_NAMES: frozenset[str] = frozenset({"postgres", "template0", "template1"})
_SAFE_DB_NAME_RE = re.compile(r"^[A-Za-z0-9_]+$")
_SAFE_HOST_RE = re.compile(r"^[A-Za-z0-9_.-]+$")
_SAFE_CONTAINER_RE = re.compile(r"^[A-Za-z0-9_.-]+$")
_SAFE_ARTIFACT_NAME_RE = re.compile(r"^[A-Za-z0-9_.-]+$")
_AGE_RECIPIENT_RE = re.compile(r"^age1(?:pq1)?[0-9a-z]{20,}$")

RETENTION_POLICY_CATALOG: dict[str, dict[str, Any]] = {
    "daily": {
        "tier": "daily",
        "retention_count": 30,
        "retention_unit": "days",
        "retention_days_approx": 30,
    },
    "weekly": {
        "tier": "weekly",
        "retention_count": 12,
        "retention_unit": "weeks",
        "retention_days_approx": 84,
    },
    "monthly": {
        "tier": "monthly",
        "retention_count": 12,
        "retention_unit": "months",
        "retention_days_approx": 365,
    },
    "pre_migration": {
        "tier": "pre_migration",
        "retention_count": 30,
        "retention_unit": "days",
        "retention_days_approx": 30,
    },
    "manual": {
        "tier": "manual",
        "retention_count": 30,
        "retention_unit": "days",
        "retention_days_approx": 30,
    },
}

_SENSITIVE_LOG_MARKERS: tuple[str, ...] = (
    "password",
    "secret",
    "token",
    "pgpass",
    "private_key",
    "credential",
)

logger = logging.getLogger("adx_backup")


class BackupError(Exception):
    """Base error for fail-closed backup execution."""


class BackupConfigError(BackupError):
    """Raised when configuration, credentials, or safety boundaries are invalid."""


class BackupDumpError(BackupError):
    """Raised when pg_dump or Alembic metadata inspection fails."""


class BackupEncryptionError(BackupError):
    """Raised when age encryption fails or recipient configuration is unsafe."""


class BackupVerificationError(BackupError):
    """Raised when dump headers, file sizes, or SHA-256 verification fail."""


class BackupArtifactExistsError(BackupError):
    """Raised to prevent overwriting an existing backup artifact."""


@dataclass(frozen=True, slots=True)
class BackupConfig:
    """Validated configuration for a single encrypted logical backup run."""

    environment: BackupEnvironment
    tier: BackupTier
    host: str
    port: int
    database: str
    user: str
    age_recipient: str
    output_dir: Path
    pgpass_file: Path | None = None
    password: str | None = None
    docker_container: str | None = None
    encrypt_backend: EncryptionBackend = "auto"
    allow_primary_db: bool = False
    require_alembic: bool = True
    artifact_name: str | None = None


@dataclass(frozen=True, slots=True)
class BackupResult:
    """Non-sensitive output summary and verification metadata for a completed backup."""

    environment: str
    tier: str
    database: str
    backup_role: str
    alembic_revision: str
    encrypted_path: Path
    checksum_path: Path
    manifest_path: Path
    plaintext_bytes: int
    plaintext_sha256: str
    encrypted_bytes: int
    encrypted_sha256: str
    manifest: dict[str, Any]


def _configure_backup_logging() -> None:
    if logger.handlers:
        return
    handler = logging.StreamHandler(sys.stderr)
    handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = "pytest" in sys.modules


def _emit_telemetry(level: int, event: str, **fields: Any) -> None:
    """Emit structured JSON telemetry omitting any secret-bearing keys or values."""
    _configure_backup_logging()
    safe_fields: dict[str, Any] = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "event": event,
    }
    for key, value in fields.items():
        lowered = key.lower()
        if any(marker in lowered for marker in _SENSITIVE_LOG_MARKERS):
            safe_fields[key] = "[REDACTED]"
            continue
        if isinstance(value, Path):
            safe_fields[key] = str(value)
        elif isinstance(value, str) and "AGE-SECRET-KEY-" in value.upper():
            safe_fields[key] = "[REDACTED]"
        else:
            safe_fields[key] = value
    logger.log(level, json.dumps(safe_fields, separators=(",", ":"), sort_keys=True))


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while True:
            chunk = handle.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def _escape_pgpass_field(value: str) -> str:
    return value.replace("\\", "\\\\").replace(":", "\\:")


def _format_pgpass_line(host: str, port: int, database: str, user: str, password: str) -> str:
    return (
        f"{_escape_pgpass_field(host)}:{port}:{_escape_pgpass_field(database)}:"
        f"{_escape_pgpass_field(user)}:{_escape_pgpass_field(password)}"
    )


def _split_pgpass_fields(line: str) -> list[str]:
    fields: list[str] = []
    current: list[str] = []
    escaped = False
    for ch in line:
        if escaped:
            current.append(ch)
            escaped = False
        elif ch == "\\":
            escaped = True
        elif ch == ":":
            fields.append("".join(current))
            current = []
        else:
            current.append(ch)
    fields.append("".join(current))
    return fields


def _lookup_pgpass_password(
    pgpass_path: Path,
    *,
    host: str,
    port: int,
    database: str,
    user: str,
) -> str | None:
    """Resolve matching pgpass secret for Docker mode without exposing it in CLI args."""
    for raw_line in pgpass_path.read_text(encoding="utf-8").splitlines():
        stripped = raw_line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        parts = _split_pgpass_fields(stripped)
        if len(parts) != 5:
            continue
        p_host, p_port, p_db, p_user, p_pw = parts
        if (
            p_host in {"*", host}
            and p_port in {"*", str(port)}
            and p_db in {"*", database}
            and p_user in {"*", user}
        ):
            return p_pw
    return None


def _validate_age_recipient(recipient: str) -> str:
    cleaned = recipient.strip()
    if not cleaned:
        raise BackupConfigError("age public recipient key is required.")
    if "AGE-SECRET-KEY-" in cleaned.upper():
        raise BackupEncryptionError(
            "Refusing private age identity in recipient slot; supply public recipient key (`age1...`) only."
        )
    if not _AGE_RECIPIENT_RE.fullmatch(cleaned):
        raise BackupEncryptionError("Malformed age public recipient key.")
    if pyrage is not None and not cleaned.startswith("age1pq1"):
        try:
            pyrage.x25519.Recipient.from_str(cleaned)
        except Exception as exc:
            raise BackupEncryptionError("Invalid X25519 age public recipient key.") from exc
    return cleaned


def validate_backup_config(config: BackupConfig) -> None:
    """Enforce fail-closed configuration, role separation, and environment isolation."""
    if config.environment not in _ALLOWED_ENVIRONMENTS:
        raise BackupConfigError(f"Unsupported backup environment: {config.environment!r}")
    if config.tier not in _ALLOWED_TIERS:
        raise BackupConfigError(f"Unsupported backup tier: {config.tier!r}")
    if not config.host or not _SAFE_HOST_RE.fullmatch(config.host):
        raise BackupConfigError(f"Invalid database host: {config.host!r}")
    if config.port < 1 or config.port > 65535:
        raise BackupConfigError(f"Invalid database port: {config.port!r}")
    if not config.database or not _SAFE_DB_NAME_RE.fullmatch(config.database):
        raise BackupConfigError(f"Invalid database name: {config.database!r}")

    lowered_user = config.user.strip().lower()
    if not lowered_user or lowered_user in _FORBIDDEN_BACKUP_ROLES:
        raise BackupConfigError(
            f"Refusing backup role {config.user!r}: backups must use dedicated read-only role 'adx_os_backup'."
        )
    if lowered_user != "adx_os_backup":
        raise BackupConfigError(
            f"Backup role must be 'adx_os_backup' (received {config.user!r})."
        )

    lowered_db = config.database.lower()
    if lowered_db in _SYSTEM_DB_NAMES:
        raise BackupConfigError(
            f"Refusing system database {config.database!r}: backups must target an application or test database."
        )
    if config.environment == "test":
        if lowered_db == "adx_os" or not (
            lowered_db.endswith("_test") or "_test_" in lowered_db
        ):
            raise BackupConfigError(
                f"Test backups must target a disposable *_test DB, refusing {config.database!r}."
            )
    if config.environment in {"development", "test"} and lowered_db == "adx_os":
        raise BackupConfigError(
            "Development/test backups must never target the primary 'adx_os' database."
        )
    if lowered_db == "adx_os" and not config.allow_primary_db:
        raise BackupConfigError(
            "Targeting primary database 'adx_os' requires explicit --allow-primary-db confirmation."
        )

    if config.docker_container is not None:
        if not config.docker_container or not _SAFE_CONTAINER_RE.fullmatch(
            config.docker_container
        ):
            raise BackupConfigError(
                f"Invalid Docker container name: {config.docker_container!r}"
            )

    if config.artifact_name is not None:
        if not config.artifact_name or not _SAFE_ARTIFACT_NAME_RE.fullmatch(
            config.artifact_name
        ):
            raise BackupConfigError(f"Invalid artifact_name: {config.artifact_name!r}")

    has_pgpass = config.pgpass_file is not None
    has_pw = bool(config.password)
    if not has_pgpass and not has_pw:
        raise BackupConfigError(
            "Backup DB credential missing: configure PGPASSFILE or ADX_BACKUP_DB_PASSWORD."
        )
    if config.pgpass_file is not None:
        if not config.pgpass_file.is_file():
            raise BackupConfigError("Configured PGPASSFILE does not exist.")
        if os.name == "posix":
            mode = stat.S_IMODE(config.pgpass_file.stat().st_mode)
            if mode & 0o077:
                raise BackupConfigError(
                    "PGPASSFILE must not have group/other permissions (require chmod 0600)."
                )

    _validate_age_recipient(config.age_recipient)


def _resolve_credential_line(config: BackupConfig) -> str:
    if config.password:
        return _format_pgpass_line(
            config.host, config.port, config.database, config.user, config.password
        )
    assert config.pgpass_file is not None
    pw = _lookup_pgpass_password(
        config.pgpass_file,
        host=config.host,
        port=config.port,
        database=config.database,
        user=config.user,
    )
    if not pw:
        raise BackupConfigError(
            "No matching entry found in PGPASSFILE for target backup host/database/role."
        )
    return _format_pgpass_line(config.host, config.port, config.database, config.user, pw)


def _run_pg_command_host(
    args: list[str],
    *,
    config: BackupConfig,
    tmp_dir: Path,
    stdout_path: Path | None = None,
) -> subprocess.CompletedProcess[bytes]:
    env = os.environ.copy()
    env.pop("PGPASSWORD", None)
    env.pop("ADX_BACKUP_DB_PASSWORD", None)
    if config.pgpass_file is not None:
        env["PGPASSFILE"] = str(config.pgpass_file)
    else:
        pgpass_tmp = tmp_dir / ".pgpass_ephemeral"
        pgpass_tmp.write_text(_resolve_credential_line(config) + "\n", encoding="utf-8")
        try:
            os.chmod(pgpass_tmp, 0o600)
        except OSError:
            pass
        env["PGPASSFILE"] = str(pgpass_tmp)

    if stdout_path is not None:
        with stdout_path.open("wb") as out_handle:
            return subprocess.run(
                args,
                env=env,
                stdout=out_handle,
                stderr=subprocess.PIPE,
                check=False,
            )
    return subprocess.run(
        args,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
    )


def _run_pg_command_docker(
    tool_args: list[str],
    *,
    config: BackupConfig,
    stdout_path: Path | None = None,
) -> subprocess.CompletedProcess[bytes]:
    """Run pg_dump/psql inside a container passing pgpass via stdin (never CLI args or env)."""
    assert config.docker_container is not None
    pgpass_line = _resolve_credential_line(config)
    inner_script = (
        'IFS= read -r pgpass_line || exit 91; '
        'tmp_pg=$(mktemp /tmp/adx_pgpass.XXXXXX) || exit 92; '
        'cleanup() { rm -f "$tmp_pg"; }; '
        'trap cleanup EXIT INT TERM HUP; '
        'chmod 600 "$tmp_pg" || exit 93; '
        'printf "%s\\n" "$pgpass_line" > "$tmp_pg" || exit 94; '
        'export PGPASSFILE="$tmp_pg"; '
        '"$@"; status=$?; '
        'cleanup; '
        'exit "$status"'
    )
    cmd = [
        "docker",
        "exec",
        "-i",
        config.docker_container,
        "sh",
        "-c",
        inner_script,
        "--",
        *tool_args,
    ]
    stdin_bytes = (pgpass_line + "\n").encode("utf-8")
    if stdout_path is not None:
        with stdout_path.open("wb") as out_handle:
            return subprocess.run(
                cmd,
                input=stdin_bytes,
                stdout=out_handle,
                stderr=subprocess.PIPE,
                check=False,
            )
    return subprocess.run(
        cmd,
        input=stdin_bytes,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
    )


def _fetch_alembic_revision(config: BackupConfig, tmp_dir: Path) -> str:
    """Query current Alembic revision strictly as the read-only backup role."""
    sql = "SELECT version_num FROM public.alembic_version LIMIT 1;"
    if config.docker_container is not None:
        tool_args = [
            "psql",
            "-h",
            config.host,
            "-p",
            str(config.port),
            "-U",
            config.user,
            "-d",
            config.database,
            "-tAc",
            sql,
        ]
        proc = _run_pg_command_docker(tool_args, config=config)
    else:
        psql_bin = shutil.which("psql")
        if not psql_bin:
            raise BackupDumpError("`psql` executable not found on PATH.")
        tool_args = [
            psql_bin,
            "-h",
            config.host,
            "-p",
            str(config.port),
            "-U",
            config.user,
            "-d",
            config.database,
            "-tAc",
            sql,
        ]
        proc = _run_pg_command_host(tool_args, config=config, tmp_dir=tmp_dir)

    if proc.returncode != 0:
        if not config.require_alembic:
            return "none"
        raise BackupDumpError(
            "Failed to query public.alembic_version as backup role (check privileges/migration state)."
        )
    rev = proc.stdout.decode("utf-8", errors="replace").strip()
    if not rev:
        if not config.require_alembic:
            return "none"
        raise BackupDumpError("public.alembic_version is empty; refusing unmigrated backup.")
    if not _SAFE_ARTIFACT_NAME_RE.fullmatch(rev):
        raise BackupDumpError("Unexpected characters in alembic_version value.")
    return rev


def _execute_pg_dump(config: BackupConfig, *, tmp_dir: Path, dump_path: Path) -> None:
    """Run `pg_dump -Fc` cleanly into `dump_path` and validate `PGDMP` header."""
    if config.docker_container is not None:
        tool_args = [
            "pg_dump",
            "-h",
            config.host,
            "-p",
            str(config.port),
            "-U",
            config.user,
            "-d",
            config.database,
            "--format=custom",
            "--no-owner",
            "--no-acl",
            "--enable-row-security",
        ]
        proc = _run_pg_command_docker(tool_args, config=config, stdout_path=dump_path)
    else:
        pg_dump_bin = shutil.which("pg_dump")
        if not pg_dump_bin:
            raise BackupDumpError("`pg_dump` executable not found on PATH.")
        tool_args = [
            pg_dump_bin,
            "-h",
            config.host,
            "-p",
            str(config.port),
            "-U",
            config.user,
            "-d",
            config.database,
            "--format=custom",
            "--no-owner",
            "--no-acl",
            "--enable-row-security",
        ]
        proc = _run_pg_command_host(
            tool_args,
            config=config,
            tmp_dir=tmp_dir,
            stdout_path=dump_path,
        )

    if proc.returncode != 0:
        raise BackupDumpError(f"pg_dump exited with non-zero code {proc.returncode}.")
    if not dump_path.is_file():
        raise BackupVerificationError("pg_dump produced no output file.")
    size = dump_path.stat().st_size
    if size <= 5:
        raise BackupVerificationError("pg_dump produced empty output.")
    with dump_path.open("rb") as handle:
        magic = handle.read(5)
    if magic != b"PGDMP":
        raise BackupVerificationError(
            "Dump output failed custom-format PGDMP magic header verification."
        )


def _encrypt_with_age(
    *,
    plaintext_path: Path,
    encrypted_tmp_path: Path,
    recipient: str,
    backend: EncryptionBackend,
) -> str:
    """Encrypt `plaintext_path` using age public-key recipient before output placement."""
    age_cli = shutil.which("age")
    use_cli = backend == "cli" or (backend == "auto" and age_cli is not None)

    if use_cli:
        if age_cli is None:
            raise BackupEncryptionError("`age` CLI requested but executable not found on PATH.")
        proc = subprocess.run(
            [age_cli, "-r", recipient, "-o", str(encrypted_tmp_path), str(plaintext_path)],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            raise BackupEncryptionError(
                f"`age` CLI encryption failed with exit code {proc.returncode}."
            )
        method_label = "age-cli"
    else:
        if pyrage is None:
            raise BackupEncryptionError(
                "Neither `age` CLI nor `pyrage` library is available for age encryption."
            )
        try:
            parsed_recipient = pyrage.x25519.Recipient.from_str(recipient)
            pyrage.encrypt_file(
                str(plaintext_path),
                str(encrypted_tmp_path),
                [parsed_recipient],
            )
        except Exception as exc:
            raise BackupEncryptionError(f"pyrage age encryption failed: {type(exc).__name__}") from exc
        method_label = "age-pyrage"

    if not encrypted_tmp_path.is_file() or encrypted_tmp_path.stat().st_size == 0:
        raise BackupEncryptionError("Encrypted artifact is missing or empty.")
    with encrypted_tmp_path.open("rb") as handle:
        prefix = handle.read(20)
    if prefix.startswith(b"PGDMP") or not prefix.startswith(b"age-encryption.org/"):
        raise BackupEncryptionError("Encrypted output missing valid age file header.")
    return method_label


def _write_exclusive_bytes(target_path: Path, payload: bytes) -> None:
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    fd = os.open(target_path, flags, 0o600)
    try:
        view = memoryview(payload)
        total_written = 0
        while total_written < len(payload):
            total_written += os.write(fd, view[total_written:])
    finally:
        os.close(fd)


def _copy_exclusive_file(src_path: Path, dst_path: Path) -> None:
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    fd = os.open(dst_path, flags, 0o600)
    try:
        with src_path.open("rb") as src:
            while True:
                chunk = src.read(1024 * 1024)
                if not chunk:
                    break
                view = memoryview(chunk)
                written = 0
                while written < len(chunk):
                    written += os.write(fd, view[written:])
    finally:
        os.close(fd)


def create_encrypted_backup(config: BackupConfig) -> BackupResult:
    """Create, verify, and atomically store an encrypted logical PostgreSQL backup."""
    validate_backup_config(config)

    started_at = datetime.now(timezone.utc)
    target_dir = config.output_dir / config.environment / config.tier
    _emit_telemetry(
        logging.INFO,
        "backup.started",
        environment=config.environment,
        tier=config.tier,
        database=config.database,
        backup_role=config.user,
        output_dir=target_dir,
    )

    tmp_root = Path(tempfile.mkdtemp(prefix="adx_os_backup_"))
    try:
        try:
            os.chmod(tmp_root, 0o700)
        except OSError:
            pass

        alembic_rev = _fetch_alembic_revision(config, tmp_root)
        dump_path = tmp_root / "dump.fc"
        enc_tmp_path = tmp_root / "dump.fc.age"

        _execute_pg_dump(config, tmp_dir=tmp_root, dump_path=dump_path)
        plaintext_bytes = dump_path.stat().st_size
        plaintext_sha256 = _sha256_file(dump_path)

        encryption_method = _encrypt_with_age(
            plaintext_path=dump_path,
            encrypted_tmp_path=enc_tmp_path,
            recipient=config.age_recipient,
            backend=config.encrypt_backend,
        )
        encrypted_bytes = enc_tmp_path.stat().st_size
        encrypted_sha256 = _sha256_file(enc_tmp_path)

        if config.artifact_name is not None:
            stem = config.artifact_name
        else:
            utc_stamp = started_at.strftime("%Y%m%dT%H%M%SZ")
            short_id = secrets.token_hex(4)
            stem = (
                f"adx_os_{config.environment}_{config.tier}_"
                f"{utc_stamp}_rev{alembic_rev}_{short_id}"
            )

        target_dir.mkdir(parents=True, exist_ok=True)
        final_enc_path = target_dir / f"{stem}.dump.age"
        final_sha_path = target_dir / f"{stem}.dump.age.sha256"
        final_manifest_path = target_dir / f"{stem}.manifest.json"

        for candidate in (final_enc_path, final_sha_path, final_manifest_path):
            if candidate.exists():
                raise BackupArtifactExistsError(
                    f"Backup artifact already exists (no-overwrite enforced): {candidate}"
                )

        retention_policy = RETENTION_POLICY_CATALOG[config.tier]
        recipient_fingerprint = hashlib.sha256(
            config.age_recipient.strip().encode("utf-8")
        ).hexdigest()[:16]
        manifest: dict[str, Any] = {
            "schema_version": 1,
            "tool_version": TOOL_VERSION,
            "environment": config.environment,
            "tier": config.tier,
            "retention_policy": retention_policy,
            "created_at_utc": started_at.isoformat(),
            "database": config.database,
            "backup_role": config.user,
            "alembic_revision": alembic_rev,
            "dump_format": "postgresql_custom_fc",
            "encryption": encryption_method,
            "recipient_sha256_prefix": recipient_fingerprint,
            "plaintext_bytes": plaintext_bytes,
            "plaintext_sha256": plaintext_sha256,
            "encrypted_filename": final_enc_path.name,
            "encrypted_bytes": encrypted_bytes,
            "encrypted_sha256": encrypted_sha256,
        }

        created_outputs: list[Path] = []
        try:
            _copy_exclusive_file(enc_tmp_path, final_enc_path)
            created_outputs.append(final_enc_path)

            verified_bytes = final_enc_path.stat().st_size
            verified_sha256 = _sha256_file(final_enc_path)
            if verified_bytes != encrypted_bytes or verified_sha256 != encrypted_sha256:
                raise BackupVerificationError(
                    "Post-write SHA-256 verification mismatch on encrypted artifact."
                )

            _write_exclusive_bytes(
                final_sha_path,
                f"{encrypted_sha256}  {final_enc_path.name}\n".encode("utf-8"),
            )
            created_outputs.append(final_sha_path)

            _write_exclusive_bytes(
                final_manifest_path,
                (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode("utf-8"),
            )
            created_outputs.append(final_manifest_path)
        except BaseException:
            for partial in created_outputs:
                try:
                    partial.unlink(missing_ok=True)
                except OSError:
                    pass
            raise

        _emit_telemetry(
            logging.INFO,
            "backup.completed",
            environment=config.environment,
            tier=config.tier,
            database=config.database,
            alembic_revision=alembic_rev,
            encrypted_bytes=encrypted_bytes,
            encrypted_sha256=encrypted_sha256,
            encrypted_path=final_enc_path,
        )
        return BackupResult(
            environment=config.environment,
            tier=config.tier,
            database=config.database,
            backup_role=config.user,
            alembic_revision=alembic_rev,
            encrypted_path=final_enc_path,
            checksum_path=final_sha_path,
            manifest_path=final_manifest_path,
            plaintext_bytes=plaintext_bytes,
            plaintext_sha256=plaintext_sha256,
            encrypted_bytes=encrypted_bytes,
            encrypted_sha256=encrypted_sha256,
            manifest=manifest,
        )
    except BaseException as exc:
        _emit_telemetry(
            logging.ERROR,
            "backup.failed",
            environment=config.environment,
            tier=config.tier,
            database=config.database,
            error_type=type(exc).__name__,
        )
        raise
    finally:
        shutil.rmtree(tmp_root, ignore_errors=True)


def _build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="ADX OS encrypted PostgreSQL logical backup runner (pg_dump -Fc + age).",
    )
    parser.add_argument(
        "--environment",
        choices=sorted(_ALLOWED_ENVIRONMENTS),
        default=os.environ.get("ADX_BACKUP_ENV"),
        required=os.environ.get("ADX_BACKUP_ENV") is None,
        help="Target environment directory & safety guard scope.",
    )
    parser.add_argument(
        "--tier",
        choices=sorted(_ALLOWED_TIERS),
        default=os.environ.get("ADX_BACKUP_TIER", "daily"),
        help="Backup retention tier.",
    )
    parser.add_argument(
        "--host",
        default=os.environ.get("ADX_BACKUP_DB_HOST", "127.0.0.1"),
        help="PostgreSQL host.",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get("ADX_BACKUP_DB_PORT", "5432")),
        help="PostgreSQL port.",
    )
    parser.add_argument(
        "--database",
        default=os.environ.get("ADX_BACKUP_DB_NAME"),
        required=not bool(os.environ.get("ADX_BACKUP_DB_NAME")),
        help="Target database name.",
    )
    parser.add_argument(
        "--user",
        default=os.environ.get("ADX_BACKUP_DB_USER", "adx_os_backup"),
        help="Dedicated read-only backup role (must be adx_os_backup).",
    )
    parser.add_argument(
        "--pgpass-file",
        default=os.environ.get("PGPASSFILE") or None,
        help="Path to 0600 .pgpass file (preferred over env password).",
    )
    parser.add_argument(
        "--docker-container",
        default=os.environ.get("ADX_BACKUP_DOCKER_CONTAINER") or None,
        help="Optional Docker container name running PostgreSQL client tools.",
    )
    parser.add_argument(
        "--age-recipient",
        default=os.environ.get("ADX_BACKUP_AGE_RECIPIENT"),
        required=not bool(os.environ.get("ADX_BACKUP_AGE_RECIPIENT")),
        help="age public recipient key (`age1...`). Never pass private identities.",
    )
    parser.add_argument(
        "--output-dir",
        default=os.environ.get("ADX_BACKUP_OUTPUT_DIR", "./backups"),
        help="Root output directory; writes into <output-dir>/<environment>/<tier>/.",
    )
    parser.add_argument(
        "--encrypt-backend",
        choices=("auto", "cli", "pyrage"),
        default="auto",
        help="age encryption backend selection.",
    )
    parser.add_argument(
        "--allow-primary-db",
        action="store_true",
        default=False,
        help="Explicit safeguard confirmation required when targeting primary adx_os in staging/production.",
    )
    return parser


def _handle_termination_signal(signum: int, _frame: Any) -> None:
    raise SystemExit(128 + signum)


def main(argv: list[str] | None = None) -> int:
    parser = _build_arg_parser()
    args = parser.parse_args(argv)
    config = BackupConfig(
        environment=args.environment,
        tier=args.tier,
        host=args.host,
        port=args.port,
        database=args.database,
        user=args.user,
        pgpass_file=Path(args.pgpass_file) if args.pgpass_file else None,
        password=os.environ.get("ADX_BACKUP_DB_PASSWORD") or None,
        docker_container=args.docker_container,
        age_recipient=args.age_recipient,
        output_dir=Path(args.output_dir),
        encrypt_backend=args.encrypt_backend,
        allow_primary_db=args.allow_primary_db,
    )
    prev_handlers: dict[int, Any] = {}
    for sig_name in ("SIGTERM", "SIGHUP"):
        sig = getattr(signal, sig_name, None)
        if sig is not None:
            try:
                prev_handlers[sig] = signal.signal(sig, _handle_termination_signal)
            except (OSError, ValueError):
                pass
    try:
        result = create_encrypted_backup(config)
    except BackupError as exc:
        print(f"BACKUP_FAILED: {exc}", file=sys.stderr)
        return 1
    finally:
        for sig, prev in prev_handlers.items():
            try:
                signal.signal(sig, prev)
            except (OSError, ValueError):
                pass

    print(
        json.dumps(
            {
                "status": "ok",
                "encrypted_path": str(result.encrypted_path),
                "checksum_path": str(result.checksum_path),
                "manifest_path": str(result.manifest_path),
                "encrypted_sha256": result.encrypted_sha256,
                "alembic_revision": result.alembic_revision,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
