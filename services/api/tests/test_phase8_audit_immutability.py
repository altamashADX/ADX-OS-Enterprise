"""Phase 8.1 PostgreSQL tests for audit_logs immutability trigger and runtime role grants.

Uses an isolated, disposable PostgreSQL test database (never touching the primary
development or production database) with full collision and failure-cleanup safeguards.
"""

from __future__ import annotations

import asyncio
import re
from collections.abc import Iterator
from pathlib import Path

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.core.config import get_settings
from app.db.session import dispose_engine, get_async_engine, get_session_factory, set_db_tenant_context
from app.models.organisation import Organisation
from app.repositories.audit_log import AuditLogRepository
from tests.disposable_db import (
    get_baseline_primary_url,
    managed_disposable_database,
    run_alembic_on_disposable_db,
)

_ROLES_SQL_PATH = (
    Path(__file__).resolve().parents[3]
    / "infrastructure"
    / "docker"
    / "postgres-init-roles.sql"
)


def _strip_sql_comments(sql_text: str) -> str:
    """Remove block (/* ... */) and line (-- ...) comments for static SQL verification."""
    no_block = re.sub(r"/\*.*?\*/", "", sql_text, flags=re.DOTALL)
    return "\n".join(re.sub(r"--.*$", "", line) for line in no_block.splitlines())


def _extract_db_local_grants_sql(sql_text: str) -> str:
    """Return only DB-local REVOKE/GRANT DDL, excluding cluster-wide CREATE/ALTER ROLE."""
    marker = "END\n$$;"
    alt_marker = "END\r\n$$;"
    idx = sql_text.find(marker)
    if idx != -1:
        return sql_text[idx + len(marker) :]
    idx = sql_text.find(alt_marker)
    if idx != -1:
        return sql_text[idx + len(alt_marker) :]
    raise RuntimeError("Could not locate end of cluster-level DO $$ role block in SQL file.")


async def _apply_db_local_grants(_test_db_url: str) -> None:
    """Apply only disposable-DB table/schema grants without altering cluster-wide pg_roles."""
    db_local_sql = _extract_db_local_grants_sql(_ROLES_SQL_PATH.read_text(encoding="utf-8"))
    engine = get_async_engine()
    async with engine.begin() as conn:
        raw = await conn.get_raw_connection()
        await raw.driver_connection.execute(db_local_sql)


