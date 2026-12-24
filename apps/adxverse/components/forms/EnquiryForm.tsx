"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Loader2 } from "lucide-react";
import {
  ADXVERSE,
  BUDGET_RANGES,
  DISCOVERY_SOURCES,
  TIMELINE_OPTIONS,
} from "@/lib/site";
import { DIVISIONS } from "@/content/divisions";
import { trackEvent } from "@/lib/analytics/events";

interface EnquiryFormProps {
  defaultDivision?: string;
  sourcePage?: string;
}

export function EnquiryForm({
  defaultDivision = "multi-division",
  sourcePage = "/contact",
}: EnquiryFormProps) {
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [division, setDivision] = useState(defaultDivision);
  const [service, setService] = useState("");
  const [location, setLocation] = useState("");

  const activeDivisionObj = DIVISIONS.find((d) => d.slug === division);
  const serviceOptions = activeDivisionObj
    ? activeDivisionObj.subservices.map((s) => s.title)
    : [];
  const [budget, setBudget] = useState("Prefer to discuss");
  const [timeline, setTimeline] = useState("Flexible / exploring");
  const [requirement, setRequirement] = useState("");
  const [source, setSource] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(""); // honeypot

  const [started, setStarted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ referenceId: string; message: string } | null>(
    null,
  );

  function markStarted() {
    if (!started) {
      setStarted(true);
      trackEvent("contact_form_start", { division, source_page: sourcePage });
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim() && !phone.trim()) {
      setError("Please provide either an email address or a phone number.");
      return;
    }
    if (!consent) {
      setError("Please confirm permission for ADXverse to follow up on this enquiry.");
      return;
    }

    setSubmitting(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          company,
          email,
          phone,
          division,
          service,
          location,
          budget,
          timeline,
          requirement,
          source,
          sourcePage,
          channel: "website-form",
          consent: true,
          website,
          utmSource: params.get("utm_source") || "",
          utmMedium: params.get("utm_medium") || "",
          utmCampaign: params.get("utm_campaign") || "",
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        referenceId?: string;
        message?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to submit right now. Please try again.");
        return;
      }

      trackEvent("contact_form_submit", { division, source_page: sourcePage });
      setSuccess({
        referenceId: data.referenceId || "ADX-ENQUIRY",
        message:
          data.message ||
          "Thank you. Your enquiry has been received by the ADXverse team.",
      });
    } catch {
      setError("Network error while submitting. Please call or WhatsApp us directly.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="surface-panel rounded-xl p-7 sm:p-9">
        <div className="flex items-start gap-3.5">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#E7C96D]" aria-hidden />
          <div>
            <h3 className="text-xl font-medium text-white">Enquiry received</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#C8CCD4]">
              {success.message}
            </p>
            <p className="mt-3 font-display text-xs tracking-[0.16em] text-[#E7C96D]">
              REFERENCE: {success.referenceId}
            </p>
            <p className="mt-4 text-xs text-[#939AA6]">
              For urgent requirements, call or WhatsApp{" "}
              <a
                href={ADXVERSE.contact.phoneHref}
                className="text-white underline underline-offset-4 hover:text-[#E7C96D]"
              >
                {ADXVERSE.contact.phoneDisplay}
              </a>{" "}
              or email{" "}
              <a
                href={ADXVERSE.contact.publicEmailHref}
                className="text-white underline underline-offset-4 hover:text-[#E7C96D]"
              >
                {ADXVERSE.contact.publicEmail}
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    );
  }

  const inputClass =
    "w-full rounded-md border border-white/15 bg-[#0A0C10] px-3.5 py-2.5 text-sm text-white placeholder-[#646B78] transition-colors focus:border-[#D4AF37]/80 focus:outline-none";
  const labelClass = "mb-1.5 block text-xs font-medium tracking-wide text-[#C8CCD4]";

  return (
    <form
      onSubmit={handleSubmit}
      onFocus={markStarted}
      className="surface-panel space-y-5 rounded-xl p-6 sm:p-8"
      noValidate
    >
      <div>
        <h2 className="text-xl font-light text-white sm:text-2xl">
          Start a project enquiry
        </h2>
        <p className="mt-1.5 text-sm text-[#939AA6]">
          Share your requirement and our team will identify the appropriate
          division and next steps.
        </p>
      </div>

      {/* Anti-spam honeypot */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="adx-website">Website</label>
        <input
          id="adx-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="eq-name" className={labelClass}>
            Full name <span className="text-[#E7C96D]">*</span>
          </label>
          <input
            id="eq-name"
            required
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="eq-company" className={labelClass}>
            Company / organisation
          </label>
          <input
            id="eq-company"
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Optional"
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="eq-email" className={labelClass}>
            Email address
          </label>
          <input
            id="eq-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="eq-phone" className={labelClass}>
            Phone / WhatsApp
          </label>
          <input
            id="eq-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 ..."
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="eq-division" className={labelClass}>
            Relevant division
          </label>
          <select
            id="eq-division"
            value={division}
            onChange={(e) => {
              setDivision(e.target.value);
              setService("");
            }}
            className={inputClass}
          >
            <option value="multi-division">Not sure / Multi-division</option>
            {DIVISIONS.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.name} — {d.shortTagline}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="eq-service" className={labelClass}>
            Specific service (optional)
          </label>
          <select
            id="eq-service"
            value={service}
            onChange={(e) => setService(e.target.value)}
            disabled={serviceOptions.length === 0}
            className={`${inputClass} disabled:opacity-50`}
          >
            <option value="">
              {serviceOptions.length > 0
                ? "Select a focus area"
                : "Select a division first"}
            </option>
            {serviceOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="eq-location" className={labelClass}>
            City / site location
          </label>
          <input
            id="eq-location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Kolkata, Eastern India"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="eq-budget" className={labelClass}>
            Scope / engagement type
          </label>
          <select
            id="eq-budget"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className={inputClass}
          >
            {BUDGET_RANGES.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="eq-timeline" className={labelClass}>
            Preferred timeline
          </label>
          <select
            id="eq-timeline"
            value={timeline}
            onChange={(e) => setTimeline(e.target.value)}
            className={inputClass}
          >
            {TIMELINE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="eq-source" className={labelClass}>
            How did you hear about us? (optional)
          </label>
          <select
            id="eq-source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className={inputClass}
          >
            <option value="">Select an option</option>
            {DISCOVERY_SOURCES.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="eq-requirement" className={labelClass}>
          Project requirement <span className="text-[#E7C96D]">*</span>
        </label>
        <textarea
          id="eq-requirement"
          required
          rows={4}
          value={requirement}
          onChange={(e) => setRequirement(e.target.value)}
          placeholder="Briefly describe what you are trying to build, improve or execute..."
          className={inputClass}
        />
      </div>

      <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#939AA6]">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-white/25 bg-[#0A0C10] accent-[#D4AF37]"
        />
        <span>
          I give permission for ADXverse to store and use these details to
          respond to my enquiry in accordance with the{" "}
          <Link
            href="/privacy-policy"
            className="text-[#E7C96D] underline underline-offset-4 hover:text-white"
          >
            Privacy Policy
          </Link>
          .
        </span>
      </label>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-500/35 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-[4px] bg-[#F5F6F8] px-6 py-3 text-sm font-semibold text-[#0A0C0F] transition-all hover:bg-white disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              <span>Sending enquiry…</span>
            </>
          ) : (
            <>
              <span>Submit Enquiry</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </>
          )}
        </button>

        <p className="text-xs text-[#7D8593]">
          At least one contact method (email or phone) required.
        </p>
      </div>
    </form>
  );
}
