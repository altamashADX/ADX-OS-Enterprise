export type AdxEventName =
  | "page_view"
  | "division_view"
  | "service_view"
  | "project_view"
  | "cta_click"
  | "contact_form_start"
  | "contact_form_submit"
  | "phone_click"
  | "whatsapp_click"
  | "adx_bot_open"
  | "adx_bot_message"
  | "adx_bot_lead_started"
  | "adx_bot_lead_submitted"
  | "adx_bot_human_handoff"
  | "consultation_request";

export interface AdxEventParams {
  division?: string;
  service?: string;
  cta_location?: string;
  source_page?: string;
  channel?: string;
}

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

/**
 * Privacy-safe analytics helper.
 * Never pass names, emails, phone numbers, or chat transcripts into event params.
 */
export function trackEvent(name: AdxEventName, params: AdxEventParams = {}) {
  if (typeof window === "undefined") return;
  const safeParams: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value.trim().length > 0) {
      safeParams[key] = value.trim().slice(0, 120);
    }
  }
  if (typeof window.gtag === "function") {
    window.gtag("event", name, safeParams);
  }
}