@pytest.fixture(scope="module")
def phase8_disposable_db() -> Iterator[str]:
    with managed_disposable_database(
        "phase8",
        seed=True,
        post_seed=_apply_db_local_grants,
    ) as test_db_url:
        yield test_db_url


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def phase8_env(phase8_disposable_db: str, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("DATABASE_URL", phase8_disposable_db)
    get_settings.cache_clear()
    await dispose_engine()
    try:
        yield phase8_disposable_db
    finally:
        await dispose_engine()
        get_settings.cache_clear()


@pytest.mark.anyio
async def test_audit_logs_rejects_update_and_delete_while_preserving_insert(phase8_env) -> None:
    session_factory = get_session_factory()

    # 1. Verify foundation seed audit record exists and a new audit entry can be inserted
    async with session_factory() as db:
        adg = (
            await db.execute(select(Organisation).where(Organisation.code == "ADG"))
        ).scalar_one()
        initial_count = int(
            (await db.execute(text("SELECT count(*) FROM audit_logs"))).scalar_one()
        )
        assert initial_count >= 1

        new_entry = await AuditLogRepository.record_event(
            db,
            organisation_id=adg.id,
            actor_type="system",
            actor_membership_id=None,
            action="phase8.immutability.probe",
            entity_type="organisation",
            entity_id=str(adg.id),
            metadata={"probe": True},
        )
        await db.commit()
        new_id = new_entry.id

    # 2. Attempt UPDATE -> rejected by trg_audit_logs_prevent_mutation, row preserved intact
    async with session_factory() as db:
        with pytest.raises(DBAPIError) as exc_info:
            await db.execute(
                text("UPDATE audit_logs SET action = 'tampered' WHERE id = :id"),
                {"id": new_id},
            )
            await db.commit()
        assert "append-only" in str(exc_info.value).lower()
        await db.rollback()

    # 3. Attempt DELETE -> rejected by trg_audit_logs_prevent_mutation, all rows preserved intact
    async with session_factory() as db:
        with pytest.raises(DBAPIError) as exc_info:
            await db.execute(
                text("DELETE FROM audit_logs WHERE id = :id"),
                {"id": new_id},
            )
            await db.commit()
        assert "append-only" in str(exc_info.value).lower()
        await db.rollback()

    # 4. Confirm original and inserted records remain completely intact
    async with session_factory() as db:
        row_action = (
            await db.execute(
                text("SELECT action FROM audit_logs WHERE id = :id"),
                {"id": new_id},
            )
        ).scalar_one()
        assert row_action == "phase8.immutability.probe"
        final_count = int(
            (await db.execute(text("SELECT count(*) FROM audit_logs"))).scalar_one()
        )
        assert final_count == initial_count + 1


@pytest.mark.anyio
async def test_migration_004_downgrade_removes_and_upgrade_reinstates_trigger(phase8_env) -> None:
    api_root = str(Path(__file__).resolve().parents[1])
    session_factory = get_session_factory()

    # Verify trigger & function exist at head (004)
    async with session_factory() as db:
        trig_cnt = int(
            (
                await db.execute(
                    text(
                        "SELECT count(*) FROM pg_trigger "
                        "WHERE tgname = 'trg_audit_logs_prevent_mutation' AND NOT tgisinternal"
                    )
                )
            ).scalar_one()
        )
        fn_cnt = int(
            (
                await db.execute(
                    text("SELECT count(*) FROM pg_proc WHERE proname = 'prevent_audit_log_mutation'")
                )
            ).scalar_one()
        )
        assert trig_cnt == 1
        assert fn_cnt == 1

    await dispose_engine()

    # Downgrade to 003 on the disposable DB -> trigger & function removed cleanly
    baseline_url = get_baseline_primary_url()
    await asyncio.to_thread(
        run_alembic_on_disposable_db,
        "downgrade",
        "003",
        test_db_url=phase8_env,
        primary_url=baseline_url,
        api_root=api_root,
    )
    async with session_factory() as db:
        trig_cnt_down = int(
            (
                await db.execute(
                    text(
                        "SELECT count(*) FROM pg_trigger "
                        "WHERE tgname = 'trg_audit_logs_prevent_mutation' AND NOT tgisinternal"
                    )
                )
            ).scalar_one()
        )
        fn_cnt_down = int(
            (
                await db.execute(
                    text("SELECT count(*) FROM pg_proc WHERE proname = 'prevent_audit_log_mutation'")
                )
            ).scalar_one()
        )
        assert trig_cnt_down == 0
        assert fn_cnt_down == 0

    await dispose_engine()

    # Upgrade back to head (004) -> protection reinstated
    await asyncio.to_thread(
        run_alembic_on_disposable_db,
        "upgrade",
        "head",
        test_db_url=phase8_env,
        primary_url=baseline_url,
        api_root=api_root,
    )
    async with session_factory() as db:
        trig_cnt_up = int(
            (
                await db.execute(
                    text(
                        "SELECT count(*) FROM pg_trigger "
                        "WHERE tgname = 'trg_audit_logs_prevent_mutation' AND NOT tgisinternal"
                    )
                )
            ).scalar_one()
        )
        assert trig_cnt_up == 1

        with pytest.raises(DBAPIError) as exc_info:
            await db.execute(text("DELETE FROM audit_logs"))
        assert "append-only" in str(exc_info.value).lower()
        await db.rollback()


@pytest.mark.anyio
async def test_least_privilege_runtime_role_attributes_and_grants(phase8_env) -> None:
    sql_text = _ROLES_SQL_PATH.read_text(encoding="utf-8")
    non_comment_sql = _strip_sql_comments(sql_text)
    upper_sql = non_comment_sql.upper()
    # Provisioning SQL must never contain credentials or password clauses
    assert "PASSWORD" not in upper_sql
    for required_attr in (
        "NOSUPERUSER",
        "NOCREATEDB",
        "NOCREATEROLE",
        "NOINHERIT",
        "NOREPLICATION",
        "NOBYPASSRLS",
    ):
        assert required_attr in upper_sql
    assert "GRANT SELECT, INSERT ON TABLE PUBLIC.AUDIT_LOGS TO ADX_OS_APP" in upper_sql

    session_factory = get_session_factory()
    async with session_factory() as db:
        role_row = (
            await db.execute(
                text(
                    "SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, "
                    "rolinherit, rolreplication, rolbypassrls "
                    "FROM pg_roles WHERE rolname = 'adx_os_app'"
                )
            )
        ).one()
        assert tuple(role_row) == (True, False, False, False, False, False, False)

        adg_id = (
            await db.execute(select(Organisation.id).where(Organisation.code == "ADG"))
        ).scalar_one()

        # Assume adx_os_app inside transaction to verify runtime least-privilege enforcement
        await db.execute(text("SET LOCAL ROLE adx_os_app"))
        await set_db_tenant_context(db, adg_id)

        # Allowed: SELECT/INSERT on audit_logs and SELECT ... FOR UPDATE on organisations
        locked_org = (
            await db.execute(
                text("SELECT id FROM organisations WHERE id = :id FOR UPDATE"),
                {"id": adg_id},
            )
        ).scalar_one()
        assert locked_org == adg_id

        audit_row = await AuditLogRepository.record_event(
            db,
            organisation_id=adg_id,
            actor_type="system",
            actor_membership_id=None,
            action="phase8.runtime_role.probe",
            entity_type="organisation",
            entity_id=str(adg_id),
            metadata={"role": "adx_os_app"},
        )
        assert audit_row.id is not None

        # Prohibited: UPDATE audit_logs
        sp1 = await db.begin_nested()
        with pytest.raises(DBAPIError):
            await db.execute(
                text("UPDATE audit_logs SET action = 'tampered' WHERE id = :id"),
                {"id": audit_row.id},
            )
        await sp1.rollback()

        # Prohibited: DELETE audit_logs
        sp2 = await db.begin_nested()
        with pytest.raises(DBAPIError):
            await db.execute(
                text("DELETE FROM audit_logs WHERE id = :id"),
                {"id": audit_row.id},
            )
        await sp2.rollback()

        # Prohibited: DELETE users (no DELETE grant on users)
        sp3 = await db.begin_nested()
        with pytest.raises(DBAPIError):
            await db.execute(text("DELETE FROM users"))
        await sp3.rollback()

        # Prohibited: DDL in schema public
        sp4 = await db.begin_nested()
        with pytest.raises(DBAPIError):
            await db.execute(text("CREATE TABLE public.should_fail (id int)"))
        await sp4.rollback()

        await db.rollback()
