import { ADXVERSE } from "@/lib/site";
import { DIVISIONS } from "@/content/divisions";
import { INDUSTRIES } from "@/content/industries";
import { INSIGHTS } from "@/content/insights";
import { HOMEPAGE_FAQS } from "@/content/faqs";

export interface KnowledgeDoc {
  id: string;
  division: string;
  category: "identity" | "contact" | "division" | "service" | "faq" | "industry" | "insight" | "policy";
  title: string;
  content: string;
  sourceUrl: string;
  keywords: string[];
  approvalStatus: "approved";
}

function buildKnowledgeBase(): KnowledgeDoc[] {
  const docs: KnowledgeDoc[] = [
    {
      id: "company-identity",
      division: "group",
      category: "identity",
      title: "ADXverse Group Identity",
      content:
        "ADXverse is a technology, creativity and engineering group operating through five equal-priority divisions: ADX AI (intelligent automation and AI systems), ADX Growth (branding, SEO, AEO, GEO and digital marketing), ADX Digital (websites, web apps, custom software and APIs), ADX Nexus (signage, fabrication, ACP cladding, CNC cutting and physical brand environments), and ADX Studios (creative design, commercial and residential interiors, and architecture). Focused initially on Kolkata and Eastern India, with ambitions to serve businesses across India.",
      sourceUrl: "/about",
      keywords: [
        "adxverse",
        "group",
        "who",
        "about",
        "divisions",
        "businesses",
        "kolkata",
        "eastern india",
        "india",
        "what is adxverse",
      ],
      approvalStatus: "approved",
    },
    {
      id: "company-contact",
      division: "group",
      category: "contact",
      title: "ADXverse Contact Details & Location",
      content: `Official address: ${ADXVERSE.contact.address.full}. Telephone and WhatsApp: ${ADXVERSE.contact.phoneDisplay}. Official email: ${ADXVERSE.contact.publicEmail}. Start a project via the Contact page (/contact), call, WhatsApp, or share your requirement here in ADX Bot with explicit consent.`,
      sourceUrl: "/contact",
      keywords: [
        "contact",
        "phone",
        "number",
        "mobile",
        "whatsapp",
        "email",
        "address",
        "office",
        "location",
        "ajc bose",
        "kolkata",
        "700014",
        "reach",
        "call",
        "talk",
        "human",
      ],
      approvalStatus: "approved",
    },
    {
      id: "company-pricing-policy",
      division: "group",
      category: "policy",
      title: "Pricing, Quotes & Verification Policy",
      content:
        "ADXverse does not publish generic fixed prices or invented estimates. Project investment is determined only after reviewing actual requirements, scope, materials or technical integrations, and site or delivery conditions. You can share your requirement with the team via /contact or request a human handoff here.",
      sourceUrl: "/contact",
      keywords: [
        "price",
        "pricing",
        "cost",
        "budget",
        "quote",
        "quotation",
        "how much",
        "rate",
        "estimate",
        "charges",
        "fee",
      ],
      approvalStatus: "approved",
    },
  ];

  for (const d of DIVISIONS) {
    docs.push({
      id: `division-${d.slug}`,
      division: d.slug,
      category: "division",
      title: `${d.name} — ${d.shortTagline}`,
      content: `${d.directAnswer} Key focus areas: ${d.subservices.map((s) => s.title).join(", ")}. Cost factors: ${d.costFactors.slice(0, 3).join("; ")}. ${d.limitationsNote}`,
      sourceUrl: `/businesses/${d.slug}`,
      keywords: [
        d.name.toLowerCase(),
        d.slug,
        d.shortTagline.toLowerCase(),
        d.primaryKeywordTheme.toLowerCase(),
        ...d.subservices.map((s) => s.title.toLowerCase()),
      ],
      approvalStatus: "approved",
    });

    for (const faq of d.faqs) {
      docs.push({
        id: `faq-${d.slug}-${faq.question.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`,
        division: d.slug,
        category: "faq",
        title: faq.question,
        content: faq.answer,
        sourceUrl: `/businesses/${d.slug}`,
        keywords: [
          d.name.toLowerCase(),
          ...faq.question.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter((w) => w.length > 3),
        ],
        approvalStatus: "approved",
      });
    }
  }

  for (const faq of HOMEPAGE_FAQS) {
    docs.push({
      id: `faq-home-${faq.question.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`,
      division: "group",
      category: "faq",
      title: faq.question,
      content: faq.answer,
      sourceUrl: "/",
      keywords: faq.question.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter((w) => w.length > 3),
      approvalStatus: "approved",
    });
  }

  for (const ind of INDUSTRIES) {
    docs.push({
      id: `industry-${ind.id}`,
      division: "group",
      category: "industry",
      title: ind.name,
      content: `${ind.summary} Common requirements: ${ind.commonNeeds.join("; ")}. Relevant divisions: ${ind.relevantDivisions.join(", ")}.`,
      sourceUrl: "/industries",
      keywords: [
        ind.name.toLowerCase(),
        ...ind.commonNeeds.map((n) => n.toLowerCase()),
      ],
      approvalStatus: "approved",
    });
  }

  for (const article of INSIGHTS) {
    docs.push({
      id: `insight-${article.slug}`,
      division: article.division,
      category: "insight",
      title: article.title,
      content: `${article.directAnswer} Key points: ${article.keyPoints.join(" ")}`,
      sourceUrl: "/insights",
      keywords: [
        article.divisionLabel.toLowerCase(),
        ...article.question.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter((w) => w.length > 3),
      ],
      approvalStatus: "approved",
    });
  }

  return docs;
}

