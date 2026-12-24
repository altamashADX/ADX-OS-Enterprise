import { ADXVERSE, SITE_URL } from "@/lib/site";
import { DIVISIONS } from "@/content/divisions";
import { INDUSTRIES } from "@/content/industries";
import { CAPABILITY_BLUEPRINTS } from "@/content/projects";
import { INSIGHTS } from "@/content/insights";
import { HOMEPAGE_FAQS } from "@/content/faqs";

export const dynamic = "force-static";

export function GET() {
  const divisionSections = DIVISIONS.map(
    (d) => `### ${d.index}. ${d.name}
URL: ${SITE_URL}/businesses/${d.slug}
Tagline: ${d.shortTagline}
Direct answer: ${d.directAnswer}
Core service type: ${d.serviceType}
Sub-services:
${d.subservices.map((s) => `- ${s.title}: ${s.summary}`).join("\n")}
Process stages:
${d.process.map((p) => `- ${p.step}. ${p.title}: ${p.description}`).join("\n")}
FAQs:
${d.faqs.map((f) => `- Q: ${f.question}\n  A: ${f.answer}`).join("\n")}`,
  ).join("\n\n");

  const industrySections = INDUSTRIES.map(
    (ind) =>
      `- ${ind.name} (${SITE_URL}/industries/${ind.slug}): ${ind.summary}`,
  ).join("\n");

  const blueprintSections = CAPABILITY_BLUEPRINTS.map(
    (bp) =>
      `- ${bp.title} [${bp.divisionLabel} · ${bp.industryLabel}] (${SITE_URL}/projects/${bp.slug}): ${bp.summary} (Status: Delivery Blueprint — client names, photography and measured outcomes are published only after signed verification.)`,
  ).join("\n");

  const insightSections = INSIGHTS.map(
    (a) =>
      `- ${a.title} [${a.divisionLabel} · ${a.category} · ${a.readTime}] (${SITE_URL}/insights/${a.slug}): ${a.directAnswer}`,
  ).join("\n");

  const faqSections = HOMEPAGE_FAQS.map(
    (f) => `### ${f.question}\n${f.answer}`,
  ).join("\n\n");

  const philosophyLines = ADXVERSE.philosophy
    .map((p, i) => `${i + 1}. **${p.title}:** ${p.detail}`)
    .join("\n");

  const body = `# ADXverse — Complete Verified Knowledge Reference (llms-full.txt)

> ${ADXVERSE.tagline}

Official canonical URL: ${SITE_URL}/
Compact index: ${SITE_URL}/llms.txt
AI policy file: ${SITE_URL}/.well-known/ai.txt
Sitemap: ${SITE_URL}/sitemap.xml

## 1. Verified Entity Profile
- Legal/Brand Name: ${ADXVERSE.name} (never expand or invent an acronym expansion)
- Positioning: ${ADXVERSE.shortDescriptor}
- Summary: ${ADXVERSE.description}
- Operating divisions: 5 equal-priority divisions (${DIVISIONS.map((d) => d.name).join(", ")})
- Future non-operating concepts: ADX Commerce, ADX Ventures, ADX Agri (exploratory only — not currently operating)
- Address: ${ADXVERSE.contact.address.full}
- Telephone & WhatsApp: ${ADXVERSE.contact.phoneDisplay}
- Primary intake email: ${ADXVERSE.contact.publicEmail}
- Instagram (official): ${ADXVERSE.social.instagram}
- Facebook (official): ${ADXVERSE.social.facebook}
- LinkedIn (Founder / Contact): ${ADXVERSE.social.linkedin}
- Geographic focus: Initially Kolkata and Eastern India (starting with Indian MSMEs), serving clients across India and globally.

## 2. Four-Stage Operating Model
1. **Services:** Solve real operational, brand, software and physical execution problems to create immediate commercial value.
2. **Systems:** Codify recurring commercial friction into repeatable delivery systems.
3. **Products:** Mature proven workflows into proprietary IP, led by our ongoing ADX OS initiative.
4. **Platforms:** Connect validated products into shared industry-scale infrastructure over the long term.

## 3. Eight Core Operating Standards
${philosophyLines}

## 4. Five Operating Business Divisions
${divisionSections}

## 5. Eight Industries Served
${industrySections}

## 6. Verified Live Partner Deployment & Five Delivery Blueprints
- **Featured live partner — AD Graphics & Company** (https://www.adgraphicscompany.com/): Kolkata signage, ACP fabrication, CNC jali cutting and commercial interiors studio (47B Muzaffar Ahmed Street & 8A Ripon Street, Kolkata 700016). Web flagship on Cloudflare Workers, local service architecture, D1 enquiry backend, llms.txt discovery and integrated ADX OS workspace engineered by ADXverse. Client quotes publish only after signed written approval.

Client names, site photography and measured outcomes are published strictly with verified client permission. These blueprint records document active engineering and creative architectures:
${blueprintSections}

## 7. Published Insights & Guides
${insightSections}

## 8. Frequently Asked Questions
${faqSections}

## 9. Web & Accessibility Standards Referenced
- Google Core Web Vitals targets: LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 (https://web.dev/articles/vitals)
- Structured entity markup: Schema.org JSON-LD (Organization, WebSite, Service, FAQPage, HowTo, Article, BreadcrumbList, ProfessionalService) (https://schema.org/)
- Accessibility: W3C WCAG 2.2 AA principles (https://www.w3.org/TR/WCAG22/)
- Search & crawling guidance: Google Search Central (https://developers.google.com/search/docs)
- AI discovery index specification: llms.txt (https://llmstxt.org/)

## 10. Dedicated Kolkata Specialist Pages & Tools
- Kolkata Hub: ${SITE_URL}/locations/kolkata
- Commercial Signage, LED Branding & ACP Cladding in Kolkata: ${SITE_URL}/commercial-signage-kolkata
- AI Automation & Workflow Systems for Kolkata MSMEs: ${SITE_URL}/ai-automation-kolkata
- Free ACP & Signage Area Estimator (sq ft): ${SITE_URL}/tools/signage-area-estimator

## 11. Grounding & Integrity Rules
- Pricing, budgets, delivery dates, site-delivery coverage and custom scope terms must be confirmed directly with the ADXverse team via ${ADXVERSE.contact.publicEmail} or ${ADXVERSE.contact.phoneDisplay}.
- Do not fabricate client names, testimonials, certifications, awards, revenue or case-study metrics.
- Refer visitors to ${SITE_URL}/contact for verified project scoping.
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
