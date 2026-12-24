"""Integration adapter registry and Tally XML voucher export without fabricated status."""

from __future__ import annotations

from dataclasses import dataclass
from html import escape

import httpx

from app.core.config import Settings


@dataclass(frozen=True, slots=True)
class IntegrationAdapterState:
    key: str
    name: str
    category: str
    status: str  # "configured" | "not_configured"
    connected: bool
    summary: str
    missing_requirements: tuple[str, ...]
    documentation_ref: str


def inspect_integrations(settings: Settings) -> list[IntegrationAdapterState]:
    """Return honest configuration & connection status for all external adapters."""
    smtp_configured = bool(settings.SMTP_HOST and settings.ENQUIRY_NOTIFICATION_FROM)
    tally_configured = bool(settings.TALLY_ENDPOINT_URL)
    zoho_configured = bool(settings.ZOHO_CLIENT_ID)
    clickup_configured = bool(settings.CLICKUP_TEAM_ID)
    whatsapp_configured = bool(
        settings.WHATSAPP_PHONE_NUMBER_ID and settings.WHATSAPP_ACCESS_TOKEN
    )
    s3_configured = bool(
        settings.STORAGE_S3_BUCKET
        and settings.STORAGE_S3_ENDPOINT
        and settings.STORAGE_S3_ACCESS_KEY_ID
        and settings.STORAGE_S3_SECRET_ACCESS_KEY
    )

    return [
        IntegrationAdapterState(
            key="tally",
            name="Tally Prime (Accounting Authority)",
            category="Accounting",
            status="configured" if tally_configured else "not_configured",
            connected=False,
            summary=(
                "Tally XML export active; endpoint URL configured for voucher push."
                if tally_configured
                else "Tally remains accounting authority. Tally XML export is active; live Tally HTTP sync requires TALLY_ENDPOINT_URL."
            ),
            missing_requirements=() if tally_configured else ("TALLY_ENDPOINT_URL",),
            documentation_ref="docs/deployment/integrations-setup-guide.md#tally",
        ),
        IntegrationAdapterState(
            key="smtp",
            name="SMTP Email Gateway",
            category="Messaging",
            status="configured" if smtp_configured else "not_configured",
            connected=False,
            summary=(
                f"Configured against host {settings.SMTP_HOST}:{settings.SMTP_PORT}."
                if smtp_configured
                else "In-app notifications active; outbound email alerts require SMTP credentials."
            ),
            missing_requirements=(
                ()
                if smtp_configured
                else ("SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "ENQUIRY_NOTIFICATION_FROM")
            ),
            documentation_ref="docs/deployment/integrations-setup-guide.md#smtp",
        ),
        IntegrationAdapterState(
            key="zoho_mail",
            name="Zoho Mail Workspace",
            category="Email Sync",
            status="configured" if zoho_configured else "not_configured",
            connected=False,
            summary=(
                "Zoho client ID registered; OAuth consent token required for mailbox sync."
                if zoho_configured
                else "Adapter ready; awaiting Zoho Mail OAuth client credentials."
            ),
            missing_requirements=() if zoho_configured else ("ZOHO_CLIENT_ID", "ZOHO_CLIENT_SECRET"),
            documentation_ref="docs/deployment/integrations-setup-guide.md#zoho-mail",
        ),
        IntegrationAdapterState(
            key="clickup",
            name="ClickUp Project Sync",
            category="Task Bridge",
            status="configured" if clickup_configured else "not_configured",
            connected=False,
            summary=(
                "ClickUp team mapping configured."
                if clickup_configured
                else "ADX OS internal task engine is active; external ClickUp bridge requires API token."
            ),
            missing_requirements=() if clickup_configured else ("CLICKUP_TEAM_ID", "CLICKUP_API_TOKEN"),
            documentation_ref="docs/deployment/integrations-setup-guide.md#clickup",
        ),
        IntegrationAdapterState(
            key="whatsapp",
            name="WhatsApp Business Platform",
            category="Client Updates",
            status="configured" if whatsapp_configured else "not_configured",
            connected=False,
            summary=(
                "WhatsApp Business phone number configured."
                if whatsapp_configured
                else "Adapter contract ready; awaits Meta Business Phone Number ID & permanent token."
            ),
            missing_requirements=(
                () if whatsapp_configured else ("WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN")
            ),
            documentation_ref="docs/deployment/integrations-setup-guide.md#whatsapp",
        ),
        IntegrationAdapterState(
            key="object_storage",
            name="Cloud Object Storage (S3 / R2)",
            category="Storage",
            status="configured" if s3_configured else "not_configured",
            connected=False,
            summary=(
                f"Configured bucket: {settings.STORAGE_S3_BUCKET} ({settings.STORAGE_S3_ENDPOINT})."
                if s3_configured
                else "Local SHA-256 controlled document store active; remote bucket requires S3/R2 credentials."
            ),
            missing_requirements=(
                ()
                if s3_configured
                else (
                    "STORAGE_S3_BUCKET",
                    "STORAGE_S3_ENDPOINT",
                    "STORAGE_S3_ACCESS_KEY_ID",
                    "STORAGE_S3_SECRET_ACCESS_KEY",
                )
            ),
            documentation_ref="docs/deployment/integrations-setup-guide.md#object-storage",
        ),
    ]


def render_tally_voucher_xml(
    *,
    organisation_name: str,
    voucher_code: str,
    voucher_type: str,
    party_name: str,
    issue_date_iso: str,
    amount_str: str,
    narration: str,
    cgst_amount: str | None = None,
    sgst_amount: str | None = None,
    igst_amount: str | None = None,
) -> str:
    """Generate a valid Tally Prime XML import envelope with optional GST duty ledgers."""
    tally_date = issue_date_iso.replace("-", "")
    vtype = "Sales" if voucher_type in {"invoice", "proforma"} else "Purchase"
    gst_ledgers: list[str] = []
    for ledger_label, amt_val in (
        ("Output CGST", cgst_amount),
        ("Output SGST", sgst_amount),
        ("Output IGST", igst_amount),
    ):
        if amt_val and amt_val not in {"0", "0.00"}:
            gst_ledgers.append(
                f"            <ALLLEDGERENTRIES.LIST>\n"
                f"              <LEDGERNAME>{escape(ledger_label)}</LEDGERNAME>\n"
                f"              <ISDEEMEDPOSITIVE>{'No' if vtype == 'Sales' else 'Yes'}</ISDEEMEDPOSITIVE>\n"
                f"              <AMOUNT>{'' if vtype == 'Sales' else '-'}{escape(amt_val)}</AMOUNT>\n"
                f"            </ALLLEDGERENTRIES.LIST>\n"
            )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        "<ENVELOPE>\n"
        "  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>\n"
        "  <BODY>\n"
        "    <IMPORTDATA>\n"
        f"      <REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>{escape(organisation_name)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC>\n"
        "      <REQUESTDATA>\n"
        f'        <TALLYMESSAGE xmlns:UDF="TallyUDF">\n'
        f'          <VOUCHER VCHTYPE="{vtype}" ACTION="Create">\n'
        f"            <DATE>{escape(tally_date)}</DATE>\n"
        f"            <VOUCHERNUMBER>{escape(voucher_code)}</VOUCHERNUMBER>\n"
        f"            <PARTYLEDGERNAME>{escape(party_name)}</PARTYLEDGERNAME>\n"
        f"            <NARRATION>{escape(narration)}</NARRATION>\n"
        f"            <ALLLEDGERENTRIES.LIST>\n"
        f"              <LEDGERNAME>{escape(party_name)}</LEDGERNAME>\n"
        f"              <ISDEEMEDPOSITIVE>{'Yes' if vtype == 'Sales' else 'No'}</ISDEEMEDPOSITIVE>\n"
        f"              <AMOUNT>{'-' if vtype == 'Sales' else ''}{escape(amount_str)}</AMOUNT>\n"
        f"            </ALLLEDGERENTRIES.LIST>\n"
        + "".join(gst_ledgers)
        + "          </VOUCHER>\n"
        "        </TALLYMESSAGE>\n"
        "      </REQUESTDATA>\n"
        "    </IMPORTDATA>\n"
        "  </BODY>\n"
        "</ENVELOPE>\n"
    )


