import { NextRequest, NextResponse } from "next/server";
import { enquirySchema } from "@/lib/validation/enquiry";
import { checkRateLimit, getClientKey } from "@/lib/bot/rate-limit";
import {
  listRecentEnquiries,
  processEnquirySubmission,
  verifyAdminToken,
} from "@/lib/server/enquiries";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = await verifyAdminToken(req.headers.get("authorization"));
  if (!auth.configured) {
    return NextResponse.json(
      { error: "Admin listing endpoint is not configured." },
      { status: 503 },
    );
  }
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const limitParam = Number(req.nextUrl.searchParams.get("limit") || "50");
  const rows = await listRecentEnquiries(Number.isFinite(limitParam) ? limitParam : 50);
  if (rows === null) {
    return NextResponse.json(
      { error: "Database binding unavailable." },
      { status: 503 },
    );
  }

  return NextResponse.json({
    ok: true,
    count: rows.length,
    enquiries: rows,
  });
}

export async function POST(req: NextRequest) {
  const clientKey = `enquiry:${getClientKey(req.headers)}`;
  const rate = checkRateLimit(clientKey, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many submissions briefly. Please wait a minute and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = enquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please check the highlighted fields.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  // Honeypot triggered — pretend success silently without storing
  if (data.website && data.website.length > 0) {
    return NextResponse.json({ ok: true, referenceId: "ADX-OK" });
  }

  const referenceId = `ADX-${Date.now().toString(36).toUpperCase()}`;

  const result = await processEnquirySubmission({
    referenceId,
    receivedAt: new Date().toISOString(),
    channel: data.channel,
    name: data.name,
    company: data.company || undefined,
    email: data.email || undefined,
    phone: data.phone || undefined,
    division: data.division,
    service: data.service || undefined,
    location: data.location || undefined,
    budget: data.budget || undefined,
    timeline: data.timeline || undefined,
    requirement: data.requirement,
    source: data.source || undefined,
    sourcePage: data.sourcePage || undefined,
    utmSource: data.utmSource || undefined,
    utmMedium: data.utmMedium || undefined,
    utmCampaign: data.utmCampaign || undefined,
    consent: true,
  });

  // Structured non-PII operational log for Cloudflare Workers observability
  console.info("[ADXverse Enquiry]", {
    referenceId,
    division: data.division,
    channel: data.channel,
    source: data.source || "unspecified",
    savedToDb: result.savedToDb,
    emailStatus: result.emailStatus,
    emailProvider: result.emailProvider || null,
    webhookSent: result.webhookSent,
  });

  if (!result.savedToDb && result.emailStatus !== "sent" && !result.webhookSent) {
    return NextResponse.json(
      {
        error:
          "We could not save your enquiry right now. Please try again or reach us directly at contact@adxverse.com.",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    referenceId,
    savedToDb: result.savedToDb,
    emailStatus: result.emailStatus,
    forwarded: result.webhookSent,
    message: `Your enquiry (${referenceId}) has been recorded. Our team will review the requirement and reach out shortly.`,
  });
}
