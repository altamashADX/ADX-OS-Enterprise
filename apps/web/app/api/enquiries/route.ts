import { NextRequest, NextResponse } from "next/server";

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".dxf",
  ".dwg",
]);
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

function cleanText(val: unknown, maxLen: number): string | null {
  if (typeof val !== "string") return null;
  let cleaned = "";
  for (let i = 0; i < val.length; i += 1) {
    const code = val.charCodeAt(i);
    if (code === 9 || code === 10 || code >= 32) {
      cleaned += val[i];
    }
  }
  const trimmed = cleaned.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function getDigitsCount(phone: string): number {
  let count = 0;
  for (let i = 0; i < phone.length; i += 1) {
    const c = phone.charCodeAt(i);
    if (c >= 48 && c <= 57) count += 1;
  }
  return count;
}

interface ParsedEnquiryInput {
  fields: Record<string, string>;
  attachmentMeta: {
    filename: string;
    contentType: string;
    sizeBytes: number;
  } | null;
}

async function parseIncomingEnquiry(
  request: NextRequest,
  rawBodyText?: string,
  formData?: FormData,
): Promise<ParsedEnquiryInput> {
  const fields: Record<string, string> = {};
  let attachmentMeta: ParsedEnquiryInput["attachmentMeta"] = null;

  if (formData) {
    for (const [key, value] of formData.entries()) {
      if (key === "attachment" && value instanceof File && value.name) {
        if (value.size > MAX_ATTACHMENT_BYTES) {
          throw new Error("Attachment exceeds maximum allowed size of 5 MB.");
        }
        const dot = value.name.lastIndexOf(".");
        const ext = dot >= 0 ? value.name.slice(dot).toLowerCase() : "";
        if (!ALLOWED_EXTENSIONS.has(ext)) {
          throw new Error(
            "Unsupported attachment format. Allowed: PDF, PNG, JPG, WEBP, DXF, DWG.",
          );
        }
        attachmentMeta = {
          filename: value.name.slice(0, 200),
          contentType: (value.type || "application/octet-stream").slice(0, 120),
          sizeBytes: value.size,
        };
      } else if (typeof value === "string") {
        fields[key] = value;
      }
    }
  } else if (rawBodyText) {
    const parsed = JSON.parse(rawBodyText) as Record<string, unknown>;
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === "string" || typeof val === "number") {
        fields[key] = String(val);
      }
    }
  }

  return { fields, attachmentMeta };
}

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  run(): Promise<{ success: boolean }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

