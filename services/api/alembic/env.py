"""Alembic asynchronous migration environment for ADX OS."""

import asyncio
import json
import os
import ssl
import stat
import subprocess
import sys
from logging.config import fileConfig
from pathlib import Path

from alembic import context
from sqlalchemy import URL, pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config, create_async_engine

# Ensure services/api is importable when Alembic runs from any directory
API_ROOT = Path(__file__).resolve().parents[1]
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

import app.models  # noqa: F401
from app.core.config import get_settings  # noqa: E402
from app.db.base import Base  # noqa: E402

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _resolve_database_url() -> str:
    """Resolve DATABASE_URL from pydantic-settings or Alembic config."""
    settings = get_settings()
    if settings.DATABASE_URL:
        config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)
        return settings.DATABASE_URL

    configured_url = config.get_main_option("sqlalchemy.url")
    if configured_url:
        return configured_url

    raise RuntimeError(
        "DATABASE_URL is not configured. Set DATABASE_URL in the environment or .env before running Alembic migrations."
    )


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = _resolve_database_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        compare_type=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    """Execute migrations synchronously over an async connection."""
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


_CREDENTIAL_FILE_ENV = "ADX_ALEMBIC_CREDENTIAL_FILE"
_FILE_ATTRIBUTE_REPARSE_POINT = 0x0400
_WINDOWS_DISALLOWED_ACL_PRINCIPALS = frozenset(
    {
        "everyone",
        "builtin\\users",
        "users",
        "nt authority\\authenticated users",
        "authenticated users",
        "domain users",
        "builtin\\guests",
        "guests",
        "nt authority\\network",
    }
)
_WINDOWS_ALLOWED_SYSTEM_PRINCIPALS = frozenset(
    {
        "nt authority\\system",
        "builtin\\administrators",
        "owner rights",
    }
)


def _verify_windows_credential_acl(cred_path: Path) -> None:
    """Verify Windows NTFS DACL grants access only to owner/SYSTEM/Administrators."""
    proc = subprocess.run(
        ["icacls", str(cred_path)],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            "Windows NTFS ACL verification (`icacls`) failed on ADX_ALEMBIC_CREDENTIAL_FILE."
        )

    allowed = set(_WINDOWS_ALLOWED_SYSTEM_PRINCIPALS)
    username = (os.environ.get("USERNAME") or "").strip().lower()
    domain = (os.environ.get("USERDOMAIN") or "").strip().lower()
    if username:
        allowed.add(username)
        if domain:
            allowed.add(f"{domain}\\{username}")

    path_str = str(cred_path)
    parsed_aces = 0
    for raw_line in proc.stdout.splitlines():
        line = raw_line.rstrip()
        if not line or line.lower().startswith("successfully processed"):
            continue
        if line.startswith(path_str):
            line = line[len(path_str) :]
        cleaned = line.strip()
        if not cleaned or ":" not in cleaned:
            continue
        principal_raw, _perms = cleaned.split(":", 1)
        principal = principal_raw.strip().lower()
        if not principal:
            continue
        parsed_aces += 1
        if principal in _WINDOWS_DISALLOWED_ACL_PRINCIPALS or principal not in allowed:
            raise RuntimeError(
                f"Insecure Windows NTFS ACL on ADX_ALEMBIC_CREDENTIAL_FILE: unauthorized principal {principal_raw.strip()!r}."
            )
    if parsed_aces == 0:
        raise RuntimeError(
            "Unable to parse Windows NTFS ACLs for ADX_ALEMBIC_CREDENTIAL_FILE; failing closed."
        )


def _read_verified_credential_payload(raw_path: str) -> dict[str, object]:
    """Read credential JSON safely using symlink rejection, O_NOFOLLOW, and descriptor checks."""
    cleaned = raw_path.strip()
    if not cleaned:
        raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE cannot be empty.")

    cred_path = Path(cleaned)
    try:
        lst = os.lstat(cred_path)
    except OSError as exc:
        raise RuntimeError("Configured ADX_ALEMBIC_CREDENTIAL_FILE does not exist.") from exc

    if stat.S_ISLNK(lst.st_mode):
        raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE must not be a symbolic link.")
    if os.name == "nt" and (getattr(lst, "st_file_attributes", 0) & _FILE_ATTRIBUTE_REPARSE_POINT):
        raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE must not be a reparse point or symlink.")
    if not stat.S_ISREG(lst.st_mode):
        raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE must be a regular file.")

    open_flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
    try:
        fd = os.open(cred_path, open_flags)
    except OSError as exc:
        raise RuntimeError("Unable to open ADX_ALEMBIC_CREDENTIAL_FILE safely.") from exc

    try:
        fst = os.fstat(fd)
        if not stat.S_ISREG(fst.st_mode):
            raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE must be a regular file.")
        if fst.st_dev != lst.st_dev or fst.st_ino != lst.st_ino:
            raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE changed during verification (TOCTOU).")

        if os.name == "posix":
            mode = stat.S_IMODE(fst.st_mode)
            if mode & 0o077:
                raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE must have owner-only permissions (0600).")
            getuid = getattr(os, "getuid", None)
            if getuid is not None and fst.st_uid != getuid():
                raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE is owned by an unexpected user.")
        elif os.name == "nt":
            _verify_windows_credential_acl(cred_path)
            post_st = os.stat(cred_path)
            if post_st.st_dev != fst.st_dev or post_st.st_ino != fst.st_ino:
                raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE changed during Windows ACL check (TOCTOU).")
        else:
            raise RuntimeError(
                f"Unsupported operating system {os.name!r} for ADX_ALEMBIC_CREDENTIAL_FILE verification."
            )

        with os.fdopen(fd, "rb") as handle:
            fd = -1
            raw_bytes = handle.read()
    finally:
        if fd >= 0:
            try:
                os.close(fd)
            except OSError:
                pass

    payload = json.loads(raw_bytes.decode("utf-8"))
    if not isinstance(payload, dict):
        raise RuntimeError("ADX_ALEMBIC_CREDENTIAL_FILE must contain a JSON object.")
    return payload


def _build_engine_from_credential_file(raw_path: str):
    """Build an async SQLAlchemy engine from a restricted ephemeral credential file."""
    payload = _read_verified_credential_payload(raw_path)

    sa_url = URL.create(
        drivername=str(payload["drivername"]),
        username=str(payload["username"]),
        password=str(payload["password"]),
        host=str(payload["host"]),
        port=int(payload["port"]),
        database=str(payload["database"]),
    )

    connect_args: dict[str, object] = {}
    ssl_mode = payload.get("ssl_mode")
    ssl_root_cert = payload.get("ssl_root_cert")
    if ssl_mode == "disable":
        connect_args["ssl"] = False
    elif ssl_mode in {"require", "verify-ca", "verify-full"}:
        if ssl_mode in {"verify-ca", "verify-full"}:
            ctx = ssl.create_default_context(
                cafile=str(ssl_root_cert) if ssl_root_cert else None
            )
            ctx.check_hostname = ssl_mode == "verify-full"
        else:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
        connect_args["ssl"] = ctx

    return create_async_engine(sa_url, poolclass=pool.NullPool, connect_args=connect_args)


async def run_async_migrations() -> None:
    """Create an async engine and run migrations."""
    cred_file_path = os.environ.get(_CREDENTIAL_FILE_ENV)
    if cred_file_path:
        connectable = _build_engine_from_credential_file(cred_file_path)
    else:
        _resolve_database_url()
        connectable = async_engine_from_config(
            config.get_section(config.config_ini_section, {}),
            prefix="sqlalchemy.",
            poolclass=pool.NullPool,
        )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
