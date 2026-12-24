"""Idempotent foundation seeding runner for ADX OS v0.3."""

from __future__ import annotations

import asyncio
from dataclasses import asdict, dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.seed.catalog import (
    BASELINE_DEPARTMENTS,
    BASELINE_ROLES,
    GLOBAL_PERMISSIONS,
    INITIAL_ORGANISATION,
)
from app.db.session import dispose_engine, get_session_factory, set_db_tenant_context
from app.models.organisation import Department, Organisation
from app.models.rbac import Permission, Role, RolePermission
from app.repositories.audit_log import AuditLogRepository


@dataclass(slots=True)
class EntitySeedCounts:
    organisations: int = 0
    departments: int = 0
    roles: int = 0
    permissions: int = 0
    role_permissions: int = 0


@dataclass(slots=True)
class SeedReport:
    organisation_code: str
    created: EntitySeedCounts
    skipped_existing: EntitySeedCounts
    audit_log_id: str

    def total_created(self) -> int:
        return (
            self.created.organisations
            + self.created.departments
            + self.created.roles
            + self.created.permissions
            + self.created.role_permissions
        )


async def _ensure_initial_organisation(
    session: AsyncSession,
    created: EntitySeedCounts,
    skipped: EntitySeedCounts,
) -> Organisation:
    stmt = select(Organisation).where(Organisation.code == INITIAL_ORGANISATION.code)
    existing = (await session.execute(stmt)).scalar_one_or_none()
    if existing is not None:
        skipped.organisations += 1
        return existing

    org = Organisation(
        code=INITIAL_ORGANISATION.code,
        name=INITIAL_ORGANISATION.name,
        slug=INITIAL_ORGANISATION.slug,
        is_active=True,
        settings=dict(INITIAL_ORGANISATION.settings),
    )
    session.add(org)
    await session.flush()
    created.organisations += 1
    return org


async def _ensure_departments(
    session: AsyncSession,
    org: Organisation,
    created: EntitySeedCounts,
    skipped: EntitySeedCounts,
) -> None:
    existing_codes = set(
        (
            await session.execute(
                select(Department.code).where(Department.organisation_id == org.id)
            )
        )
        .scalars()
        .all()
    )

    for dept in BASELINE_DEPARTMENTS:
        if dept.code in existing_codes:
            skipped.departments += 1
            continue
        session.add(
            Department(
                organisation_id=org.id,
                code=dept.code,
                name=dept.name,
                is_active=True,
            )
        )
        created.departments += 1

    await session.flush()


async def _ensure_roles(
    session: AsyncSession,
    org: Organisation,
    created: EntitySeedCounts,
    skipped: EntitySeedCounts,
) -> dict[str, Role]:
    existing_roles = (
        (await session.execute(select(Role).where(Role.organisation_id == org.id)))
        .scalars()
        .all()
    )
    roles_by_code: dict[str, Role] = {role.code: role for role in existing_roles}

    for role_seed in BASELINE_ROLES:
        if role_seed.code in roles_by_code:
            skipped.roles += 1
            continue
        role = Role(
            organisation_id=org.id,
            code=role_seed.code,
            name=role_seed.name,
            description=role_seed.description,
            is_system=role_seed.is_system,
            is_active=True,
        )
        session.add(role)
        roles_by_code[role.code] = role
        created.roles += 1

    await session.flush()
    return roles_by_code


async def _ensure_global_permissions(
    session: AsyncSession,
    created: EntitySeedCounts,
    skipped: EntitySeedCounts,
) -> list[Permission]:
    existing_perms = (await session.execute(select(Permission))).scalars().all()
    perms_by_code: dict[str, Permission] = {perm.code: perm for perm in existing_perms}

    for perm_seed in GLOBAL_PERMISSIONS:
        if perm_seed.code in perms_by_code:
            skipped.permissions += 1
            continue
        perm = Permission(
            code=perm_seed.code,
            module=perm_seed.module,
            resource=perm_seed.resource,
            action=perm_seed.action,
            description=perm_seed.description,
        )
        session.add(perm)
        perms_by_code[perm.code] = perm
        created.permissions += 1

    await session.flush()
    return [perms_by_code[seed.code] for seed in GLOBAL_PERMISSIONS]


async def _ensure_owner_role_permissions(
    session: AsyncSession,
    org: Organisation,
    owner_role: Role,
    permissions: list[Permission],
    created: EntitySeedCounts,
    skipped: EntitySeedCounts,
) -> None:
    existing_perm_ids = set(
        (
            await session.execute(
                select(RolePermission.permission_id).where(
                    RolePermission.organisation_id == org.id,
                    RolePermission.role_id == owner_role.id,
                )
            )
        )
        .scalars()
        .all()
    )

    for perm in permissions:
        if perm.id in existing_perm_ids:
            skipped.role_permissions += 1
            continue
        session.add(
            RolePermission(
                organisation_id=org.id,
                role_id=owner_role.id,
                permission_id=perm.id,
            )
        )
        created.role_permissions += 1

    await session.flush()


async def seed_foundation(session: AsyncSession) -> SeedReport:
    """Idempotently seed ADG organisation, departments, roles, and global permissions.

    Preserves any manually modified existing records and records a system audit event.
    """
    created = EntitySeedCounts()
    skipped = EntitySeedCounts()

    org = await _ensure_initial_organisation(session, created, skipped)
    await set_db_tenant_context(session, org.id)
    await _ensure_departments(session, org, created, skipped)
    roles_by_code = await _ensure_roles(session, org, created, skipped)
    permissions = await _ensure_global_permissions(session, created, skipped)

    owner_role = roles_by_code["OWNER_DIRECTOR"]
    await _ensure_owner_role_permissions(
        session,
        org,
        owner_role,
        permissions,
        created,
        skipped,
    )

    audit_entry = await AuditLogRepository.record_event(
        session,
        organisation_id=org.id,
        actor_type="system",
        actor_membership_id=None,
        action="seed.foundation.executed",
        entity_type="organisation",
        entity_id=str(org.id),
        metadata={
            "organisation_code": org.code,
            "created": asdict(created),
            "skipped_existing": asdict(skipped),
        },
    )

    return SeedReport(
        organisation_code=org.code,
        created=created,
        skipped_existing=skipped,
        audit_log_id=str(audit_entry.id),
    )


async def run_foundation_seed() -> SeedReport:
    """Open a transactional async session and execute foundation seeding."""
    session_factory = get_session_factory()
    async with session_factory() as session:
        async with session.begin():
            return await seed_foundation(session)


def main() -> None:
    """CLI entrypoint for executing foundation seed."""

    async def _runner() -> None:
        try:
            report = await run_foundation_seed()
            print("FOUNDATION_SEED_OK")
            print("ORGANISATION:", report.organisation_code)
            print("CREATED:", asdict(report.created))
            print("SKIPPED_EXISTING:", asdict(report.skipped_existing))
            print("AUDIT_LOG_ID:", report.audit_log_id)
        finally:
            await dispose_engine()

    asyncio.run(_runner())


if __name__ == "__main__":
    main()
