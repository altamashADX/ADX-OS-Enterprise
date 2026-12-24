import { NextRequest, NextResponse } from "next/server";

function resolveApiBaseUrl(): string {
  const raw = (
    process.env.ADX_API_INTERNAL_URL ||
    process.env.API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://127.0.0.1:8000/api/v1"
  ).replace(/\/+$/, "");
  return raw.endsWith("/api/v1") ? raw : `${raw}/api/v1`;
}

function rewriteSetCookiePath(cookieHeader: string): string {
  return cookieHeader
    .replace(/;\s*Path=\/api\/v1\/auth/gi, "; Path=/api/os/auth")
    .replace(/;\s*Path=\/api\/v1\b/gi, "; Path=/api/os");
}

const API_BASE_URL = resolveApiBaseUrl();

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const joined = path.map((segment) => encodeURIComponent(segment)).join("/");
  const search = request.nextUrl.search || "";
  const targetUrl = `${API_BASE_URL}/${joined}${search}`;

  const headers = new Headers();
  for (const name of [
    "content-type",
    "cookie",
    "x-csrf-token",
    "x-organisation-id",
    "authorization",
    "x-request-id",
  ]) {
    const val = request.headers.get(name);
    if (val) headers.set(name, val);
  }

  const method = request.method.toUpperCase();
  const body =
    method === "GET" || method === "HEAD"
      ? undefined
      : Buffer.from(await request.arrayBuffer());

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body,
      cache: "no-store",
    });

    const responseBytes = await upstream.arrayBuffer();
    const resHeaders = new Headers();
    for (const h of [
      "content-type",
      "content-disposition",
      "x-request-id",
      "retry-after",
    ]) {
      const val = upstream.headers.get(h);
      if (val) resHeaders.set(h, val);
    }
    if (!resHeaders.has("content-type")) {
      resHeaders.set("content-type", "application/json");
    }

    const res = new NextResponse(
      responseBytes.byteLength > 0 ? responseBytes : null,
      {
        status: upstream.status,
        headers: resHeaders,
      },
    );

    const getSetCookie = (
      upstream.headers as unknown as { getSetCookie?: () => string[] }
    ).getSetCookie;
    if (typeof getSetCookie === "function") {
      for (const cookieVal of getSetCookie.call(upstream.headers)) {
        res.headers.append("set-cookie", rewriteSetCookiePath(cookieVal));
      }
    } else {
      const singleSetCookie = upstream.headers.get("set-cookie");
      if (singleSetCookie) {
        res.headers.set("set-cookie", rewriteSetCookiePath(singleSetCookie));
      }
    }

    return res;
  } catch {
    return NextResponse.json(
      { detail: "ADX OS backend API is unreachable." },
      { status: 503 },
    );
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}
