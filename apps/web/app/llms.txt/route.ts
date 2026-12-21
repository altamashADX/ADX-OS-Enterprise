import { NextResponse } from "next/server";
import { ADG_BUSINESS, BUSINESS_PILLARS, SITE_URL } from "@/lib/adg-data";
import {
  PORTFOLIO_DOSSIERS,
  TECHNICAL_INSIGHTS,
} from "@/lib/projects-and-insights";
import { PRIORITY_SERVICES } from "@/lib/services-catalog";

export async function GET() {
  const lines: string[] = [
    `# ${ADG_BUSINESS.legalName} (${ADG_BUSINESS.shortName})`,
    "",
    `> ${ADG_BUSINESS.legalName} is a multidisciplinary design, signage, precision fabrication, and commercial interior execution company based in Kolkata, West Bengal, India.`,
    "",
    "## Verified Company Details",
    `- Website: ${SITE_URL}/`,
    `- Founder & Proprietor: ${ADG_BUSINESS.proprietor}`,
    `- Executive Director: ${ADG_BUSINESS.executiveDirector}`,
    `- Verified Lineage: Commercial roots in Kolkata since ${ADG_BUSINESS.lineage.rootsYear}; Asgar Printing established ${ADG_BUSINESS.lineage.asgarPrintingYear}; ${ADG_BUSINESS.legalName} established ${ADG_BUSINESS.lineage.adgEstablishedYear} (first office ${ADG_BUSINESS.lineage.firstOfficeYear}, expanded into full signage and brand environments in ${ADG_BUSINESS.lineage.expandedYear}).`,
    `- Third-Party Editorial Recognition: [${ADG_BUSINESS.pressFeature.recognition} — ${ADG_BUSINESS.pressFeature.publication} (${ADG_BUSINESS.pressFeature.issue})](${ADG_BUSINESS.pressFeature.url})`,
    `- Design Studio & Office: ${ADG_BUSINESS.office.full} (${ADG_BUSINESS.office.mapUrl})`,
    `- Fabrication Facility: ${ADG_BUSINESS.factory.full} (${ADG_BUSINESS.factory.mapUrl})`,
    `- Google Maps / Business Profile: ${ADG_BUSINESS.gbpUrl}`,
    `- Phone / WhatsApp: ${ADG_BUSINESS.phoneDisplay}`,
    ...(ADG_BUSINESS.contactEmail
      ? [`- Email: ${ADG_BUSINESS.contactEmail}`]
      : []),
    ...(ADG_BUSINESS.social.instagram
      ? [`- Instagram: ${ADG_BUSINESS.social.instagram}`]
      : []),
    ...(ADG_BUSINESS.social.linkedin
      ? [`- LinkedIn: ${ADG_BUSINESS.social.linkedin}`]
      : []),
    ...(ADG_BUSINESS.social.facebook
      ? [`- Facebook: ${ADG_BUSINESS.social.facebook}`]
      : []),
    `- Primary Service Market: ${ADG_BUSINESS.serviceArea.join(", ")}`,
    "",
    "## Strategic Business Pillars",
    ...BUSINESS_PILLARS.map(
      (pillar) =>
        `- **${pillar.title}**: ${pillar.capabilities.join(", ")}.`,
    ),
    "",
    "## Core Public Pages",
    `- [Home](${SITE_URL}/): Overview of ADG positioning, capabilities, process, and enquiry desk.`,
    `- [About ADG](${SITE_URL}/about): Multidisciplinary design-and-build thesis and operating principles.`,
    `- [Our Studio & Workshop](${SITE_URL}/studio): 47B, Muzaffar Ahmed Street studio and 8A Ripon Street manufacturing facility.`,
    `- [Capabilities](${SITE_URL}/capabilities): Complete Spaces, Signage, and Fabrication capability matrix.`,
    `- [Selected Projects](${SITE_URL}/projects): Engineering dossiers across ADG's three pillars.`,
    `- [Gallery Archive](${SITE_URL}/gallery): Elevation studies and workshop visual archive.`,
    `- [FAQs](${SITE_URL}/faqs): Buyer answers on substrates, quoting, site surveys, and installation.`,
    `- [Contact](${SITE_URL}/contact): Direct Kolkata addresses, phone, WhatsApp, and enquiry form.`,
    `- [Request a Quote](${SITE_URL}/quote): Detailed technical RFQ submission with drawing upload.`,
    "",
    "## Priority Services (Kolkata & West Bengal)",
    ...PRIORITY_SERVICES.map(
      (srv) => `- [${srv.title}](${SITE_URL}/services/${srv.slug}): ${srv.summary}`,
    ),
    "",
    "## Build Dossiers",
    ...PORTFOLIO_DOSSIERS.map(
      (prj) => `- [${prj.title}](${SITE_URL}/projects/${prj.slug}): ${prj.brief}`,
    ),
    "",
    "## Technical Insights",
    ...TECHNICAL_INSIGHTS.map(
      (ins) => `- [${ins.title}](${SITE_URL}/insights/${ins.slug}): ${ins.excerpt}`,
    ),
    "",
    "## Technology Partner",
    "- Website, SEO architecture & ADX OS workspace engineered by [ADXverse](https://adxverse.com/) (ADX Digital, Kolkata).",
    "",
  ];

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
