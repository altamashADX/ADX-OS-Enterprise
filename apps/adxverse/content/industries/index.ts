import type { Division } from "@/content/divisions";

export interface IndustryItem {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  tagline: string;
  metaTitle: string;
  metaDescription: string;
  summary: string;
  overview: string;
  challenges: string[];
  howAdxverseHelps: string[];
  relevantDivisions: Division["slug"][];
  commonNeeds: string[];
  executionNotes: string;
}

export const INDUSTRIES: IndustryItem[] = [
  {
    id: "manufacturing",
    slug: "manufacturing",
    name: "Manufacturing & Industrial",
    shortName: "Manufacturing",
    tagline: "Operational automation, B2B credibility and industrial site environments.",
    metaTitle: "Manufacturing & Industrial Solutions | ADXverse",
    metaDescription:
      "How ADXverse supports manufacturing and industrial businesses across AI workflow automation, B2B digital platforms, search visibility and facility signage.",
    summary:
      "Modernising B2B enquiry workflows, digital catalogues, internal operations and plant/office branding for industrial enterprises.",
    overview:
      "Manufacturers and industrial suppliers in Kolkata and Eastern India often rely on strong offline reputations while managing enquiries, quotations and distributor records through fragmented spreadsheets and messaging threads. ADXverse connects practical software, automation, B2B positioning and durable physical signage to close those operational gaps.",
    challenges: [
      "Slow turnaround on inbound RFQs and distributor enquiries across email, calls and WhatsApp.",
      "Outdated corporate websites that fail to communicate manufacturing capability to institutional buyers.",
      "Disconnected internal reporting across procurement, sales follow-ups and production coordination.",
      "Inconsistent plant, warehouse and exhibition signage across industrial sites.",
    ],
    howAdxverseHelps: [
      "Structuring RFQ intake, lead qualification and internal knowledge retrieval through ADX AI.",
      "Building fast B2B websites, product catalogues and CRM-connected portals through ADX Digital.",
      "Improving industrial search visibility and clear buyer messaging through ADX Growth.",
      "Delivering weather-resistant facility signage, wayfinding and safety graphics through ADX Nexus.",
    ],
    relevantDivisions: ["adx-ai", "adx-digital", "adx-growth", "adx-nexus"],
    commonNeeds: [
      "Lead qualification & quotation workflow support",
      "Custom B2B web platforms & API/CRM integrations",
      "B2B brand positioning, SEO & trade visibility",
      "Factory, office & trade-exhibition signage",
    ],
    executionNotes:
      "All industrial automation and software integrations are scoped around existing ERP/accounting APIs and verified approval rules. Facility signage is specified after on-site structural and safety review.",
  },
  {
    id: "retail",
    slug: "retail",
    name: "Retail & Commercial Showrooms",
    shortName: "Retail",
    tagline: "Storefront presence, spatial design and local-to-digital customer acquisition.",
    metaTitle: "Retail & Showroom Brand, Signage & Digital Solutions | ADXverse",
    metaDescription:
      "ADXverse connects storefront signage, ACP cladding, retail interior design, local SEO and enquiry-focused digital systems for retail brands and showrooms.",
    summary:
      "Connecting store environments, facade visibility, brand communication and digital discovery to convert footfall and online searches.",
    overview:
      "Retail businesses compete simultaneously on street visibility, in-store experience and local search discovery. Rather than coordinating separate vendors for fascia signage, showroom interiors, visual identity and digital campaigns, retailers can engage ADXverse as a coordinated partner across physical and digital touchpoints.",
    challenges: [
      "Exterior facades that lack evening legibility or weather durability.",
      "Showroom layouts that clutter product visibility or disrupt customer circulation.",
      "Weak local search presence when nearby shoppers look for categories or store hours.",
      "Disconnect between online brand imagery and the actual in-store environment.",
    ],
    howAdxverseHelps: [
      "Fabricating illuminated LED channel letters, ACP cladding and retail fascia through ADX Nexus.",
      "Planning showroom zoning, display fixtures, lighting and material palettes through ADX Studios.",
      "Building local SEO, campaign strategy and consistent brand communication through ADX Growth.",
      "Delivering fast e-commerce or catalogue websites and enquiry funnels through ADX Digital.",
    ],
    relevantDivisions: ["adx-nexus", "adx-studios", "adx-growth", "adx-digital"],
    commonNeeds: [
      "Storefront signage, LED branding & ACP cladding",
      "Spatial layout & display environment design",
      "Local SEO & Google Business Profile visibility",
      "Enquiry-ready landing pages & WhatsApp funnels",
    ],
    executionNotes:
      "Storefront and showroom rollouts account for landlord guidelines, mall or municipal working hours, electrical access and lighting samples approved before fabrication.",
  },
  {
    id: "hospitality",
    slug: "hospitality",
    name: "Hospitality & Food Businesses",
    shortName: "Hospitality",
    tagline: "Atmosphere-led interiors, exterior identity and frictionless guest discovery.",
    metaTitle: "Hospitality Design, Signage & Digital Growth | ADXverse",
    metaDescription:
      "How ADXverse supports hotels, restaurants, cafés and hospitality venues with interior design, signage, branding, local search and guest communication systems.",
    summary:
      "Creating memorable physical atmospheres backed by clear exterior identity, search visibility and streamlined guest communication.",
    overview:
      "Hospitality venues earn repeat business through cohesive atmosphere, intuitive wayfinding and effortless pre-visit discovery. ADXverse aligns spatial design, visual production, physical signage, local SEO and grounded guest enquiry assistance so every touchpoint reflects the venue accurately.",
    challenges: [
      "Coordinating lighting, finishes, signage and seating layouts across multiple site contractors.",
      "Low visibility in local search, maps and AI-assisted dining or stay recommendations.",
      "Repetitive guest inquiries about location, hours, events or bookings consuming staff time.",
      "Inconsistent visual identity across menus, exterior signs, photography and social channels.",
    ],
    howAdxverseHelps: [
      "Interior planning, lighting intent and material direction through ADX Studios.",
      "Exterior fascia, directional signage and architectural metal/acrylic elements through ADX Nexus.",
      "Visual identity, photography/video direction and local search optimisation through ADX Growth & ADX Studios.",
      "Websites and grounded inquiry assistants through ADX Digital & ADX AI.",
    ],
    relevantDivisions: ["adx-studios", "adx-nexus", "adx-growth", "adx-ai"],
    commonNeeds: [
      "Hospitality interior & lighting direction",
      "Exterior fascia, wayfinding & menu graphics",
      "Brand identity, photography & local search discovery",
      "Automated enquiry & reservation guidance",
    ],
    executionNotes:
      "Material palettes prioritise durability, cleanability and lighting warmth suited to high-footfall hospitality environments.",
  },
  {
    id: "real-estate",
    slug: "real-estate",
    name: "Real Estate, Construction & Infrastructure",
    shortName: "Real Estate",
    tagline: "Project identity, architectural visualisation, experience centres and site branding.",
    metaTitle: "Real Estate & Construction Branding, Interiors & Digital | ADXverse",
    metaDescription:
      "ADXverse supports developers, architects and infrastructure firms with project websites, 3D visualisation, experience-centre interiors and site signage.",
    summary:
      "Supporting developments from project identity and digital presentation through site signage, experience centres and interior coordination.",
    overview:
      "Real estate and infrastructure projects require consistent visual credibility across long sales and construction cycles. ADXverse supports developers and contractors from early launch identity and 3D visualisation through physical site hoardings, sales galleries, wayfinding and lead-qualification workflows.",
    challenges: [
      "Presenting unbuilt developments credibly before physical completion.",
      "Coordinating project websites, brochures, hoardings and sales-gallery interiors with one visual language.",
      "Handling high volumes of property inquiries with varying budgets and buyer timelines.",
      "Translating architectural drawings into durable exterior and podium wayfinding systems.",
    ],
    howAdxverseHelps: [
      "3D architectural visualisation, identity and creative direction through ADX Studios.",
      "Launch sites, interactive project portals and lead routing through ADX Digital & ADX AI.",
      "Campaign strategy, search visibility and buyer-focused content through ADX Growth.",
      "Site hoardings, fabricated landmarks, ACP cladding and wayfinding through ADX Nexus.",
    ],
    relevantDivisions: ["adx-nexus", "adx-studios", "adx-growth", "adx-digital"],
    commonNeeds: [
      "Project identity, 3D visualisation & digital showcases",
      "Site hoarding, wayfinding & fabricated landmarks",
      "Experience-centre interior planning",
      "Lead qualification & CRM enquiry routing",
    ],
    executionNotes:
      "All public property statements, area specifications and regulatory disclosures are published strictly from client-approved documentation.",
  },
  {
    id: "healthcare",
    slug: "healthcare",
    name: "Healthcare & Diagnostics",
    shortName: "Healthcare",
    tagline: "Accessible wayfinding, trustworthy digital presence and structured patient enquiries.",
    metaTitle: "Healthcare Wayfinding, Websites & Automation | ADXverse",
    metaDescription:
      "Practical wayfinding signage, accessible websites, local search hygiene and grounded enquiry assistance for clinics, hospitals and diagnostic centres.",
    summary:
      "Prioritising clear navigation, calm environments, reliable online information and privacy-conscious enquiry routing for healthcare providers.",
    overview:
      "Patients and visitors navigate healthcare spaces under time pressure and uncertainty. Clear physical wayfinding, fast mobile websites, accurate local listings and disciplined information assistants reduce friction for both visitors and administrative staff.",
    challenges: [
      "Confusing multi-floor navigation and inconsistent department signage.",
      "Slow or outdated websites that obscure doctor schedules, locations or services on mobile.",
      "Front-desk teams overwhelmed by repetitive directional and operational questions.",
      "Balancing helpful digital communication with strict privacy and accuracy boundaries.",
    ],
    howAdxverseHelps: [
      "High-contrast directory boards, ADA-mindful layouts and department wayfinding through ADX Nexus.",
      "Clean, mobile-first informational websites and service directories through ADX Digital.",
      "Local search hygiene and clear factual content through ADX Growth.",
      "Strictly grounded non-diagnostic visitor Q&A and appointment routing through ADX AI.",
    ],
    relevantDivisions: ["adx-nexus", "adx-digital", "adx-growth", "adx-ai"],
    commonNeeds: [
      "Campus wayfinding & directory signage systems",
      "Fast, mobile-first hospital or clinic websites",
      "Local search visibility & accurate NAP consistency",
      "Non-diagnostic visitor assistance & enquiry routing",
    ],
    executionNotes:
      "Any AI assistant in healthcare scope is strictly limited to approved administrative and navigational facts—never medical advice, triage or diagnosis.",
  },
  {
    id: "education",
    slug: "education",
    name: "Education & Institutions",
    shortName: "Education",
    tagline: "Campus identity, admissions clarity and durable institutional infrastructure.",
    metaTitle: "Education & Institutional Digital, Signage & Spatial Solutions | ADXverse",
    metaDescription:
      "How ADXverse supports schools, colleges, coaching institutes and training centres with websites, admissions workflows, branding and campus signage.",
    summary:
      "Helping educational institutions present clear programme information, streamline admissions enquiries and maintain cohesive campus environments.",
    overview:
      "Educational institutions communicate simultaneously with students, parents, faculty and external partners. ADXverse brings together structured websites, admissions-enquiry workflows, campus wayfinding and clean interior environments built for high daily footfall.",
    challenges: [
      "Hard-to-navigate websites where admission dates, fees and courses are buried in PDFs.",
      "Seasonal surges of repetitive admissions questions across phones and messaging apps.",
      "Aging campus signage and inconsistent branding across buildings and event halls.",
      "Limited internal capacity to update digital notices and search-visible programme pages.",
    ],
    howAdxverseHelps: [
      "Accessible institutional websites and programme portals through ADX Digital.",
      "Admissions enquiry routing and approved-FAQ assistants through ADX AI.",
      "Brand communication, search visibility and campaign planning through ADX Growth.",
      "Durable campus signage, auditorium branding and spatial planning through ADX Nexus & ADX Studios.",
    ],
    relevantDivisions: ["adx-digital", "adx-nexus", "adx-growth", "adx-ai"],
    commonNeeds: [
      "Programme-first websites & admissions enquiry forms",
      "Campus wayfinding, notice boards & facade signage",
      "Search visibility for courses & regional discovery",
      "Approved-content admissions assistants",
    ],
    executionNotes:
      "Institutional signage and interior finishes are selected for durability, legibility and ease of updating across academic cycles.",
  },
  {
    id: "corporate-commercial",
    slug: "corporate-commercial",
    name: "Corporate & Commercial Spaces",
    shortName: "Corporate",
    tagline: "Headquarters architecture, digital platforms and connected internal systems.",
    metaTitle: "Corporate Interiors, Signage, Web & AI Systems | ADXverse",
    metaDescription:
      "Unifying corporate office design, signage, flagship websites, internal software and AI workflow automation for enterprises and commercial teams.",
    summary:
      "Unifying workspace architecture, signage, digital systems and internal workflow automation for headquarters and multi-site offices.",
    overview:
      "Growing corporate organisations often outgrow both their physical office environments and their digital tooling simultaneously. ADXverse connects spatial planning, architectural fabrication, flagship websites, internal applications and AI-assisted knowledge workflows around clear accountability.",
    challenges: [
      "Fragmented vendors delivering interiors, reception signage, web presence and IT tooling separately.",
      "Websites and pitch decks that lag behind the company's actual scale and capabilities.",
      "Internal knowledge scattered across drives, slide decks and chat histories.",
      "Procurement teams needing transparent specifications and realistic milestone planning.",
    ],
    howAdxverseHelps: [
      "Commercial office interiors, lighting and acoustic zoning through ADX Studios.",
      "Reception logos, glass graphics, metal fabrication and wayfinding through ADX Nexus.",
      "Enterprise websites, dashboards and API integrations through ADX Digital.",
      "Internal assistants, document workflows and automation through ADX AI.",
    ],
    relevantDivisions: ["adx-studios", "adx-nexus", "adx-digital", "adx-ai"],
    commonNeeds: [
      "Commercial interior planning & reception identity",
      "Wayfinding, corporate signage & environmental graphics",
      "Corporate websites & internal web platforms",
      "AI-assisted enquiry routing & knowledge retrieval",
    ],
    executionNotes:
      "Multi-division engagements use unified milestones, clearly separated commercial bills of quantities and single-point coordination.",
  },
  {
    id: "startups-msmes",
    slug: "startups-msmes",
    name: "Startups, MSMEs & Professional Services",
    shortName: "Startups & MSMEs",
    tagline: "Practical foundations to build credibility, automate operations and scale cleanly.",
    metaTitle: "MSME & Startup Digital, AI, Branding & Workspace Solutions | ADXverse",
    metaDescription:
      "Helping Indian MSMEs, founders and professional firms build strong digital credibility, automate repetitive work and scale with repeatable business systems.",
    summary:
      "Helping growing Eastern India and pan-India businesses modernise digital presence, automate repetitive workflows and strengthen brand credibility.",
    overview:
      "Indian MSMEs and emerging ventures are ADXverse's foundational starting market. Owners rarely need bloated consulting decks—they need sharp positioning, reliable websites, practical automation that saves real staff hours, and physical environments that match the ambition of the business.",
    challenges: [
      "High dependency on founder effort for answering inquiries, preparing quotes and managing updates.",
      "Spending on disjointed freelancers without coherent brand positioning or technical quality.",
      "Struggling to stand out credibly when pitching larger corporate or institutional clients.",
      "Needing phased, commercially sensible investment tied to immediate priorities.",
    ],
    howAdxverseHelps: [
      "Focused brand positioning, SEO foundations and lead-generation funnels through ADX Growth.",
      "Fast, maintainable websites, MVPs and custom tools through ADX Digital.",
      "High-leverage enquiry and workflow automation starting with one clear bottleneck through ADX AI.",
      "Compact office branding, signage and spatial identity through ADX Nexus & ADX Studios.",
    ],
    relevantDivisions: ["adx-ai", "adx-growth", "adx-digital", "adx-studios"],
    commonNeeds: [
      "Clear brand positioning & corporate digital presence",
      "Practical AI workflow automation for lean teams",
      "Custom web apps, dashboards & SaaS MVPs",
      "Office signage & studio workspace design",
    ],
    executionNotes:
      "Engagements can start with a single focused phase and expand only when initial deliverables prove practical operational or commercial value.",
  },
];

export const INDUSTRY_BY_SLUG = new Map(INDUSTRIES.map((ind) => [ind.slug, ind]));

export function getIndustryBySlug(slug: string): IndustryItem | undefined {
  return INDUSTRY_BY_SLUG.get(slug);
}
