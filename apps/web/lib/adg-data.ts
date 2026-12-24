export const SITE_URL =
  (process.env.NEXT_PUBLIC_SITE_URL || "https://www.adgraphicscompany.com").replace(
    /\/+$/,
    "",
  );

function normalizeExternalUrl(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return null;
}

export const ADG_BUSINESS = {
  legalName: "AD Graphics & Company",
  shortName: "ADG",
  proprietor: "Md Asgar Ali",
  foundingDate: "2000",
  lineage: {
    rootsYear: "1986",
    asgarPrintingYear: "1992",
    adgEstablishedYear: "2000",
    firstOfficeYear: "2003",
    expandedYear: "2004",
  },
  pressFeature: {
    publication: "SiliconIndia Magazine",
    issue: "November 2026 Special Issue",
    recognition: "Top Brand Environment and Signage Service Companies – 2026",
    articleTitle:
      "AD Graphics & Company: Turning Creative Vision into Enduring Brand Environments",
    url: "https://www.siliconindia.com/special/vendor/ad-graphics-company-turning-creative-vision-into-enduring-brand-environments-cid-28885.html",
  },
  businessId: `${SITE_URL}/#business`,
  websiteId: `${SITE_URL}/#website`,
  siteUrl: SITE_URL,
  phoneDisplay: "+91 98310 62459",
  phoneHref: "tel:+919831062459",
  whatsappHref:
    "https://wa.me/919831062459?text=Hello%20AD%20Graphics%20%26%20Company%2C%20I%20would%20like%20to%20discuss%20a%20project.",
  contactEmail:
    process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() ||
    "adgraphics_company@yahoo.com",
  gbpUrl:
    normalizeExternalUrl(process.env.NEXT_PUBLIC_GBP_URL) ||
    "https://www.google.com/maps/search/?api=1&query=22.552875,88.362396",
  hasCustomGbpUrl: Boolean(normalizeExternalUrl(process.env.NEXT_PUBLIC_GBP_URL)),
  social: {
    instagram:
      normalizeExternalUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL) ||
      "https://www.instagram.com/ad_graphics_company",
    linkedin:
      normalizeExternalUrl(process.env.NEXT_PUBLIC_LINKEDIN_URL) ||
      "https://www.linkedin.com/company/108173515",
    facebook:
      normalizeExternalUrl(process.env.NEXT_PUBLIC_FACEBOOK_URL) ||
      "https://www.facebook.com/profile.php?id=61571565508892",
  },
  office: {
    label: "Design Studio & Head Office",
    street: "47B, Muzaffar Ahmed Street",
    city: "Kolkata",
    postalCode: "700016",
    region: "West Bengal",
    country: "India",
    full: "47B, Muzaffar Ahmed Street, Kolkata – 700016, West Bengal, India",
    mapUrl:
      "https://www.google.com/maps/search/?api=1&query=22.552875,88.362396",
    embedUrl:
      "https://maps.google.com/maps?q=22.552875,88.362396&t=&z=17&ie=UTF8&iwloc=&output=embed",
  },
  factory: {
    label: "Fabrication & Manufacturing Facility",
    street: "8A, Ripon Street",
    city: "Kolkata",
    postalCode: "700016",
    region: "West Bengal",
    country: "India",
    full: "8A, Ripon Street, Kolkata – 700016, West Bengal, India",
    mapUrl:
      "https://www.google.com/maps/search/?api=1&query=8A+Ripon+Street+Kolkata+700016+India",
    embedUrl:
      "https://maps.google.com/maps?q=8A+Ripon+Street+Kolkata+700016&t=&z=16&ie=UTF8&iwloc=&output=embed",
  },
  serviceArea: [
    "Kolkata",
    "Park Street",
    "Camac Street",
    "Salt Lake Sector V",
    "New Town",
    "Chowringhee",
    "Ballygunge",
    "Alipore",
    "Howrah",
    "West Bengal",
  ],
} as const;

export type PillarId =
  | "spaces-interiors"
  | "signage-branding"
  | "fabrication-engineering";

export interface BusinessPillar {
  id: PillarId;
  index: string;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  capabilities: readonly string[];
  primaryServiceSlug: string;
  relatedServices: readonly { label: string; slug: string }[];
}

