import type { Division } from "@/content/divisions";

export interface InsightArticle {
  slug: string;
  division: Division["slug"] | "group";
  divisionLabel: string;
  category: string;
  title: string;
  question: string;
  directAnswer: string;
  readTime: string;
  author: string;
  bodySections: { heading: string; paragraphs: string[] }[];
  keyPoints: string[];
  considerations: string[];
  datePublished: string;
  dateReviewed: string;
}

export const INSIGHTS: InsightArticle[] = [
  {
    slug: "how-ai-automates-small-business",
    division: "adx-ai",
    divisionLabel: "ADX AI",
    category: "AI Automation",
    title: "How can AI automate a small business practically?",
    question: "How can AI automate a small business?",
    directAnswer:
      "AI helps small businesses most when applied to narrow, repeatable tasks—such as answering common website questions from approved documents, structuring incoming enquiries, summarising internal updates and triggering follow-up reminders. High-value commercial decisions and quotations should still pass through human review.",
    readTime: "4 min read",
    author: "ADXverse Editorial — ADX AI",
    datePublished: "2026-12-01",
    dateReviewed: "2026-12-19",
    bodySections: [
      {
        heading: "Start with operational friction, not AI tools",
        paragraphs: [
          "Most MSMEs lose hours not on exotic strategy tasks, but on repeated small loops: re-typing enquiries from WhatsApp into spreadsheets, searching old folders for service details, or sending identical follow-up reminders. Mapping one frequent bottleneck produces far better results than buying broad software subscriptions without a clear workflow.",
          "A useful rule is to separate deterministic steps—validation, routing, timestamps, CRM record creation—from language-model tasks such as classifying free-form text or drafting concise summaries from approved documents.",
        ],
      },
      {
        heading: "Keep human oversight where commercial trust matters",
        paragraphs: [
          "Automated systems should never invent custom pricing, delivery promises, legal commitments or technical specs. Grounding assistants strictly against curated internal documents keeps responses consistent while routing anything ambiguous directly to a human specialist.",
        ],
      },
    ],
    keyPoints: [
      "Start with one measurable bottleneck such as enquiry triage or document lookup.",
      "Separate deterministic workflow rules (routing, validation) from LLM interpretation.",
      "Ground assistants strictly in approved company facts so pricing and claims stay accurate.",
    ],
    considerations: [
      "Verify data privacy, retention and opt-in consent before collecting visitor details.",
      "Measure qualified leads and resolution quality—not raw message counts.",
    ],
  },
  {
    slug: "ai-automation-vs-ai-agent",
    division: "adx-ai",
    divisionLabel: "ADX AI",
    category: "AI Architecture",
    title: "What is the difference between AI automation and an AI agent?",
    question: "What is the difference between AI automation and an AI agent?",
    directAnswer:
      "Traditional or AI-assisted automation follows a fixed, predefined path from trigger to output. An AI agent can decide which authorised tools or lookups to invoke step by step to complete a goal—making permission boundaries, input validation, audit logging and human approval far more important.",
    readTime: "4 min read",
    author: "ADXverse Editorial — ADX AI",
    datePublished: "2026-12-03",
    dateReviewed: "2026-12-19",
    bodySections: [
      {
        heading: "Predictable workflows versus tool-using systems",
        paragraphs: [
          "When an enquiry arrives through a web form and triggers validation, email routing and a CRM record, the flow is deterministic—every step behaves identically every time. Adding an LLM step to categorise the requirement turns it into AI-assisted automation.",
          "An agentic workflow introduces dynamic tool selection: the model determines whether to search knowledge files, ask a clarifying question, or prepare a structured draft action. Because errors compound across steps, production deployments restrict every tool call with strict schemas, authentication and logging.",
        ],
      },
    ],
    keyPoints: [
      "MVP deployments usually start with grounded Q&A and structured lead capture.",
      "Tool-using actions (CRM writes, booking requests) should be gated server-side.",
      "Keep fallback paths to human staff clear whenever confidence is low.",
    ],
    considerations: [
      "Avoid unrestricted access to internal databases or financial records in phase one.",
    ],
  },
  {
    slug: "seo-vs-aeo-vs-geo",
    division: "adx-growth",
    divisionLabel: "ADX Growth",
    category: "Search & Visibility",
    title: "How do SEO, AEO and GEO work together?",
    question: "How do SEO, AEO and GEO differ—and how long does SEO take?",
    directAnswer:
      "SEO ensures search engines can crawl, index and rank relevant pages. AEO structures direct, self-contained answers for buyer questions. GEO maintains consistent, citable entity facts across the web for AI-assisted search. All three depend on original, accurate content—and meaningful results typically build over months rather than days.",
    readTime: "5 min read",
    author: "ADXverse Editorial — ADX Growth",
    datePublished: "2026-12-05",
    dateReviewed: "2026-12-19",
    bodySections: [
      {
        heading: "One foundation across three discovery surfaces",
        paragraphs: [
          "Businesses increasingly ask whether traditional SEO still matters when buyers query AI answer engines. In practice, modern discovery draws heavily from the same core fundamentals: crawlable server-rendered HTML, unambiguous entity naming, original domain expertise and verified external consistency.",
          "Instead of chasing shortcuts or publishing dozens of thin AI-written city pages, assign one primary commercial intent to each URL, answer buyer questions plainly near the top of the page and keep structured data strictly aligned with visible text.",
        ],
      },
    ],
    keyPoints: [
      "Assign one primary keyword intent to each URL to avoid cannibalisation.",
      "Keep business name, address, phone and service facts identical across profiles.",
      "Publish genuine expertise and documented work rather than thin generic articles.",
    ],
    considerations: [
      "Neither special GEO schema nor llms.txt acts as a ranking shortcut in Google Search.",
    ],
  },
  {
    slug: "website-vs-custom-software",
    division: "adx-digital",
    divisionLabel: "ADX Digital",
    category: "Software Engineering",
    title: "When should a business build a website vs custom software?",
    question: "When should a business build custom software?",
    directAnswer:
      "Build a server-rendered website when your primary goal is brand trust, search discoverability and enquiry capture. Invest in custom software when operational workflows—such as quoting, approvals, inventory, role-based dashboards or multi-system integrations—outgrow spreadsheets and rigid off-the-shelf tools.",
    readTime: "4 min read",
    author: "ADXverse Editorial — ADX Digital",
    datePublished: "2026-12-07",
    dateReviewed: "2026-12-19",
    bodySections: [
      {
        heading: "Matching architecture to actual commercial need",
        paragraphs: [
          "A common mistake is over-engineering a simple corporate website with heavy client-side frameworks and databases it does not need—or conversely, forcing complex quoting and approval logic into a website builder never designed for stateful permissions.",
          "Clean separation solves both problems: keep public marketing pages fast, crawlable and statically/server-rendered, while authenticating internal portals and APIs behind strong validation, logging and backup controls.",
        ],
      },
    ],
    keyPoints: [
      "Separate public SEO content from authenticated operational workspaces.",
      "Validate API feasibility and security requirements before estimating build effort.",
      "Plan maintenance, monitoring and backup practices alongside initial development.",
    ],
    considerations: [
      "Cost depends on scope, integrations, roles and data migration—not generic templates.",
    ],
  },
  {
    slug: "choosing-commercial-signage",
    division: "adx-nexus",
    divisionLabel: "ADX Nexus",
    category: "Signage & Fabrication",
    title: "What type of signage works best for a commercial building?",
    question: "What type of signage is best for a commercial building—and what affects ACP cost?",
    directAnswer:
      "The best commercial signage combines visibility, structural durability and clear wayfinding: typically ACP cladding with illuminated LED channel letters outdoors, paired with refined acrylic, metal or graphic systems indoors. ACP signage cost depends on dimensions, substrate thickness, illumination, structural framing, height and site access.",
    readTime: "5 min read",
    author: "ADXverse Editorial — ADX Nexus",
    datePublished: "2026-12-09",
    dateReviewed: "2026-12-19",
    bodySections: [
      {
        heading: "Engineering starts with site reality",
        paragraphs: [
          "Two signs with identical artwork can require completely different fabrication approaches depending on wind exposure, wall condition, electrical routing, facade height and night-time viewing distance. Skipping the site survey is the most common cause of budget overruns and premature weathering.",
          "Combining exterior ACP fascia cladding with modular interior wayfinding under a single material and typographic specification creates far stronger brand continuity than ordering individual signs piecemeal.",
        ],
      },
    ],
    keyPoints: [
      "Always survey wall surfaces, electrical routing and viewing angles before quoting.",
      "Match weatherproofing and mounting hardware to exterior climate exposure.",
      "Unify exterior fascia and interior wayfinding under one brand specification.",
    ],
    considerations: [
      "Confirm local building rules, installation access and approvals before fabrication.",
    ],
  },
  {
    slug: "commercial-interior-planning",
    division: "adx-studios",
    divisionLabel: "ADX Studios",
    category: "Interior & Spatial Design",
    title: "What does turnkey commercial interior execution include?",
    question: "What does turnkey interior execution include?",
    directAnswer:
      "Turnkey interior execution consolidates space planning, technical drawings, material procurement, civil and MEP coordination, carpentry, lighting, finishing and handover under one accountable project scope. Total commercial interior cost varies with floor area, bare-shell condition, services complexity and material tier.",
    readTime: "4 min read",
    author: "ADXverse Editorial — ADX Studios",
    datePublished: "2026-12-11",
    dateReviewed: "2026-12-19",
    bodySections: [
      {
        heading: "Why design and build coordination matter",
        paragraphs: [
          "Even well-drawn interior concepts stall when lighting fixtures, HVAC ducting, data cabling and custom signage are planned separately from carpentry and partitions. Sequencing technical coordination before mobilising site labour avoids costly rework.",
          "Evaluate material samples physically under representative lighting—textures, gloss levels and warm-versus-cool wood tones behave very differently on screen than in real rooms.",
        ],
      },
    ],
    keyPoints: [
      "Finalise circulation, MEP services and material samples before site mobilisation.",
      "Review physical finish boards under realistic lighting prior to bulk procurement.",
      "Align physical interiors with signage and brand identity from concept stage.",
    ],
    considerations: [
      "Request an itemised bill of quantities rather than relying on rough area multipliers.",
    ],
  },
];

export const INSIGHT_BY_SLUG = new Map(INSIGHTS.map((a) => [a.slug, a]));

export function getInsightBySlug(slug: string): InsightArticle | undefined {
  return INSIGHT_BY_SLUG.get(slug);
}
