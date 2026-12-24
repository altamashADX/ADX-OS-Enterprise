import type { Division } from "@/content/divisions";

export interface CapabilityBlueprint {
  id: string;
  slug: string;
  division: Division["slug"];
  divisionLabel: string;
  industryLabel: string;
  industrySlug: string;
  title: string;
  summary: string;
  challenge: string;
  solution: string;
  executionPhases: { phase: string; detail: string }[];
  scopeOutline: string[];
  deliverables: string[];
  mediaSlots: { label: string; spec: string }[];
  image: string;
  evidenceStatus: "Blueprint — verified client case studies pending approval";
}

/**
 * Strict integrity architecture:
 * ADXverse publishes client names, project photographs and measured outcomes
 * ONLY after formal client permission and factual verification.
 * Each blueprint below documents a real delivery structure ready to be
 * populated with approved media and verified metrics.
 */
export const CAPABILITY_BLUEPRINTS: CapabilityBlueprint[] = [
  {
    id: "ai-assistant-and-lead-triage",
    slug: "grounded-knowledge-assistant-lead-triage",
    image: "/images/blueprint-ai-assistant.jpg",
    division: "adx-ai",
    divisionLabel: "ADX AI",
    industryLabel: "Startups & MSMEs",
    industrySlug: "startups-msmes",
    title: "Grounded Knowledge Assistant & Lead Intake",
    summary:
      "How ADX AI structures a website assistant anchored to approved documents, progressive lead qualification and human handoff.",
    challenge:
      "Businesses receive repetitive service questions and uncategorised inquiries across websites and messaging channels, while generic chatbots risk inventing prices, timelines or unsupported commitments.",
    solution:
      "Deploy a server-side retrieval pipeline restricted strictly to approved knowledge markdown/content sources, paired with structured prompt boundaries, provider fallback adapters, rate limiting and a consent-gated human handoff flow.",
    executionPhases: [
      {
        phase: "01 · Knowledge Inventory",
        detail: "Audit approved company facts, FAQs, service boundaries and prohibited claims.",
      },
      {
        phase: "02 · Retrieval & Guardrails",
        detail: "Implement server-side context ranking, Zod payload validation and strict grounding prompts.",
      },
      {
        phase: "03 · Handoff & Routing",
        detail: "Add structured division detection, consent capture and CRM/webhook escalation routes.",
      },
      {
        phase: "04 · Evaluation & Rollout",
        detail: "Test adversarial prompts, edge cases, pricing refusals and fallback behaviour before launch.",
      },
    ],
    scopeOutline: [
      "Approved knowledge inventory & review metadata",
      "Server-side retrieval & validation guardrails",
      "Consent-based lead capture & escalation route",
    ],
    deliverables: [
      "Structured knowledge base directory",
      "Validated API route with rate limiting",
      "LLM adapter with deterministic fallback",
      "Accessible chat & lead handoff widget",
    ],
    mediaSlots: [
      { label: "Architecture Diagram", spec: "System retrieval & handoff schematic (16:9)" },
      { label: "Approved UI Capture", spec: "Live deployed assistant screen capture" },
    ],
    evidenceStatus: "Blueprint — verified client case studies pending approval",
  },
  {
    id: "multi-division-search-architecture",
    slug: "entity-aligned-seo-aeo-geo-foundation",
    image: "/images/blueprint-seo-foundation.jpg",
    division: "adx-growth",
    divisionLabel: "ADX Growth",
    industryLabel: "Corporate & Commercial",
    industrySlug: "corporate-commercial",
    title: "Entity-Aligned SEO, AEO & GEO Foundation",
    summary:
      "How ADX Growth separates brand, division, service, industry and regional intents into one non-cannibalising search architecture.",
    challenge:
      "Multi-service companies frequently publish overlapping pages that compete against each other, use inconsistent entity facts across channels and bury direct buyer answers beneath vague marketing copy.",
    solution:
      "Establish a clean URL taxonomy assigning one primary commercial intent per route, backed by accurate Organization/Service/Article/Breadcrumb JSON-LD, concise answer-first copy, XML sitemaps and consistent NAP signals.",
    executionPhases: [
      {
        phase: "01 · Search & Entity Audit",
        detail: "Map current URLs, Search Console signals, regional relevance and buyer question clusters.",
      },
      {
        phase: "02 · Intent Architecture",
        detail: "Design clean hierarchies separating group, divisions, industries, projects and editorial guides.",
      },
      {
        phase: "03 · Content & Schema Implementation",
        detail: "Write clear answer-first copy aligned exactly with structured data and internal linking.",
      },
      {
        phase: "04 · Monitoring & Iteration",
        detail: "Review indexing, impressions, enquiry attribution and AI-search representation monthly.",
      },
    ],
    scopeOutline: [
      "Single primary keyword intent per URL",
      "Consistent NAP & JSON-LD entity graph",
      "Answer-first headings & monthly GEO prompt audits",
    ],
    deliverables: [
      "Keyword & URL intent matrix",
      "Technical SEO & schema specification",
      "Editorial answer-first content templates",
      "Analytics event & attribution plan",
    ],
    mediaSlots: [
      { label: "Intent Taxonomy Map", spec: "URL hierarchy & internal linking map (16:9)" },
      { label: "Search Console Benchmark", spec: "Verified post-launch trend (client permission required)" },
    ],
    evidenceStatus: "Blueprint — verified client case studies pending approval",
  },
  {
    id: "ssr-flagship-and-api-layer",
    slug: "server-rendered-corporate-platform-api-layer",
    image: "/images/blueprint-ssr-platform.jpg",
    division: "adx-digital",
    divisionLabel: "ADX Digital",
    industryLabel: "Manufacturing & Industrial",
    industrySlug: "manufacturing",
    title: "Server-Rendered Corporate Platform & APIs",
    summary:
      "How ADX Digital pairs crawlable Next.js TypeScript frontends with progressive 3D visual enhancement and validated server endpoints.",
    challenge:
      "Heavy visual websites often sacrifice load speed, mobile usability, crawlability and form security—or rely on fragile client-side templates that are hard to extend as the business grows.",
    solution:
      "Architect a modular Next.js App Router codebase with server-rendered semantic HTML, dynamically loaded WebGL scenes with static fallbacks, strict TypeScript validation, security headers and API routes ready for CRM persistence.",
    executionPhases: [
      {
        phase: "01 · System Architecture",
        detail: "Define content models, API contracts, security headers and performance budgets.",
      },
      {
        phase: "02 · Component & Design System",
        detail: "Build accessible responsive UI tokens balancing editorial typography and motion restraint.",
      },
      {
        phase: "03 · Progressive 3D & Backend Build",
        detail: "Integrate lazy-loaded Three.js/R3F scenes, Zod-validated APIs and webhook/email adapters.",
      },
      {
        phase: "04 · QA & Production Hardening",
        detail: "Run typecheck, lint, production build, responsive layout checks and Core Web Vitals review.",
      },
    ],
    scopeOutline: [
      "SSR / static public content & Core Web Vitals focus",
      "Security headers, Zod validation & rate limiting",
      "Extensible API layer ready for CRM integration",
    ],
    deliverables: [
      "Modular Next.js + TypeScript repository",
      "Progressive 3D scene with WebGL fallback",
      "Typed API endpoints & `.env.example`",
      "Deployment & security header configuration",
    ],
    mediaSlots: [
      { label: "Frontend Performance", spec: "Verified Lighthouse / CWV capture" },
      { label: "System Architecture", spec: "App Router, API & integration topology" },
    ],
    evidenceStatus: "Blueprint — verified client case studies pending approval",
  },
  {
    id: "corporate-signage-and-fabrication",
    slug: "corporate-signage-physical-brand-execution",
    image: "/images/blueprint-signage-exec.jpg",
    division: "adx-nexus",
    divisionLabel: "ADX Nexus",
    industryLabel: "Retail & Commercial Showrooms",
    industrySlug: "retail",
    title: "Corporate Signage & Physical Brand Execution",
    summary:
      "How ADX Nexus translates visual identity into site-verified signage, ACP cladding, CNC fabrication and coordinated installation.",
    challenge:
      "Brand concepts developed solely on screen frequently fail outdoors or in commercial interiors because substrates, mounting geometry, electrical routing and viewing distances are not engineered before fabrication.",
    solution:
      "Execute a disciplined survey-to-handover process combining exact site measurements, material specification (ACP, acrylic, metal, LED), precision CNC cutting, workshop assembly testing and coordinated safe installation.",
    executionPhases: [
      {
        phase: "01 · Site Survey",
        detail: "Capture dimensions, facade material, electrical points, viewing angles and access needs.",
      },
      {
        phase: "02 · Shop Drawings & Specs",
        detail: "Produce buildable CAD/fabrication drawings confirming substrates, finish and illumination.",
      },
      {
        phase: "03 · Fabrication & QC",
        detail: "Complete CNC cutting, framing, finishing, wiring and bench illumination checks.",
      },
      {
        phase: "04 · Site Installation",
        detail: "Coordinate access equipment, safe mounting, weather sealing and final handover walkthrough.",
      },
    ],
    scopeOutline: [
      "Physical site survey & mounting assessment",
      "Material, substrate & LED engineering specification",
      "Controlled manufacturing, testing & site handover",
    ],
    deliverables: [
      "Measured site survey notes & drawings",
      "Itemised material & illumination specification",
      "Fabricated signage & structural mounting assembly",
      "Completed installation & lighting test check",
    ],
    mediaSlots: [
      { label: "Shop Drawing Preview", spec: "Fabrication elevation & section drawing" },
      { label: "Site Photograph", spec: "Completed installation (verified permission required)" },
    ],
    evidenceStatus: "Blueprint — verified client case studies pending approval",
  },
  {
    id: "commercial-spatial-design",
    slug: "commercial-interior-spatial-planning",
    image: "/images/blueprint-spatial-design.jpg",
    division: "adx-studios",
    divisionLabel: "ADX Studios",
    industryLabel: "Hospitality & Food Businesses",
    industrySlug: "hospitality",
    title: "Commercial Interior & Spatial Planning",
    summary:
      "How ADX Studios connects zoning, lighting, materials and execution documentation for offices, showrooms and hospitality spaces.",
    challenge:
      "Commercial spaces often look fragmented when interior design, brand graphics, lighting and site contracting proceed without shared spatial planning or coordinated finish documentation.",
    solution:
      "Unify brief discovery, circulation zoning, architectural lighting intent, physical finish boards and detailed execution drawings—seamlessly integrating with ADX Nexus wherever custom signage or fabrication is required.",
    executionPhases: [
      {
        phase: "01 · Spatial Brief & Survey",
        detail: "Document occupancy needs, workflow adjacencies, natural light and site civil conditions.",
      },
      {
        phase: "02 · Concept & Zoning",
        detail: "Develop layout options, visual mood direction and preliminary material language.",
      },
      {
        phase: "03 · Detailing & Finish Boards",
        detail: "Refine lighting, joinery, acoustic treatments, brand walls and coordinated working drawings.",
      },
      {
        phase: "04 · Execution Coordination",
        detail: "Support site sequencing, workmanship review and snag-list completion where commissioned.",
      },
    ],
    scopeOutline: [
      "Brief alignment & functional circulation planning",
      "Material boards & finish direction review",
      "Coordinated drawings & execution supervision where scoped",
    ],
    deliverables: [
      "2D space-planning & zoning layouts",
      "3D visual direction / rendered previews",
      "Material, finish & lighting specification deck",
      "Coordinated execution drawings",
    ],
    mediaSlots: [
      { label: "3D Spatial Preview", spec: "Verified project visualisation (16:9)" },
      { label: "Material Board", spec: "Physical finish & lighting palette photography" },
    ],
    evidenceStatus: "Blueprint — verified client case studies pending approval",
  },
];

export const BLUEPRINT_BY_SLUG = new Map(CAPABILITY_BLUEPRINTS.map((bp) => [bp.slug, bp]));

export function getBlueprintBySlug(slug: string): CapabilityBlueprint | undefined {
  return BLUEPRINT_BY_SLUG.get(slug);
}