async function tryGetCloudflareD1(): Promise<D1DatabaseLike | null> {
  try {
    const cfMod = await import("cloudflare:workers");
    const envObj = cfMod.env as unknown as { DB?: D1DatabaseLike };
    return envObj?.DB ?? null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const configuredApiBase = (
    process.env.API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  const isMultipart = contentType.includes("multipart/form-data");

  let formData: FormData | undefined;
  let rawBodyText: string | undefined;

  try {
    if (isMultipart) {
      formData = await request.formData();
    } else {
      rawBodyText = await request.text();
    }
  } catch {
    return NextResponse.json(
      { detail: "Malformed enquiry request body." },
      { status: 400 },
    );
  }

  // 1. If a hosted FastAPI API_BASE_URL is configured, forward directly to it
  if (configuredApiBase) {
    try {
      const forwardHeaders = new Headers();
      const forwardedFor = request.headers.get("x-forwarded-for");
      if (forwardedFor) forwardHeaders.set("x-forwarded-for", forwardedFor);
      const userAgent = request.headers.get("user-agent");
      if (userAgent) forwardHeaders.set("user-agent", userAgent);
      if (!isMultipart) {
        forwardHeaders.set("content-type", "application/json");
      }

      const upstreamRes = await fetch(`${configuredApiBase}/public/enquiries`, {
        method: "POST",
        headers: forwardHeaders,
        body: isMultipart ? formData : rawBodyText,
        cache: "no-store",
      });

      const payload = await upstreamRes.json().catch(() => ({
        detail: "Unexpected response from enquiry service.",
      }));
      return NextResponse.json(payload, { status: upstreamRes.status });
    } catch {
      return NextResponse.json(
        {
          detail:
            "The enquiry server is currently unreachable. Please call +91 98310 62459 or reach us via WhatsApp so your request is handled immediately.",
        },
        { status: 503 },
      );
    }
  }

  // 2. Otherwise persist directly in Cloudflare D1 (adg-enquiries-db)
  let parsed: ParsedEnquiryInput;
  try {
    parsed = await parseIncomingEnquiry(request, rawBodyText, formData);
  } catch (err) {
    return NextResponse.json(
      {
        detail:
          err instanceof Error ? err.message : "Invalid enquiry submission.",
      },
      { status: 400 },
    );
  }

  const f = parsed.fields;
  if (f.website_url && f.website_url.trim().length > 0) {
    return NextResponse.json(
      { detail: "Unable to process submission." },
      { status: 400 },
    );
  }

  const renderedAtMs = Number(f.form_rendered_at_ms);
  if (Number.isFinite(renderedAtMs) && renderedAtMs > 0) {
    const elapsed = Date.now() - renderedAtMs;
    if (elapsed >= 0 && elapsed < 1200) {
      return NextResponse.json(
        { detail: "Please review your details before submitting." },
        { status: 400 },
      );
    }
  }

  const name = cleanText(f.name, 160);
  const phone = cleanText(f.phone, 40);
  const company = cleanText(f.company, 180);
  const email = cleanText(f.email, 255)?.toLowerCase() ?? null;
  const serviceRequired = cleanText(f.service_required, 160);
  const projectLocation = cleanText(f.project_location, 200);
  const approximateDimensions = cleanText(f.approximate_dimensions, 160);
  const indicativeBudget = cleanText(f.indicative_budget, 120);
  const discoverySource = cleanText(f.discovery_source, 120);
  const projectDescription = cleanText(f.project_description, 4000);

  if (!name || name.length < 2) {
    return NextResponse.json(
      { detail: "Please enter your full name." },
      { status: 422 },
    );
  }
  if (!phone || getDigitsCount(phone) < 7 || getDigitsCount(phone) > 15) {
    return NextResponse.json(
      { detail: "Please enter a valid contact phone number (7–15 digits)." },
      { status: 422 },
    );
  }
  if (
    email &&
    (!email.includes("@") ||
      !email.split("@")[1]?.includes(".") ||
      email.includes(" "))
  ) {
    return NextResponse.json(
      { detail: "Please enter a valid email address." },
      { status: 422 },
    );
  }
  if (!serviceRequired || !projectLocation) {
    return NextResponse.json(
      { detail: "Service required and project location are required." },
      { status: 422 },
    );
  }
  if (!projectDescription || projectDescription.length < 10) {
    return NextResponse.json(
      { detail: "Please include at least 10 characters in your project brief." },
      { status: 422 },
    );
  }

  const db = await tryGetCloudflareD1();
  if (!db) {
    return NextResponse.json(
      {
        detail:
          "Enquiry storage is not connected on this server. Please call +91 98310 62459 or reach us via WhatsApp.",
      },
      { status: 503 },
    );
  }

  const id = crypto.randomUUID();
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, "");
  const suffixBytes = new Uint8Array(3);
  crypto.getRandomValues(suffixBytes);
  const suffixHex = Array.from(suffixBytes, (b) =>
    b.toString(16).padStart(2, "0"),
  )
    .join("")
    .toUpperCase();
  const referenceCode = `ADG-ENQ-${ymd}-${suffixHex}`;
  const submittedAt = now.toISOString();

  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS enquiries (
          id TEXT PRIMARY KEY,
          reference_code TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          phone TEXT NOT NULL,
          company TEXT,
          email TEXT,
          service_required TEXT NOT NULL,
          project_location TEXT NOT NULL,
          approximate_dimensions TEXT,
          indicative_budget TEXT,
          project_description TEXT NOT NULL,
          attachment_filename TEXT,
          attachment_content_type TEXT,
          attachment_size_bytes INTEGER,
          source_url TEXT,
          landing_page TEXT,
          referrer TEXT,
          utm_source TEXT,
          utm_medium TEXT,
          utm_campaign TEXT,
          discovery_source TEXT,
          status TEXT NOT NULL DEFAULT 'new',
          created_at TEXT NOT NULL
        )`,
      )
      .run();

    try {
      await db
        .prepare("ALTER TABLE enquiries ADD COLUMN discovery_source TEXT")
        .run();
    } catch {
      // Column already exists on initialized databases
    }

    await db
      .prepare(
        `INSERT INTO enquiries (
          id, reference_code, name, phone, company, email,
          service_required, project_location, approximate_dimensions,
          indicative_budget, project_description, attachment_filename,
          attachment_content_type, attachment_size_bytes, source_url,
          landing_page, referrer, utm_source, utm_medium, utm_campaign,
          discovery_source, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
      )
      .bind(
        id,
        referenceCode,
        name,
        phone,
        company,
        email,
        serviceRequired,
        projectLocation,
        approximateDimensions,
        indicativeBudget,
        projectDescription,
        parsed.attachmentMeta?.filename ?? null,
        parsed.attachmentMeta?.contentType ?? null,
        parsed.attachmentMeta?.sizeBytes ?? null,
        cleanText(f.source_url, 512),
        cleanText(f.landing_page, 512),
        cleanText(f.referrer, 512),
        cleanText(f.utm_source, 120),
        cleanText(f.utm_medium, 120),
        cleanText(f.utm_campaign, 160),
        discoverySource,
        submittedAt,
      )
      .run();

    console.log(
      JSON.stringify({
        event: "public.enquiry.d1_persisted",
        reference_code: referenceCode,
        service_required: serviceRequired,
        project_location: projectLocation,
      }),
    );

    return NextResponse.json(
      {
        id,
        reference_code: referenceCode,
        status: "new",
        submitted_at: submittedAt,
        notification_dispatched: false,
        message:
          "Your project enquiry has been logged with AD Graphics & Company.",
      },
      { status: 201 },
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "public.enquiry.d1_failed",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return NextResponse.json(
      {
        detail:
          "We could not persist your enquiry right now. Please call +91 98310 62459 directly.",
      },
      { status: 503 },
    );
  }
}
