import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { ADXVERSE } from "@/lib/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Privacy Policy & ADX Bot Notice | ADXverse",
  description:
    "How ADXverse handles website enquiry information, explicit consent, ADX Bot AI disclosures and data deletion requests.",
  path: "/privacy-policy",
});

export default function PrivacyPolicyPage() {
  return (
    <div className="bg-[#08090B] pt-24 pb-24 sm:pt-28">
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Privacy Policy", path: "/privacy-policy" },
          ]}
        />

        <h1 className="text-hero-gradient mt-10 text-4xl font-light tracking-[-0.02em] sm:text-5xl">
          Privacy Policy &amp; ADX Bot AI Notice
        </h1>
        <p className="mt-4 text-sm text-[#939AA6]">
          Last updated: December 2026
        </p>

        <div className="mt-10 space-y-8 text-sm leading-[1.75] text-[#C8CCD4]">
          <section className="surface-panel rounded-xl p-6 sm:p-8">
            <h2 className="text-lg font-medium text-white">1. Enquiry Information</h2>
            <p className="mt-3">
              When you submit the website enquiry form or request a human
              handoff through ADX Bot, we collect only the details you choose to
              provide (such as name, company, email or phone, division, site
              location and project requirement) together with explicit consent
              so the ADXverse team can respond to your enquiry.
            </p>
          </section>

          <section className="surface-panel rounded-xl p-6 sm:p-8">
            <h2 className="text-lg font-medium text-white">2. ADX Bot AI Disclosure</h2>
            <p className="mt-3">
              ADX Bot is an AI-powered assistant grounded in approved ADXverse
              information. It does not invent prices, timelines, client names or
              contractual commitments. Please do not enter passwords, payment
              credentials or sensitive personal documents into the chat window.
            </p>
            <p className="mt-3">
              If an external language model provider is configured server-side,
              only the conversation context needed to answer your question is
              transmitted over HTTPS. Visitor conversations are not used to train
              ADXverse models without explicit permission.
            </p>
          </section>

          <section className="surface-panel rounded-xl p-6 sm:p-8">
            <h2 className="text-lg font-medium text-white">3. Analytics &amp; Privacy</h2>
            <p className="mt-3">
              When configured, privacy-respecting analytics events record page
              and interaction categories (such as division views or form
              submissions). Names, email addresses, phone numbers and chat
              transcripts are never sent into analytics event parameters.
            </p>
          </section>

          <section className="surface-panel rounded-xl p-6 sm:p-8">
            <h2 className="text-lg font-medium text-white">
              4. Retention, Deletion &amp; Contact
            </h2>
            <p className="mt-3">
              Enquiry details are retained only as long as reasonably required
              to respond to and manage the business conversation. To request
              access, correction or deletion of information you submitted, write
              to{" "}
              <a
                href={ADXVERSE.contact.publicEmailHref}
                className="text-[#E7C96D] underline underline-offset-4 hover:text-white"
              >
                {ADXVERSE.contact.publicEmail}
              </a>{" "}
              or reach us at {ADXVERSE.contact.address.full}.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
