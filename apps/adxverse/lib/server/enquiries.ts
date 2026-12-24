import { ADXVERSE } from "@/lib/site";

export interface EnquiryRecord {
  referenceId: string;
  receivedAt: string;
  channel: string;
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  division: string;
  service?: string;
  location?: string;
  budget?: string;
  timeline?: string;
  requirement: string;
  source?: string;
  sourcePage?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  consent: boolean;
}

export interface StoredEnquiryRow {
  id: number;
  reference_id: string;
  channel: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  division: string;
  service: string | null;
  location: string | null;
  budget: string | null;
  timeline: string | null;
  requirement: string;
  source: string | null;
  source_page: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  consent: number;
  email_status: string;
  email_provider: string | null;
  email_error: string | null;
  webhook_sent: number;
  created_at: string;
}

export interface ProcessEnquiryResult {
  savedToDb: boolean;
  dbError?: string;
  emailStatus: "sent" | "skipped_not_configured" | "failed";
  emailProvider?: string;
  webhookSent: boolean;
}

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  run(): Promise<{ success: boolean }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

interface D1DatabaseLike {
  prepare(sql: string): D1PreparedStatementLike;
}

interface WorkersEnvLike {
  DB?: D1DatabaseLike;
  RESEND_API_KEY?: string;
  ADX_EMAIL_FROM?: string;
  ADX_LEAD_NOTIFY_EMAIL?: string;
  ADX_LEAD_WEBHOOK_URL?: string;
  ADX_ADMIN_TOKEN?: string;
}

async function getWorkersEnv(): Promise<WorkersEnvLike> {
  try {
    const modName = "cloudflare:workers";
    const mod = (await import(/* webpackIgnore: true */ modName)) as {
      env?: WorkersEnvLike;
    };
    return mod?.env ?? {};
  } catch {
    return {};
  }
}

