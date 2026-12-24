"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { osApiFetch } from "@/lib/os-client";

interface LiveEnquiry {
  id: string;
  reference_code: string;
  name: string;
  phone: string;
  company: string | null;
  service_required: string;
  project_location: string;
  status: "new" | "qualified" | "quoted" | "won" | "lost" | "spam";
  utm_source: string | null;
  utm_campaign: string | null;
  created_at: string;
}

const STATUS_OPTIONS = [
  "new",
  "qualified",
  "quoted",
  "won",
  "lost",
  "spam",
] as const;

export function LiveEnquiriesPanel() {
  const [items, setItems] = useState<LiveEnquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchEnquiries = useCallback(async (): Promise<{
    authRequired: boolean;
    items: LiveEnquiry[];
    error: string | null;
  }> => {
    try {
      const res = await osApiFetch("crm/enquiries?limit=25");
      if (res.status === 401 || res.status === 403) {
        return { authRequired: true, items: [], error: null };
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { detail?: string };
        return {
          authRequired: false,
          items: [],
          error: body.detail || "Could not load live CRM enquiries.",
        };
      }
      const data = (await res.json()) as { items?: LiveEnquiry[] };
      return { authRequired: false, items: data.items || [], error: null };
    } catch (err) {
      return {
        authRequired: false,
        items: [],
        error:
          err instanceof Error ? err.message : "Live API currently unreachable.",
      };
    }
  }, []);

  const loadEnquiries = async () => {
    setLoading(true);
    setError(null);
    const result = await fetchEnquiries();
    setAuthRequired(result.authRequired);
    setItems(result.items);
    setError(result.error);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    void fetchEnquiries().then((result) => {
      if (!active) return;
      setAuthRequired(result.authRequired);
      setItems(result.items);
      setError(result.error);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchEnquiries]);

  const updateStatus = async (id: string, nextStatus: string) => {
    const res = await osApiFetch(`crm/enquiries/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, status: nextStatus as LiveEnquiry["status"] }
            : item,
        ),
      );
    }
  };

  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [convertedMsg, setConvertedMsg] = useState<string | null>(null);

  const convertLead = async (id: string, refCode: string) => {
    setConvertingId(id);
    setConvertedMsg(null);
    try {
      const res = await osApiFetch(`crm/enquiries/${id}/convert`, {
        method: "POST",
      });
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        detail?: string;
      };
      if (!res.ok) {
        setError(body.detail || "Unable to convert enquiry.");
      } else {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, status: "qualified" } : item,
          ),
        );
        setConvertedMsg(
          `Converted ${refCode} into Opportunity ${body.code || ""} & Customer Account.`,
        );
      }
    } finally {
      setConvertingId(null);
    }
  };

  return (
    <section className="border-b border-adx-border bg-adx-card px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-adx-gold">
            LIVE WEBSITE ENQUIRY INBOX (FASTAPI + POSTGRESQL)
          </p>
          <p className="mt-0.5 text-xs text-adx-secondary">
            Real inbound enquiries submitted via{" "}
            <span className="font-mono">/quote</span>,{" "}
            <span className="font-mono">/contact</span>, and service pages.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadEnquiries()}
          className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-adx-border bg-adx-muted px-3 font-mono text-[10px] uppercase tracking-wider text-adx-primary hover:border-adx-gold"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <p className="mt-3 font-mono text-xs text-adx-secondary">
          Checking authenticated CRM session...
        </p>
      ) : authRequired ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[3px] border border-adx-border bg-adx-muted/50 px-4 py-3 text-xs">
          <span className="text-adx-secondary">
            Sign in to view live website enquiries and attribution logs.
          </span>
          <Link
            href="/os/login"
            className="rounded-[3px] border border-adx-gold bg-adx-gold px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#090909]"
          >
            Sign In to ADX OS
          </Link>
        </div>
      ) : error ? (
        <p className="mt-3 font-mono text-xs text-amber-400">{error}</p>
      ) : items.length === 0 ? (
        <p className="mt-3 font-mono text-xs text-adx-secondary">
          No live website enquiries recorded yet.
        </p>
      ) : (
        <>
          {convertedMsg && (
            <p className="mt-3 border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 font-mono text-xs text-[#10B981]">
              {convertedMsg}
            </p>
          )}
          <div className="mt-4 overflow-x-auto border border-adx-border">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                <tr>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2">Contact</th>
                  <th className="px-3 py-2">Service &amp; Location</th>
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-adx-border">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2 font-mono text-adx-gold">
                      {item.reference_code}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-adx-primary">
                        {item.name}
                      </div>
                      <div className="font-mono text-[11px] text-adx-secondary">
                        {item.phone}
                        {item.company ? ` · ${item.company}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-adx-primary">
                        {item.service_required}
                      </div>
                      <div className="text-[11px] text-adx-secondary">
                        {item.project_location}
                      </div>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-adx-secondary">
                      {item.utm_source || "direct"}
                      {item.utm_campaign ? ` / ${item.utm_campaign}` : ""}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        aria-label={`Status for ${item.reference_code}`}
                        value={item.status}
                        onChange={(e) =>
                          void updateStatus(item.id, e.target.value)
                        }
                        className="rounded-[2px] border border-adx-border bg-adx-bg px-2 py-1 font-mono text-[11px] text-adx-primary"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        disabled={convertingId === item.id}
                        onClick={() =>
                          void convertLead(item.id, item.reference_code)
                        }
                        className="rounded-[2px] border border-adx-gold/50 bg-adx-muted px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-adx-gold hover:bg-adx-gold hover:text-[#0D0D0D] disabled:opacity-50"
                      >
                        {convertingId === item.id ? "Converting..." : "Convert -> Opp"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
