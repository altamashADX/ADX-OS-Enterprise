"""CLI tool for provisioning an isolated multi-tenant client organisation and Owner invite."""

from __future__ import annotations

import argparse
import asyncio
import sys

from app.core.config import get_settings
from app.db.session import dispose_engine, get_session_factory
from app.services.org_provisioning import (
    OrganisationProvisioningError,
    provision_client_organisation,
)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Provision a new ADX OS client organisation with baseline RBAC, starter catalogs, and Owner invite.",
    )
    parser.add_argument("--code", required=True, help="Uppercase organisation code (2-24 chars, e.g. ACME).")
    parser.add_argument("--name", required=True, help="Organisation display name.")
    parser.add_argument("--slug", default=None, help="Optional URL slug (defaults to lowercased code).")
    parser.add_argument("--owner-email", required=True, help="Initial Owner/Director email address.")
    parser.add_argument("--owner-name", required=True, help="Initial Owner/Director full name.")
    parser.add_argument(
        "--skip-starter-catalogs",
        action="store_true",
        help="Do not seed starter rate library & automation rules.",
    )
    return parser


async def _run(args: argparse.Namespace) -> int:
    settings = get_settings()
    factory = get_session_factory()
    try:
        async with factory() as db:
            result = await provision_client_organisation(
                db,
                org_code=args.code,
                org_name=args.name,
                org_slug=args.slug,
                owner_email=args.owner_email,
                owner_full_name=args.owner_name,
                settings=settings,
                initialize_starter=not args.skip_starter_catalogs,
            )
    except OrganisationProvisioningError as exc:
        print(f"PROVISION_ERROR: {exc}", file=sys.stderr)
        return 1
    finally:
        await dispose_engine()

    print("ORGANISATION_PROVISIONED_OK")
    print(f"ORGANISATION_ID={result.organisation_id}")
    print(f"ORGANISATION_CODE={result.organisation_code}")
    print(f"ORGANISATION_SLUG={result.organisation_slug}")
    print(f"OWNER_MEMBERSHIP_ID={result.owner_membership_id}")
    print(f"OWNER_EMPLOYEE_CODE={result.employee_code}")
    print(f"DEPARTMENTS_CREATED={result.departments_created}")
    print(f"ROLES_CREATED={result.roles_created}")
    print(f"PERMISSIONS_MAPPED={result.permissions_mapped}")
    print(f"EMAIL_DISPATCHED={result.email_dispatched}")
    print(f"ACTIVATION_PATH={result.activation_path}")
    print(f"EXPIRES_AT={result.expires_at.isoformat()}")
    return 0


def main() -> None:
    parser = _build_parser()
    args = parser.parse_args()
    raise SystemExit(asyncio.run(_run(args)))


if __name__ == "__main__":
    main()
