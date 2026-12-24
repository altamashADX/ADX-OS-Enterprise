"""Asynchronous SQLAlchemy engine, session factory, RLS tenant binding, and FastAPI dependency."""

from __future__ import annotations

import uuid
from collections.abc import AsyncIterator

from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import Session

from app.core.config import get_settings

_engine: AsyncEngine | None = None
_session_factory: async_sessionmaker[AsyncSession] | None = None


@event.listens_for(Session, "after_begin")
def _apply_pg_rls_context(session: Session, transaction: object, connection: object) -> None:
    """Bind transaction-local PostgreSQL RLS GUCs on every transaction start.

    Because `set_config(..., is_local=true)` expires automatically on COMMIT/ROLLBACK,
    pooled connections never leak tenant or user context across requests, while
    post-commit `db.refresh()` or multi-step statements retain their bound context.
    """
    org_id = session.info.get("organisation_id")
    user_id = session.info.get("user_id")
    if org_id is not None:
        connection.execute(  # type: ignore[attr-defined]
            text("SELECT set_config('app.organisation_id', :org_id, true)"),
            {"org_id": str(org_id)},
        )
    if user_id is not None:
        connection.execute(  # type: ignore[attr-defined]
            text("SELECT set_config('app.user_id', :user_id, true)"),
            {"user_id": str(user_id)},
        )


async def set_db_tenant_context(
    session: AsyncSession,
    organisation_id: uuid.UUID,
) -> None:
    """Bind active organisation UUID onto both session.info and current PG transaction."""
    org_str = str(organisation_id)
    info = getattr(session, "info", None)
    if isinstance(info, dict):
        info["organisation_id"] = org_str
    in_tx = getattr(session, "in_transaction", None)
    if callable(in_tx) and in_tx():
        await session.execute(
            text("SELECT set_config('app.organisation_id', :org_id, true)"),
            {"org_id": org_str},
        )


async def set_db_user_context(
    session: AsyncSession,
    user_id: uuid.UUID,
) -> None:
    """Bind authenticated user UUID onto session.info and current PG transaction."""
    user_str = str(user_id)
    info = getattr(session, "info", None)
    if isinstance(info, dict):
        info["user_id"] = user_str
    in_tx = getattr(session, "in_transaction", None)
    if callable(in_tx) and in_tx():
        await session.execute(
            text("SELECT set_config('app.user_id', :user_id, true)"),
            {"user_id": user_str},
        )


def clear_db_tenant_context(session: AsyncSession) -> None:
    """Clear bound RLS context keys from session.info."""
    info = getattr(session, "info", None)
    if isinstance(info, dict):
        info.pop("organisation_id", None)
        info.pop("user_id", None)


def get_async_engine() -> AsyncEngine:
    """Create and cache the async SQLAlchemy engine lazily from settings."""
    global _engine
    if _engine is not None:
        return _engine

    settings = get_settings()
    if not settings.DATABASE_URL:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set DATABASE_URL in the environment before opening a database session."
        )

    _engine = create_async_engine(
        settings.DATABASE_URL,
        echo=settings.DB_ECHO,
        pool_pre_ping=settings.DB_POOL_PRE_PING,
        pool_size=settings.DB_POOL_SIZE,
        max_overflow=settings.DB_MAX_OVERFLOW,
    )
    return _engine


def get_session_factory() -> async_sessionmaker[AsyncSession]:
    """Return a cached async_sessionmaker bound to the async engine."""
    global _session_factory
    if _session_factory is not None:
        return _session_factory

    _session_factory = async_sessionmaker(
        bind=get_async_engine(),
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )
    return _session_factory


async def get_db_session() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency yielding a scoped AsyncSession with safe cleanup."""
    session_factory = get_session_factory()
    async with session_factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        finally:
            clear_db_tenant_context(session)
            await session.close()


async def dispose_engine() -> None:
    """Dispose the cached async engine and reset session factory state."""
    global _engine, _session_factory
    if _engine is not None:
        await _engine.dispose()
        _engine = None
        _session_factory = None
