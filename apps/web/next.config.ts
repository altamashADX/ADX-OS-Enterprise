import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    turbopackPluginRuntimeStrategy: "forceWorkerThreads",
  },
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  turbopack: {
    resolveAlias: {
      // The Node.js deployment uses FastAPI; Cloudflare Workers builds retain the native D1 binding.
      "cloudflare:workers": "./lib/cloudflare-workers-node-stub.ts",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    const legacyWorkspacePaths = [
      "crm",
      "commercial",
      "procurement",
      "workforce",
      "finance",
      "tenders",
      "documents",
      "ai-automations",
      "administration",
      "settings",
    ];
    return legacyWorkspacePaths.map((segment) => ({
      source: `/${segment}`,
      destination: `/os/${segment}`,
      permanent: false,
    }));
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "geolocation=(), microphone=(), camera=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
