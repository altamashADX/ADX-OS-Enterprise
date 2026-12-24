import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const UPSTREAM_TIMEOUT_MS = 15_000;

export async function POST(request: NextRequest) {
  const configuredApiBase = (
    process.env.API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (!configuredApiBase) {
    return NextResponse.json(
      { detail: "The enquiry service is not configured. Please contact AD Graphics & Company directly." },
      { status: 503 },
    );
  }

  const contentType = request.headers.get("content-type");
  const forwardHeaders = new Headers();

  if (contentType) {
    forwardHeaders.set("content-type", contentType);
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    forwardHeaders.set("x-forwarded-for", forwardedFor);
  }

  const userAgent = request.headers.get("user-agent");
  if (userAgent) {
    forwardHeaders.set("user-agent", userAgent);
  }

  try {
    const body = await request.arrayBuffer();
    const upstreamResponse = await fetch(
      `${configuredApiBase}/public/enquiries`,
      {
        method: "POST",
        headers: forwardHeaders,
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      },
    );

    const responseBody = await upstreamResponse.arrayBuffer();
    const responseHeaders = new Headers();
    const upstreamContentType = upstreamResponse.headers.get("content-type");

    if (upstreamContentType) {
      responseHeaders.set("content-type", upstreamContentType);
    }
    responseHeaders.set("cache-control", "no-store");

    return new NextResponse(responseBody, {
      status: upstreamResponse.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        detail:
          "The enquiry server is currently unreachable. Please call +91 98310 62459 or reach us via WhatsApp.",
      },
      { status: 503 },
    );
  }
}
