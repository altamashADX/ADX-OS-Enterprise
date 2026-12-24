import { ADXVERSE, SITE_URL } from "@/lib/site";
import { DIVISIONS } from "@/content/divisions";
import { INDUSTRIES } from "@/content/industries";
import { INSIGHTS } from "@/content/insights";

export const dynamic = "force-static";

export function GET() {
  const divisionLines = DIVISIONS.map(
    (d) => `- ${d.name}: ${SITE_URL}/businesses/${d.slug} — ${d.shortTagline}`,
  ).join("\n");

  const industryLines = INDUSTRIES.map(
    (ind) => `- ${ind.name}: ${SITE_URL}/industries/${ind.slug}`,
  ).join("\n");

  const insightLines = INSIGHTS.map(
    (a) => `- ${a.title}: ${SITE_URL}/insights/${a.slug}`,
  ).join("\n");

  const body = `# ADXverse

> ${ADXVERSE.tagline}

${ADXVERSE.description}

Official website: ${SITE_URL}/

## About
${SITE_URL}/about
ADXverse operates through five equal-priority divisions while developing repeatable systems and proprietary initiatives such as ADX OS. Exploratory future concepts (ADX Commerce, ADX Ventures, ADX Agri) are not currently operating divisions.

## Business divisions (five currently operating)
${divisionLines}

## Industries served
${industryLines}

## Projects, verified partner & delivery blueprints
${SITE_URL}/projects
- Featured live partner deployment: AD Graphics & Company (https://www.adgraphicscompany.com/) — signage, ACP fabrication, CNC jali cutting & commercial interiors studio in Kolkata, web flagship & ADX OS workspace engineered by ADXverse.
Client quotes and measured outcomes are published strictly with verified client permission.

## Insights
${insightLines}

## Kolkata presence & specialist pages
${SITE_URL}/locations/kolkata
- Commercial Signage & ACP Cladding Kolkata: ${SITE_URL}/commercial-signage-kolkata
- AI Automation for Kolkata MSMEs: ${SITE_URL}/ai-automation-kolkata
- Free ACP & Signage Area Estimator (sq ft): ${SITE_URL}/tools/signage-area-estimator

## Contact (verified)
${SITE_URL}/contact
- Address: ${ADXVERSE.contact.address.full}
- Telephone & WhatsApp: ${ADXVERSE.contact.phoneDisplay}
- Email: ${ADXVERSE.contact.publicEmail}
- Instagram: ${ADXVERSE.social.instagram}
- Facebook: ${ADXVERSE.social.facebook}
- LinkedIn (Founder / Contact): ${ADXVERSE.social.linkedin}

## Geographic focus
Initially Kolkata and Eastern India (starting with Indian MSMEs), with broader Indian and international ambition.

## Important integrity note
Service availability, pricing, project examples, timelines and credentials should be verified on the relevant pages or confirmed directly with the ADXverse team.
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