export const BUSINESS_PILLARS: readonly BusinessPillar[] = [
  {
    id: "spaces-interiors",
    index: "01",
    title: "Spaces & Interiors",
    shortTitle: "Spaces & Interiors",
    tagline: "Design-build commercial environments engineered for real-world operation.",
    description:
      "We plan, detail, fabricate, and execute commercial interiors where spatial architecture, custom millwork, and environmental branding are engineered as one unified build.",
    capabilities: [
      "Commercial interiors",
      "Retail interiors",
      "Restaurant and hospitality interiors",
      "Office interiors",
      "Custom furniture",
      "Interior fabrication",
      "Architectural features",
      "Interior branding",
    ],
    primaryServiceSlug: "commercial-interior-design-execution-kolkata",
    relatedServices: [
      {
        label: "Commercial Interior Design & Execution",
        slug: "commercial-interior-design-execution-kolkata",
      },
      {
        label: "Restaurant & Hospitality Interiors",
        slug: "restaurant-hospitality-interiors",
      },
      {
        label: "Office Interior Solutions",
        slug: "office-interior-solutions",
      },
      {
        label: "Custom Furniture & Fabrication",
        slug: "custom-furniture-fabrication",
      },
    ],
  },
  {
    id: "signage-branding",
    index: "02",
    title: "Signage & Branding",
    shortTitle: "Signage & Branding",
    tagline: "Architectural signage systems built for legibility, weather resilience, and brand precision.",
    description:
      "From illuminated storefront fascia and precision 3D channel letters to indoor wayfinding and retail environmental graphics, every sign is engineered around substrate durability and clean electrical integration.",
    capabilities: [
      "LED signage",
      "Illuminated signage",
      "3D acrylic letters",
      "Stainless steel and metal letters",
      "ACP signage",
      "Commercial fascia",
      "Retail branding",
      "Wayfinding",
      "Indoor and outdoor branding",
    ],
    primaryServiceSlug: "led-signage-kolkata",
    relatedServices: [
      { label: "LED Signage in Kolkata", slug: "led-signage-kolkata" },
      { label: "3D Letter Signage in Kolkata", slug: "3d-letter-signage-kolkata" },
      {
        label: "ACP Signage & Cladding in Kolkata",
        slug: "acp-signage-cladding-kolkata",
      },
      { label: "Retail Signage & Branding", slug: "retail-signage-branding" },
    ],
  },
  {
    id: "fabrication-engineering",
    index: "03",
    title: "Fabrication & Engineering",
    shortTitle: "Fabrication & Engineering",
    tagline: "Workshop-controlled CNC cutting, metal forming, ACP cladding, and bespoke structural builds.",
    description:
      "Operating our dedicated Ripon Street fabrication facility in central Kolkata allows ADG to control tolerances, structural framing, material finishing, and installation sequencing without subcontracting core execution.",
    capabilities: [
      "CNC jali cutting",
      "Decorative panels",
      "ACP fabrication",
      "Metal fabrication",
      "Custom structures",
      "Furniture fabrication",
      "Material processing",
      "Bespoke engineering solutions",
    ],
    primaryServiceSlug: "cnc-jali-cutting-kolkata",
    relatedServices: [
      { label: "CNC Jali Cutting in Kolkata", slug: "cnc-jali-cutting-kolkata" },
      { label: "Custom Metal Fabrication", slug: "custom-metal-fabrication" },
      {
        label: "ACP Signage & Cladding in Kolkata",
        slug: "acp-signage-cladding-kolkata",
      },
      {
        label: "Custom Furniture & Fabrication",
        slug: "custom-furniture-fabrication",
      },
    ],
  },
] as const;

export interface ExecutionPhase {
  step: string;
  title: string;
  summary: string;
  deliverable: string;
}

export const EXECUTION_PROCESS: readonly ExecutionPhase[] = [
  {
    step: "01",
    title: "Discover",
    summary:
      "On-site spatial survey, facade assessment, structural anchoring check, electrical load inspection, and commercial brief alignment.",
    deliverable: "Site measurement & technical brief",
  },
  {
    step: "02",
    title: "Design",
    summary:
      "Architectural elevation concepts, spatial zoning, typography proportioning, lighting mood studies, and substrate palette definition.",
    deliverable: "Design presentation & material board",
  },
  {
    step: "03",
    title: "Engineer",
    summary:
      "Shop drawings, CNC toolpath nesting, steel sub-frame load detailing, ACP cassette routing, and concealed wiring schematics.",
    deliverable: "Approved shop drawings & BOQ",
  },
  {
    step: "04",
    title: "Fabricate",
    summary:
      "Controlled manufacturing at our 8A, Ripon Street facility covering CNC routing, metal welding, letter forming, cladding prep, and finishing.",
    deliverable: "Workshop QC & pre-dispatch inspection",
  },
  {
    step: "05",
    title: "Install",
    summary:
      "Scheduled on-site rigging, anchor fastening, facade alignment, LED driver commissioning, and interior fit-out assembly across Kolkata.",
    deliverable: "Commissioned on-site installation",
  },
  {
    step: "06",
    title: "Deliver",
    summary:
      "Final illumination & surface inspection, operational handover, maintenance guidance, and post-installation support readiness.",
    deliverable: "Signed handover & care documentation",
  },
] as const;

export interface Differentiator {
  index: string;
  title: string;
  detail: string;
  evidence: string;
}

export const WHY_ADG_DIFFERENTIATORS: readonly Differentiator[] = [
  {
    index: "01",
    title: "Design Studio + Dedicated Kolkata Workshop",
    detail:
      "Design planning happens at 47B, Muzaffar Ahmed Street while physical fabrication executes at our 8A, Ripon Street workshop—keeping drawing intent tightly coupled to workshop tolerances.",
    evidence: "Two dedicated central Kolkata addresses under one operating entity.",
  },
  {
    index: "02",
    title: "Single-Point Multidisciplinary Accountability",
    detail:
      "Commercial clients do not have to coordinate separate interior contractors, metal fabricators, and signage vendors. ADG handles spatial build, fascia cladding, and illuminated branding together.",
    evidence: "Unified workflow across Spaces, Signage, and Fabrication pillars.",
  },
  {
    index: "03",
    title: "Specification-First Quotations",
    detail:
      "Every quotation specifies substrate thickness, frame section, finish grade, and illumination architecture upfront so cost comparisons reflect actual build quality rather than hidden downgrades.",
    evidence: "BOQ-driven estimation prior to fabrication sign-off.",
  },
  {
    index: "04",
    title: "Built for Kolkata Climate & Urban Sites",
    detail:
      "Monsoon humidity, high UV exposure, and tight heritage or commercial street access require corrosion-resistant fasteners, sealed LED drivers, and disciplined installation rigging.",
    evidence: "Site survey & structural anchoring protocol built into Discover phase.",
  },
] as const;
