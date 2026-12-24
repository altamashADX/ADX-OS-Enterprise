export interface DivisionFaq {
  question: string;
  answer: string;
}

export interface DivisionSubservice {
  slug: string;
  title: string;
  summary: string;
  details: string;
}

export interface Division {
  slug: "adx-ai" | "adx-growth" | "adx-digital" | "adx-nexus" | "adx-studios";
  index: string;
  name: string;
  shortTagline: string;
  metaTitle: string;
  metaDescription: string;
  ogDescription: string;
  h1: string;
  eyebrow: string;
  directAnswer: string;
  cardDescription: string;
  serviceType: string;
  primaryKeywordTheme: string;
  whoItHelps: string[];
  problemsSolved: string[];
  subservices: DivisionSubservice[];
  process: { step: string; title: string; description: string }[];
  costFactors: string[];
  limitationsNote: string;
  faqs: DivisionFaq[];
  ctaLabel: string;
  iconKey: "ai" | "growth" | "digital" | "nexus" | "studios";
  relatedSlugs: Division["slug"][];
}

export const DIVISIONS: Division[] = [
  {
    slug: "adx-ai",
    index: "01",
    name: "ADX AI",
    shortTagline: "Intelligent Automation & AI Systems",
    metaTitle: "AI Automation & Intelligent Systems | ADX AI",
    metaDescription:
      "ADX AI helps businesses identify operational problems solved through practical AI automation, intelligent assistants, workflow integrations and connected systems.",
    ogDescription:
      "Practical AI automation, intelligent assistants and connected business systems from ADX AI.",
    h1: "Intelligent AI Systems for Business",
    eyebrow: "ADX AI — Division 01",
    directAnswer:
      "ADX AI helps businesses identify operational problems that can be improved through artificial intelligence, workflow automation and connected digital systems. The division focuses on practical applications that reduce repetitive work, improve information flow and help teams make better use of business data.",
    cardDescription: "Intelligent automation, AI agents & business systems",
    serviceType: "AI automation and intelligent business systems",
    primaryKeywordTheme: "AI automation services India",
    whoItHelps: [
      "MSMEs seeking to reduce repetitive manual entry, follow-ups and quotation bottlenecks.",
      "Corporate teams that need structured internal knowledge retrieval and assisted workflows.",
      "Service and distribution businesses connecting enquiries, CRM records and operations.",
      "Institutions exploring controlled, human-reviewed AI assistants for visitor guidance.",
    ],
    problemsSolved: [
      "Slow lead response and inconsistent enquiry qualification across channels.",
      "Disconnected spreadsheets, messaging threads and operational records.",
      "Manual preparation of repetitive internal summaries and status updates.",
      "Difficulty finding approved policy, service or project information quickly.",
    ],
    subservices: [
      {
        slug: "ai-business-automation",
        title: "Business Process Automation",
        summary:
          "Structured workflows that connect repetitive tasks across enquiry intake, documents, approvals and reporting.",
        details:
          "Before recommending automation, processes are mapped to distinguish deterministic rule-based steps from tasks suited to language models. Every automated workflow retains audit trails and human review where commercial decisions apply.",
      },
      {
        slug: "ai-agents",
        title: "AI Assistants & Agents",
        summary:
          "Grounded website assistants and internal knowledge helpers built strictly on approved business data.",
        details:
          "Launch assistants focus on accurate Q&A, service discovery, qualification and human handoff. Tool-using agent actions are added only after validation, authentication, rate limiting and approval controls are established.",
      },
      {
        slug: "workflow-integrations",
        title: "Workflow Integrations",
        summary:
          "API and data bridges connecting AI capabilities with existing CRM, email, spreadsheet and operational tools.",
        details:
          "Integration scope is confirmed after reviewing your existing software stack, permissions and security requirements so automation supports current teams without disrupting operations.",
      },
      {
        slug: "ai-consulting",
        title: "AI Consulting & Implementation",
        summary:
          "Readiness assessments, practical roadmaps and phased rollout planning grounded in real operational constraints.",
        details:
          "Rather than deploying speculative tooling, ADX AI prioritises well-defined use cases where accuracy, data governance, cost visibility and user adoption can be measured cleanly.",
      },
    ],
    process: [
      {
        step: "01",
        title: "Operational Discovery",
        description:
          "Review current workflows, bottlenecks, data readiness and risk boundaries with the stakeholders responsible for day-to-day execution.",
      },
      {
        step: "02",
        title: "Use-Case Prioritisation",
        description:
          "Separate tasks suited to simple automation from those that genuinely benefit from AI, documenting expected inputs, outputs and fallback paths.",
      },
      {
        step: "03",
        title: "Grounded Build & Safeguards",
        description:
          "Assemble approved knowledge sources, server-side validation, privacy controls, human handoff pathways and structured logging.",
      },
      {
        step: "04",
        title: "Testing & Phased Rollout",
        description:
          "Evaluate answer reliability and workflow edge cases before launch, then expand tools gradually based on verified usage and accuracy.",
      },
    ],
    costFactors: [
      "Number and complexity of workflows or business systems being integrated.",
      "Volume, structure and cleanliness of approved source documents and data.",
      "Security, hosting, privacy, audit-logging and access-control requirements.",
      "Expected usage volume and ongoing LLM or cloud infrastructure needs.",
      "Extent of human-in-the-loop review, testing and staff onboarding required.",
    ],
    limitationsNote:
      "Specific AI service deliverables, data-handling terms, integration feasibility and commercial timelines are confirmed after a technical discovery review. ADX AI does not make unsupported guarantees on revenue lift or autonomous commercial decisions.",
    faqs: [
      {
        question: "What is business process automation?",
        answer:
          "Business process automation uses software workflows to handle repeatable operational steps such as routing enquiries, updating records, sending notifications and preparing structured summaries. When paired with approved AI models, it can also assist with classifying unstructured messages while keeping human oversight on commercial approvals.",
      },
      {
        question: "How can AI help a small business?",
        answer:
          "For small businesses and MSMEs, practical AI works best on high-frequency, low-risk tasks: answering common service questions from verified documents, organising incoming enquiries, summarising meeting notes and flagging follow-ups. Starting with one clear workflow delivers more reliable value than attempting broad automation immediately.",
      },
      {
        question: "What is the difference between an AI chatbot and an AI agent?",
        answer:
          "An AI chatbot primarily answers questions and collects structured information through conversation. An AI agent can go further by calling authorised tools—such as querying approved databases, scheduling requests or creating CRM records—under strict permissions, input validation, logging and user consent.",
      },
      {
        question: "Can AI connect with existing business software?",
        answer:
          "Yes, when existing software provides secure APIs, webhooks or structured exports. ADX AI evaluates authentication rules, data permissions and failure handling before designing integrations so that AI workflows complement existing systems rather than creating duplicate manual work.",
      },
      {
        question: "Can AI automate quotations and lead management?",
        answer:
          "AI can help qualify incoming enquiries, gather required project parameters, route leads to the right team and assemble draft checklists. Final pricing, scope commitments and commercial quotations should remain under verified rule sets and human review before being issued to a client.",
      },
      {
        question: "How is an AI automation project implemented?",
        answer:
          "Implementation follows a staged path: workflow mapping, data and approval review, building a bounded MVP with clear guardrails, testing edge cases with real scenarios and rolling out gradually. Each phase is evaluated for accuracy and reliability before additional capabilities are connected.",
      },
    ],
    ctaLabel: "Discuss an AI & Automation Requirement",
    iconKey: "ai",
    relatedSlugs: ["adx-digital", "adx-growth"],
  },
  {
    slug: "adx-growth",
    index: "02",
    name: "ADX Growth",
    shortTagline: "Branding, Visibility & Business Growth",
    metaTitle: "Branding & Digital Marketing Services | ADX Growth",
    metaDescription:
      "ADX Growth strengthens market presence through brand positioning, visual identity, SEO, AEO, GEO strategy, content development and measurable customer acquisition.",
    ogDescription:
      "Branding, SEO, AEO, GEO and measurable digital growth strategies from ADX Growth.",
    h1: "Build Stronger Brands. Create Sustainable Growth.",
    eyebrow: "ADX Growth — Division 02",
    directAnswer:
      "ADX Growth helps businesses strengthen their market presence through branding, marketing strategy and digital customer acquisition. The division brings together brand communication and measurable marketing activities to help businesses reach relevant audiences and build stronger relationships with potential customers.",
    cardDescription: "Branding, marketing, search visibility & growth strategy",
    serviceType: "Branding, SEO, AEO, GEO and digital marketing services",
    primaryKeywordTheme: "Digital marketing services India",
    whoItHelps: [
      "Growing businesses clarifying brand positioning across multiple services or markets.",
      "Companies building durable organic discovery in Google Search and AI search experiences.",
      "B2B, industrial and MSME brands needing clearer enquiry-focused content and funnels.",
      "Organisations looking to connect marketing activity with qualified CRM enquiries.",
    ],
    problemsSolved: [
      "Unclear or inconsistent brand messaging across website, profiles and sales material.",
      "Low organic visibility for high-intent commercial and regional search queries.",
      "Web traffic that fails to convert into qualified project conversations.",
      "Marketing reporting focused on vanity clicks rather than enquiry quality.",
    ],
    subservices: [
      {
        slug: "brand-strategy",
        title: "Brand Strategy & Positioning",
        summary:
          "Clear articulation of company identity, audience focus, architecture and value proposition.",
        details:
          "Establishes a consistent narrative across websites, pitch materials, social profiles and physical environments so customers understand what the business offers immediately.",
      },
      {
        slug: "search-engine-optimisation",
        title: "Search Engine Optimisation (SEO)",
        summary:
          "Technical crawlability, intent-mapped architecture, content quality and local search hygiene.",
        details:
          "Grounded in durable search fundamentals: clean URL structure, unique page intent, accurate metadata, structured data matching visible content and genuine authority building.",
      },
      {
        slug: "aeo-geo-strategy",
        title: "AEO & GEO Strategy",
        summary:
          "Answer-first content architecture and consistent entity facts for modern search and AI discovery.",
        details:
          "Structures service explanations, FAQs and citable project facts clearly so buyers and AI assistants can understand verified offerings accurately without relying on gimmicks.",
      },
      {
        slug: "digital-marketing-and-content",
        title: "Content, Campaigns & Lead Generation",
        summary:
          "Useful educational assets, campaign planning and attribution connecting discovery to enquiries.",
        details:
          "Pairs content depth with conversion paths—forms, phone, WhatsApp and assistant handoffs—while tracking real attribution carefully without exposing personal data in analytics.",
      },
    ],
    process: [
      {
        step: "01",
        title: "Audit & Market Clarity",
        description:
          "Review existing brand assets, indexed URLs, search console data, buyer questions and verified competitor URLs where supplied.",
      },
      {
        step: "02",
        title: "Entity & Intent Mapping",
        description:
          "Align one primary intent per URL to eliminate cannibalisation and structure clear service, industry and regional pathways.",
      },
      {
        step: "03",
        title: "Execution & Content Assets",
        description:
          "Produce clear copy, original guides, local entity improvements and conversion-ready landing experiences backed by real proof.",
      },
      {
        step: "04",
        title: "Measurement & Iteration",
        description:
          "Track impressions, qualified enquiries, AI citation checks and lead quality—improving pages based on observed demand rather than assumptions.",
      },
    ],
    costFactors: [
      "Number of divisions, service lines, regions and languages being covered.",
      "Scope of technical remediation versus new content and brand-identity production.",
      "Depth of research, photography, video or editorial assets required.",
      "Campaign channels, media budgets and reporting integration complexity.",
      "Ongoing cadence for content publishing, testing and optimisation.",
    ],
    limitationsNote:
      "Search rankings, organic timelines and AI citations depend on market competition, site history, verified proof and search-engine systems outside any agency's direct control. ADX Growth does not guarantee specific rankings or citation placements.",
    faqs: [
      {
        question: "What does a digital growth agency do?",
        answer:
          "A digital growth agency aligns brand positioning, website architecture, search visibility, content and conversion pathways around measurable business enquiries. Instead of treating branding, SEO and lead capture as isolated tasks, it connects how customers discover a company with how clearly they can enquire.",
      },
      {
        question: "How does SEO help a business?",
        answer:
          "SEO makes a website easier for search engines to crawl, understand and surface when potential buyers search for relevant services or answers. Over time, technically sound pages with helpful, original content attract qualified visitors without relying solely on continuous paid advertising.",
      },
      {
        question: "What is the difference between SEO and AEO?",
        answer:
          "SEO focuses on earning visibility in traditional search engine results pages through crawlability, relevance and authority. AEO—Answer Engine Optimisation—structures clear, direct answers to specific buyer questions using readable headings, concise explanations and tables so users get immediate clarity.",
      },
      {
        question: "What is Generative Engine Optimisation?",
        answer:
          "Generative Engine Optimisation (GEO) focuses on making a brand's verified facts, expertise and service pages accurate, consistent and easily cited by AI-assisted search experiences. Google's published guidance emphasises that core SEO fundamentals—helpful original content, clarity and crawlability—remain central.",
      },
      {
        question: "How long does SEO take to produce results?",
        answer:
          "Technical fixes and indexing improvements can register within weeks, while meaningful organic visibility and qualified enquiries usually take several months of consistent content, proof and authority work. Exact timelines depend on domain history, competition, service demand and implementation speed.",
      },
      {
        question: "How should a business measure digital marketing performance?",
        answer:
          "Prioritise business outcomes over surface metrics: track organic impressions and clicks in Search Console, conversion events in analytics, local profile interactions, enquiry attribution and qualified leads that progress to real sales conversations in the CRM.",
      },
    ],
    ctaLabel: "Discuss a Brand or Growth Project",
    iconKey: "growth",
    relatedSlugs: ["adx-digital", "adx-ai"],
  },
  {
    slug: "adx-digital",
    index: "03",
    name: "ADX Digital",
    shortTagline: "Websites, Software & Digital Infrastructure",
    metaTitle: "Software & Digital Development | ADX Digital",
    metaDescription:
      "ADX Digital develops fast, server-rendered websites, web applications, custom software, API integrations and dependable digital infrastructure for real business needs.",
    ogDescription:
      "Websites, applications, custom software and digital infrastructure built by ADX Digital.",
    h1: "Digital Products Built for Real Business Needs",
    eyebrow: "ADX Digital — Division 03",
    directAnswer:
      "ADX Digital develops digital experiences and software solutions that help businesses operate, communicate and serve customers more effectively. Its scope can include websites, applications, software products, integrations and digital infrastructure, depending on the confirmed project requirements and technical capabilities.",
    cardDescription: "Websites, applications, software & digital infrastructure",
    serviceType: "Website development, custom software and digital infrastructure",
    primaryKeywordTheme: "Software development company India",
    whoItHelps: [
      "Organisations needing fast, crawlable corporate or multi-division websites.",
      "Businesses replacing fragile spreadsheets with structured internal web applications.",
      "Teams integrating forms, CRM records, APIs and third-party operational platforms.",
      "Companies requiring maintainable TypeScript, React, Next.js or backend systems.",
    ],
    problemsSolved: [
      "Slow, mobile-hostile websites that hurt both user trust and search discoverability.",
      "Fragmented internal tools that require duplicate manual data entry.",
      "Legacy systems that lack clean security headers, validation or clear architecture.",
      "Rigid templates that cannot scale with expanding services and workflows.",
    ],
    subservices: [
      {
        slug: "website-development",
        title: "Website Development",
        summary:
          "Responsive, accessible, server-rendered websites engineered for speed, clarity and long-term SEO hygiene.",
        details:
          "Built with semantic HTML, progressive visual enhancement, optimised media and Core Web Vitals awareness so key messaging remains accessible on both mobile and desktop.",
      },
      {
        slug: "web-applications",
        title: "Web Applications & Portals",
        summary:
          "Purpose-built browser applications supporting customer journeys, internal operations and structured data.",
        details:
          "Scoped around real user roles, validation rules and maintainable state flows so teams adopt the tool smoothly.",
      },
      {
        slug: "custom-software",
        title: "Custom Software & Systems",
        summary:
          "Tailored software foundations designed around specific operational logic that off-the-shelf tools miss.",
        details:
          "Architecture prioritizes clean separation between UI, API validation, storage and observability so future modules can be added safely.",
      },
      {
        slug: "api-integrations",
        title: "API & Infrastructure Integration",
        summary:
          "Reliable server-side integrations connecting websites, CRMs, messaging workflows and cloud platforms.",
        details:
          "Designed with input validation, least-privilege credentials, rate limiting, structured error logging and backup awareness.",
      },
    ],
    process: [
      {
        step: "01",
        title: "Requirements & Architecture",
        description:
          "Define real user journeys, content models, security expectations, integration boundaries and non-goals before writing production code.",
      },
      {
        step: "02",
        title: "Interface & System Design",
        description:
          "Create responsive component systems, accessible navigation, clear data schemas and predictable API contracts.",
      },
      {
        step: "03",
        title: "Engineering & Verification",
        description:
          "Build modular TypeScript/web and backend layers with strict type checking, server-side validation, performance profiling and automated checks.",
      },
      {
        step: "04",
        title: "Deployment & Handover",
        description:
          "Configure canonical hosting, redirects, monitoring, security headers and clear operational documentation for maintenance.",
      },
    ],
    costFactors: [
      "Whether the requirement is an informational website, web app or multi-system platform.",
      "Number of distinct templates, interactive features, user roles and permission tiers.",
      "External API integrations, data migrations, authentication and compliance scope.",
      "Custom visual engineering, media optimisation or progressive 3D enhancement.",
      "Ongoing hosting, monitoring, backup and maintenance requirements.",
    ],
    limitationsNote:
      "Mobile app development, hosting SLAs, third-party licensing and ongoing maintenance terms are confirmed per enquiry based on approved technical scope and resource availability.",
    faqs: [
      {
        question: "What is custom software development?",
        answer:
          "Custom software development designs, builds and maintains applications tailored to an organisation's specific workflows, rules and data structures. It is typically chosen when off-the-shelf tools force awkward workarounds or cannot integrate cleanly with existing business operations.",
      },
      {
        question: "How much does website development cost?",
        answer:
          "Website investment depends on page count, bespoke design requirements, CMS or backend functionality, integrations, multilingual scope and content preparation. ADX Digital prepares project estimates only after reviewing confirmed requirements rather than quoting generic fixed figures.",
      },
      {
        question: "What is the difference between a website and a web application?",
        answer:
          "A website primarily presents structured information, services and enquiry pathways so visitors can discover and contact a business. A web application supports interactive, stateful tasks such as logins, dashboards, live workflow management, data entry and role-based operations.",
      },
      {
        question: "Can existing software be integrated with a new platform?",
        answer:
          "In most cases yes, provided the existing system exposes documented APIs, webhooks or reliable export formats. Integration feasibility, rate limits, authentication and error-recovery behaviour are validated during architectural discovery before build commitments are made.",
      },
      {
        question: "How long does software development take?",
        answer:
          "Timeline depends on scope clarity, design readiness, integration complexity, data migration and testing depth. A focused corporate website moves far faster than a multi-role operational platform; confirmed milestones are agreed during project scoping.",
      },
      {
        question: "Does ADX Digital provide ongoing maintenance?",
        answer:
          "Ongoing maintenance—covering security updates, dependency hygiene, performance monitoring and incremental feature work—can be included as an agreed post-launch scope. Exact response expectations and coverage are defined in the project terms.",
      },
    ],
    ctaLabel: "Discuss a Digital or Software Project",
    iconKey: "digital",
    relatedSlugs: ["adx-ai", "adx-growth"],
  },
  {
    slug: "adx-nexus",
    index: "04",
    name: "ADX Nexus",
    shortTagline: "Signage, Fabrication & Brand Environments",
    metaTitle: "Signage, Fabrication & Brand Environments | ADX Nexus",
    metaDescription:
      "ADX Nexus engineers physical brand environments including corporate signage, retail branding, wayfinding, ACP cladding, CNC fabrication and turnkey site execution.",
    ogDescription:
      "Signage systems, fabrication, architectural brand environments and execution from ADX Nexus.",
    h1: "Engineering Physical Brand Experiences",
    eyebrow: "ADX Nexus — Division 04",
    directAnswer:
      "ADX Nexus develops physical brand environments and engineered solutions for businesses that need their identity to work in real spaces. Its existing positioning includes signage systems, fabrication, retail branding, corporate branding, wayfinding and turnkey execution. Project delivery connects design intent with site conditions, materials, manufacturing and installation.",
    cardDescription: "Signage, fabrication, brand environments & physical execution",
    serviceType: "Signage, fabrication and physical brand environment execution",
    primaryKeywordTheme: "Signage and fabrication company Kolkata",
    whoItHelps: [
      "Corporate offices, commercial buildings and institutions requiring durable signage and wayfinding.",
      "Retail brands and showrooms executing storefronts, fascia signage and environmental graphics.",
      "Architects, contractors and project teams translating drawings into fabricated installations.",
      "Businesses in Kolkata and Eastern India needing coordinated survey, production and site execution.",
    ],
    problemsSolved: [
      "Disconnects between approved brand designs and what can actually be built on site.",
      "Premature material weathering caused by poor substrate or mounting choices.",
      "Fragmented coordination across design, fabrication and installation vendors.",
      "Unclear wayfinding or inconsistent visual identity across commercial premises.",
    ],
    subservices: [
      {
        slug: "corporate-signage",
        title: "Corporate Signage & LED Branding",
        summary:
          "Illuminated and non-illuminated exterior and interior signage engineered for legibility and durability.",
        details:
          "Material, lighting and mounting selections account for facade conditions, viewing distance, maintenance access and brand specification.",
      },
      {
        slug: "fabrication",
        title: "ACP Cladding & Custom Fabrication",
        summary:
          "Architectural cladding, structural framing and bespoke fabricated brand elements.",
        details:
          "Substrates, thickness, joints and edge finishing are aligned with site measurements and structural safety requirements before production begins.",
      },
      {
        slug: "cnc-cutting",
        title: "CNC Cutting & Precision Elements",
        summary:
          "Precision-cut panels, dimensional lettering, screens and custom geometric assemblies.",
        details:
          "Supports clean repeatability across corporate branding, reception backdrops, architectural partitions and commercial displays.",
      },
      {
        slug: "wayfinding-and-retail-branding",
        title: "Wayfinding & Environmental Graphics",
        summary:
          "Clear spatial navigation, safety signage and retail branding across multi-zone premises.",
        details:
          "Connects brand consistency with practical visitor orientation across offices, hospitality venues, healthcare spaces and institutions.",
      },
    ],
    process: [
      {
        step: "01",
        title: "Site Survey & Requirement Review",
        description:
          "Evaluate physical dimensions, mounting surfaces, electrical access, lighting conditions and local site constraints.",
      },
      {
        step: "02",
        title: "Engineering & Material Specification",
        description:
          "Translate brand guidelines into buildable fabrication drawings with appropriate substrates, finishes and illumination options.",
      },
      {
        step: "03",
        title: "Manufacturing & Quality Checks",
        description:
          "Execute cutting, fabrication, finishing and assembly checks to confirm visual alignment and electrical integrity prior to dispatch.",
      },
      {
        step: "04",
        title: "Installation & Handover",
        description:
          "Coordinate site access, safe mounting, illumination testing and final visual walkthrough with the client team.",
      },
    ],
    costFactors: [
      "Overall physical dimensions, installation height and structural complexity.",
      "Substrate selection (such as ACP, acrylic, metal, composite or glass interfaces).",
      "Illumination type, power-supply specification and outdoor weatherproofing.",
      "Site location, scaffolding/access equipment, permissions and working hours.",
      "Quantity of units, custom finishing and timeline constraints.",
    ],
    limitationsNote:
      "Site coverage, installation permissions, exact material specs, warranties and delivery schedules are confirmed individually following survey and drawing review.",
    faqs: [
      {
        question: "What types of business signage are available?",
        answer:
          "Common commercial signage formats include exterior fascia signs, illuminated LED channel letters, ACP-backed boards, reception logos, directory boards, wayfinding systems, pylon signage and environmental wall graphics. The right mix depends on viewing distance, architecture and indoor or outdoor exposure.",
      },
      {
        question: "What is the difference between ACP and acrylic signage?",
        answer:
          "ACP (Aluminium Composite Panel) offers rigid, weather-resistant flat cladding and backing suited to large facades and outdoor signboards. Acrylic is a sleek translucent or coloured sheet commonly used for dimensional lettering, illuminated faces and refined indoor branding—often combined together in a single sign.",
      },
      {
        question: "How is a custom sign manufactured?",
        answer:
          "Custom signage typically moves from site measurement and technical shop drawings to precision cutting (such as CNC or laser work), structural framing, surface finishing, LED wiring where applicable, bench testing and final site installation.",
      },
      {
        question: "What affects signage fabrication cost?",
        answer:
          "Pricing is shaped by dimensions, substrate thickness, illumination and electrical components, structural mounting requirements, finish quality, installation height and site access conditions. Accurate estimates require measurements, site photographs or drawings.",
      },
      {
        question: "Can signage design and installation be handled together?",
        answer:
          "Yes. Handling design coordination, material engineering, fabrication and installation under one accountable process reduces mismatches between artwork and physical site conditions, provided scope and permissions are agreed upfront.",
      },
      {
        question: "How are site measurements and installation planned?",
        answer:
          "Site visits verify exact wall dimensions, fixing points, electrical routing, viewing angles and access equipment needs. Installation schedules are coordinated around building rules, safety clearance and handover dates so work proceeds with minimal disruption.",
      },
    ],
    ctaLabel: "Discuss a Signage or Fabrication Project",
    iconKey: "nexus",
    relatedSlugs: ["adx-studios", "adx-growth"],
  },
  {
    slug: "adx-studios",
    index: "05",
    name: "ADX Studios",
    shortTagline: "Creative, Interior Design & Architecture",
    metaTitle: "Interior Design & Architecture | ADX Studios",
    metaDescription:
      "ADX Studios connects spatial planning, interior design, architecture, material direction and visual production for residential, commercial and hospitality environments.",
    ogDescription:
      "Interior design, architecture, space planning and visual production from ADX Studios.",
    h1: "Spaces Designed with Purpose. Delivered with Precision.",
    eyebrow: "ADX Studios — Division 05",
    directAnswer:
      "ADX Studios focuses on the design of interior and architectural environments for residential, commercial and hospitality applications, subject to the confirmed service portfolio. Its approach connects spatial planning and visual design with materials, practical constraints and execution requirements.",
    cardDescription: "Creative design, interior design, architecture & production",
    serviceType: "Interior design, architecture and creative spatial production",
    primaryKeywordTheme: "Interior design and architecture Kolkata",
    whoItHelps: [
      "Businesses planning corporate offices, studios and customer-facing commercial spaces.",
      "Hospitality, retail and showroom operators seeking cohesive spatial identity.",
      "Homeowners and property teams exploring thoughtful residential interior planning.",
      "Organisations coordinating architectural space planning alongside brand environments.",
    ],
    problemsSolved: [
      "Poor spatial flow that wastes usable floor area or undermines visitor experience.",
      "Visual concepts that look appealing on screen but clash with real budgets or site constraints.",
      "Uncoordinated material, lighting and finish choices across contractors.",
      "Disconnect between physical interiors and overarching brand identity.",
    ],
    subservices: [
      {
        slug: "commercial-interiors",
        title: "Commercial & Corporate Interiors",
        summary:
          "Workspaces, reception areas and client environments balancing brand presence, acoustics and daily usability.",
        details:
          "Organised around team circulation, lighting comfort, durability and clean integration with physical signage and brand storytelling.",
      },
      {
        slug: "residential-interiors",
        title: "Residential Interiors",
        summary:
          "Thoughtfully planned living spaces shaped around proportion, natural light, storage and enduring materials.",
        details:
          "Connects functional layouts with restrained palettes and practical detailing tailored to how each space is lived in.",
      },
      {
        slug: "architecture",
        title: "Architecture & Space Planning",
        summary:
          "Spatial zoning, circulation strategy and architectural coordination aligned with site conditions.",
        details:
          "Focuses on structural clarity, light, volume and feasibility prior to detailed finish selection and execution.",
      },
      {
        slug: "materials-and-visualisation",
        title: "Visualisation, Materials & Execution Coordination",
        summary:
          "Material palettes, finish boards, visual previews and coordination through turnkey execution where offered.",
        details:
          "Aligns aesthetic direction with real procurement availability, maintenance needs and buildable construction details.",
      },
    ],
    process: [
      {
        step: "01",
        title: "Brief & Spatial Assessment",
        description:
          "Understand functional goals, headcount or occupancy, site dimensions, aesthetic preferences and target project constraints.",
      },
      {
        step: "02",
        title: "Concept & Space Planning",
        description:
          "Develop zoning options, circulation flows, spatial layouts and directional material moods for stakeholder review.",
      },
      {
        step: "03",
        title: "Detailing & Material Direction",
        description:
          "Refine lighting intent, joinery, finishes, signage integration and coordinated drawings suited to execution.",
      },
      {
        step: "04",
        title: "Execution Coordination",
        description:
          "Where execution or turnkey delivery is commissioned, coordinate site sequencing, workmanship checks and handover walkthroughs.",
      },
    ],
    costFactors: [
      "Total built-up or carpet area and current civil condition of the site.",
      "Scope boundary: design consultancy only versus design-and-build execution.",
      "Extent of civil, electrical, HVAC, lighting and custom joinery modifications.",
      "Material, hardware, stone, veneer, glass and furniture specification tiers.",
      "Site location, building working-hour rules and completion schedule.",
    ],
    limitationsNote:
      "Architectural licensing scope, structural sign-offs, statutory approvals and turnkey execution availability are confirmed individually for each project brief and location.",
    faqs: [
      {
        question: "What does an interior design project include?",
        answer:
          "An interior design scope typically includes brief discovery, space planning, layout drawings, visual direction, material and finish selection, lighting planning and coordinated execution drawings. Depending on the engagement, it can also include vendor coordination or turnkey site delivery.",
      },
      {
        question: "How much does commercial interior design cost?",
        answer:
          "Commercial interior cost varies widely based on floor area, existing bare-shell or fit-out condition, MEP services, custom joinery, acoustic needs and material grade. Realistic budgets are prepared after a site assessment and approved bill of quantities rather than generic per-square-foot promises.",
      },
      {
        question: "What is turnkey interior execution?",
        answer:
          "Turnkey execution means a single accountable partner coordinates design, procurement, civil work, electrical and lighting trades, carpentry, finishing and final handover according to an agreed scope—reducing handoff gaps between separate designers and contractors.",
      },
      {
        question: "How does the interior design process work?",
        answer:
          "Work progresses sequentially: site survey and brief alignment, layout and spatial zoning, visual concepts and material boards, detailed technical drawings, costing approval and finally site execution and snag-list review before handover.",
      },
      {
        question: "What is the difference between architecture and interior design?",
        answer:
          "Architecture focuses on the overall building form, structure, envelope, spatial volume and relationship to the site. Interior design shapes the rooms within that envelope—circulation, partitions, lighting, finishes, furniture and functional atmosphere—to support how occupants use the space.",
      },
      {
        question: "How are materials and finishes selected?",
        answer:
          "Materials are balanced across visual intent, durability, foot traffic, cleaning and maintenance effort, moisture or climate suitability, lead time and budget. Physical samples should always be reviewed under actual or representative lighting before final approval.",
      },
    ],
    ctaLabel: "Discuss an Interior or Architecture Project",
    iconKey: "studios",
    relatedSlugs: ["adx-nexus", "adx-growth"],
  },
];

export const DIVISION_BY_SLUG = new Map(DIVISIONS.map((d) => [d.slug, d]));

export function getDivisionBySlug(slug: string): Division | undefined {
  return DIVISION_BY_SLUG.get(slug as Division["slug"]);
}