export const APPROVED_KNOWLEDGE: KnowledgeDoc[] = buildKnowledgeBase();

export interface RetrievalResult {
  docs: KnowledgeDoc[];
  detectedDivision: "adx-ai" | "adx-growth" | "adx-digital" | "adx-nexus" | "adx-studios" | "multi-division";
}

const DIVISION_SIGNALS: Record<
  "adx-ai" | "adx-growth" | "adx-digital" | "adx-nexus" | "adx-studios",
  string[]
> = {
  "adx-ai": ["ai", "automation", "automate", "agent", "chatbot", "bot", "workflow", "llm", "assistant", "gpt", "quotation automation"],
  "adx-growth": ["seo", "aeo", "geo", "marketing", "branding", "brand", "growth", "lead", "leads", "visibility", "content", "campaign", "ranking", "social"],
  "adx-digital": ["website", "web", "app", "software", "custom software", "api", "integration", "portal", "platform", "next.js", "development", "developer"],
  "adx-nexus": ["signage", "sign", "acp", "cnc", "fabrication", "led", "wayfinding", "cladding", "retail branding", "fascia", "acrylic", "installation"],
  "adx-studios": ["interior", "interiors", "architecture", "architect", "commercial interior", "residential", "hospitality", "turnkey", "space planning", "design", "finish"],
};

export function detectDivision(query: string): RetrievalResult["detectedDivision"] {
  const lower = query.toLowerCase();
  const scores: [keyof typeof DIVISION_SIGNALS, number][] = [];

  for (const [slug, words] of Object.entries(DIVISION_SIGNALS) as [
    keyof typeof DIVISION_SIGNALS,
    string[],
  ][]) {
    let score = 0;
    for (const word of words) {
      if (lower.includes(word)) score += word.includes(" ") ? 3 : 2;
    }
    if (score > 0) scores.push([slug, score]);
  }

  scores.sort((a, b) => b[1] - a[1]);
  if (scores.length === 0) return "multi-division";
  if (scores.length > 1 && scores[0][1] === scores[1][1]) return "multi-division";
  return scores[0][0];
}

export function retrieveApprovedKnowledge(query: string, limit = 5): RetrievalResult {
  const lower = query.toLowerCase();
  const tokens = lower
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const detectedDivision = detectDivision(query);

  const scored = APPROVED_KNOWLEDGE.map((doc) => {
    let score = 0;
    const haystackTitle = doc.title.toLowerCase();
    const haystackContent = doc.content.toLowerCase();

    if (doc.division === detectedDivision) score += 4;
    for (const kw of doc.keywords) {
      if (kw.length > 2 && lower.includes(kw)) score += 3;
    }
    for (const token of tokens) {
      if (haystackTitle.includes(token)) score += 2.5;
      if (haystackContent.includes(token)) score += 1;
    }
    if (doc.category === "division" && doc.division === detectedDivision) score += 3;

    return { doc, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  if (scored.length === 0) {
    return {
      docs: APPROVED_KNOWLEDGE.slice(0, 2),
      detectedDivision,
    };
  }

  return {
    docs: scored.map((s) => s.doc),
    detectedDivision,
  };
}