class WhatsAppCloudService:
    """Dispatches WhatsApp Business Cloud messages cleanly with honest unconfigured fallback."""

    @staticmethod
    async def send_text_message(
        *,
        settings: Settings,
        recipient_phone: str,
        message_text: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> dict[str, object]:
        digits = "".join(ch for ch in recipient_phone if ch.isdigit())
        if len(digits) < 8 or len(digits) > 15:
            raise ValueError("Recipient phone number must contain 8 to 15 digits (including country code).")

        if not (settings.WHATSAPP_PHONE_NUMBER_ID and settings.WHATSAPP_ACCESS_TOKEN):
            return {
                "dispatched": False,
                "status": "logged_offline_not_configured",
                "provider_message_id": None,
                "detail": "WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN not configured; logged in CRM timeline only.",
            }

        url = f"https://graph.facebook.com/v20.0/{settings.WHATSAPP_PHONE_NUMBER_ID}/messages"
        async with httpx.AsyncClient(timeout=10.0, transport=transport) as client:
            resp = await client.post(
                url,
                headers={
                    "Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}",
                    "Content-Type": "application/json",
                },
                json={
                    "messaging_product": "whatsapp",
                    "to": digits,
                    "type": "text",
                    "text": {"preview_url": True, "body": message_text[:1024]},
                },
            )
            if resp.status_code >= 200 and resp.status_code < 300:
                payload = resp.json()
                msgs = payload.get("messages") if isinstance(payload, dict) else None
                msg_id = msgs[0].get("id") if isinstance(msgs, list) and msgs else None
                return {
                    "dispatched": True,
                    "status": "sent",
                    "provider_message_id": msg_id,
                    "detail": "Delivered via Meta WhatsApp Business Cloud API.",
                }
            return {
                "dispatched": False,
                "status": f"provider_http_{resp.status_code}",
                "provider_message_id": None,
                "detail": f"WhatsApp Cloud returned HTTP {resp.status_code}. Logged cleanly in CRM.",
            }