export async function getRuntimeSecret(key: keyof WorkersEnvLike): Promise<string | undefined> {
  const cfEnv = await getWorkersEnv();
  const fromCf = cfEnv[key];
  if (typeof fromCf === "string" && fromCf.trim().length > 0) {
    return fromCf.trim();
  }
  const fromProcess = process.env[key as string];
  if (typeof fromProcess === "string" && fromProcess.trim().length > 0) {
    return fromProcess.trim();
  }
  return undefined;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildEmailContent(record: EnquiryRecord): { subject: string; text: string; html: string } {
  const subject = `[ADXverse Enquiry ${record.referenceId}] ${record.division} — ${record.name}`;
  const fields: Array<[string, string | undefined]> = [
    ["Reference ID", record.referenceId],
    ["Channel", record.channel],
    ["Received At", record.receivedAt],
    ["Name", record.name],
    ["Company", record.company],
    ["Email", record.email],
    ["Phone / WhatsApp", record.phone],
    ["Division", record.division],
    ["Service", record.service],
    ["Location", record.location],
    ["Budget", record.budget],
    ["Timeline", record.timeline],
    ["Source", record.source],
    ["Source Page", record.sourcePage],
    ["UTM Source", record.utmSource],
    ["UTM Medium", record.utmMedium],
    ["UTM Campaign", record.utmCampaign],
  ];

  const filled = fields.filter((pair): pair is [string, string] => Boolean(pair[1]));
  const text = [
    `New ADXverse Enquiry (${record.referenceId})`,
    "",
    ...filled.map(([k, v]) => `${k}: ${v}`),
    "",
    "Requirement:",
    record.requirement,
  ].join("\n");

  const rowsHtml = filled
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#374151;vertical-align:top;width:180px;">${escapeHtml(k)}</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">${escapeHtml(v)}</td></tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f3ee;padding:24px;color:#111827;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
    <div style="background:#070708;padding:20px 24px;border-bottom:2px solid #D4AF37;">
      <p style="margin:0;font-size:12px;letter-spacing:0.08em;color:#E7C96D;text-transform:uppercase;">ADXverse · New Enquiry</p>
      <h1 style="margin:6px 0 0;font-size:20px;font-weight:600;color:#ffffff;">${escapeHtml(record.referenceId)} — ${escapeHtml(record.division)}</h1>
    </div>
    <div style="padding:20px 24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;">${rowsHtml}</table>
      <div style="margin-top:20px;padding:16px;background:#f9fafb;border-left:3px solid #D4AF37;border-radius:4px;">
        <p style="margin:0 0 6px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;">Requirement</p>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#111827;white-space:pre-wrap;">${escapeHtml(record.requirement)}</p>
      </div>
      <p style="margin:20px 0 0;font-size:12px;color:#6b7280;">Saved in Cloudflare D1 database (<code>adxverse-enquiries-db</code>). Reply directly to reach the sender when an email address is provided.</p>
    </div>
  </div>
</body></html>`;

  return { subject, text, html };
}

async function sendNotificationEmail(
  record: EnquiryRecord,
): Promise<{ status: "sent" | "skipped_not_configured" | "failed"; provider?: string; error?: string }> {
  const apiKey = await getRuntimeSecret("RESEND_API_KEY");
  const notifyTo = (await getRuntimeSecret("ADX_LEAD_NOTIFY_EMAIL")) || ADXVERSE.contact.publicEmail;
  const fromAddress =
    (await getRuntimeSecret("ADX_EMAIL_FROM")) || "ADXverse Website <onboarding@resend.dev>";

  if (!apiKey) {
    return { status: "skipped_not_configured" };
  }

  const { subject, text, html } = buildEmailContent(record);

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [notifyTo],
        reply_to: record.email || undefined,
        subject,
        text,
        html,
      }),
    });

    if (!res.ok) {
      const errBody = (await res.text()).slice(0, 240);
      return {
        status: "failed",
        provider: "resend",
        error: `HTTP ${res.status}: ${errBody}`,
      };
    }

    return { status: "sent", provider: "resend" };
  } catch (err) {
    return {
      status: "failed",
      provider: "resend",
      error: err instanceof Error ? err.message.slice(0, 200) : "network_error",
    };
  }
}

async function forwardToWebhook(record: EnquiryRecord, notifyTo: string): Promise<boolean> {
  const webhookUrl = await getRuntimeSecret("ADX_LEAD_WEBHOOK_URL");
  if (!webhookUrl || !webhookUrl.startsWith("https://")) return false;

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...record,
        notifyTo,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function processEnquirySubmission(record: EnquiryRecord): Promise<ProcessEnquiryResult> {
  const cfEnv = await getWorkersEnv();
  const db = cfEnv.DB;
  const notifyTo = (await getRuntimeSecret("ADX_LEAD_NOTIFY_EMAIL")) || ADXVERSE.contact.publicEmail;

  let savedToDb = false;
  let dbError: string | undefined;

  if (db) {
    try {
      await db
        .prepare(
          `INSERT INTO enquiries (
            reference_id, channel, name, company, email, phone, division,
            service, location, budget, timeline, requirement, source,
            source_page, utm_source, utm_medium, utm_campaign, consent,
            email_status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          record.referenceId,
          record.channel,
          record.name,
          record.company ?? null,
          record.email ?? null,
          record.phone ?? null,
          record.division,
          record.service ?? null,
          record.location ?? null,
          record.budget ?? null,
          record.timeline ?? null,
          record.requirement,
          record.source ?? null,
          record.sourcePage ?? null,
          record.utmSource ?? null,
          record.utmMedium ?? null,
          record.utmCampaign ?? null,
          record.consent ? 1 : 0,
          "pending",
          record.receivedAt,
        )
        .run();
      savedToDb = true;
    } catch (err) {
      dbError = err instanceof Error ? err.message.slice(0, 200) : "db_insert_failed";
      console.error("[ADXverse D1 Insert Error]", {
        referenceId: record.referenceId,
        error: dbError,
      });
    }
  } else {
    dbError = "db_binding_unavailable";
  }

  const [emailResult, webhookSent] = await Promise.all([
    sendNotificationEmail(record),
    forwardToWebhook(record, notifyTo),
  ]);

  if (savedToDb && db) {
    try {
      await db
        .prepare(
          `UPDATE enquiries
           SET email_status = ?, email_provider = ?, email_error = ?, webhook_sent = ?
           WHERE reference_id = ?`,
        )
        .bind(
          emailResult.status,
          emailResult.provider ?? null,
          emailResult.error ?? null,
          webhookSent ? 1 : 0,
          record.referenceId,
        )
        .run();
    } catch (err) {
      console.error("[ADXverse D1 Status Update Error]", {
        referenceId: record.referenceId,
        error: err instanceof Error ? err.message.slice(0, 160) : "update_failed",
      });
    }
  }

  return {
    savedToDb,
    dbError,
    emailStatus: emailResult.status,
    emailProvider: emailResult.provider,
    webhookSent,
  };
}

export async function listRecentEnquiries(limit = 50): Promise<StoredEnquiryRow[] | null> {
  const cfEnv = await getWorkersEnv();
  const db = cfEnv.DB;
  if (!db) return null;

  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 200);
  const res = await db
    .prepare(
      `SELECT id, reference_id, channel, name, company, email, phone, division,
              service, location, budget, timeline, requirement, source,
              source_page, utm_source, utm_medium, utm_campaign, consent,
              email_status, email_provider, email_error, webhook_sent, created_at
       FROM enquiries
       ORDER BY id DESC
       LIMIT ?`,
    )
    .bind(safeLimit)
    .all<StoredEnquiryRow>();

  return res.results ?? [];
}

export async function verifyAdminToken(authHeader: string | null): Promise<{
  ok: boolean;
  configured: boolean;
}> {
  const expected = await getRuntimeSecret("ADX_ADMIN_TOKEN");
  if (!expected) return { ok: false, configured: false };
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { ok: false, configured: true };
  }
  const provided = authHeader.slice(7).trim();
  if (provided.length !== expected.length) {
    return { ok: false, configured: true };
  }
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return { ok: diff === 0, configured: true };
}
