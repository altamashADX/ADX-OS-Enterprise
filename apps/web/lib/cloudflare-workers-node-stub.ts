// Node.js-only build shim. Cloudflare Workers builds use the native cloudflare:workers module.
export const env: Record<string, never> = {};
