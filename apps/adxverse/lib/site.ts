export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://adxverse.com"
).replace(/\/+$/, "");

function normalizeHttpsUrl(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return null;
}

export const ADXVERSE = {
  name: "ADXverse",
  tagline: "Building Businesses. Creating Technology. Scaling Innovation.",
  shortDescriptor: "Technology, Creativity & Engineering Group",
  siteUrl: SITE_URL,
  organizationId: `${SITE_URL}/#organization`,
  websiteId: `${SITE_URL}/#website`,
  inLanguage: "en-IN",
  description:
    "ADXverse is a technology, creativity and engineering group solving real commercial problems, developing proprietary technology and building scalable business systems across five connected divisions.",
  primaryGeography: "Kolkata, West Bengal",
  expansionGeography: "Eastern India, India and international markets",
  futureOpportunities: [
    {
      name: "ADX Commerce",
      note: "Exploratory future opportunity — not a currently operating division.",
    },
    {
      name: "ADX Ventures",
      note: "Exploratory future opportunity — not a currently operating division.",
    },
    {
      name: "ADX Agri",
      note: "Exploratory future opportunity — not a currently operating division.",
    },
  ],
  philosophy: [
    {
      title: "Build before making claims",
      detail: "Demonstrate competence through working systems, sound engineering and verified proof rather than exaggerated promises.",
    },
    {
      title: "Solve real operational problems",
      detail: "Start with genuine customer friction and commercial bottlenecks before recommending technology or creative investment.",
    },
    {
      title: "Use technology intelligently",
      detail: "Separate deterministic rules from AI models—applying complexity only where it produces durable, measurable value.",
    },
    {
      title: "Create measurable commercial value",
      detail: "Anchor initiatives to qualified enquiries, reduced manual effort, brand clarity or built physical reliability.",
    },
    {
      title: "Develop proprietary IP",
      detail: "Turn recurring client learnings into reusable frameworks, internal tools and scalable software initiatives such as ADX OS.",
    },
    {
      title: "Build accountable divisions",
      detail: "Five equal-priority divisions operate with clear domain responsibility while sharing infrastructure and standards.",
    },
    {
      title: "Prioritise execution over hype",
      detail: "Clear specs, realistic timelines, honest scope boundaries and dependable handover outlast marketing buzzwords.",
    },
    {
      title: "Scale through repeatable systems",
      detail: "Services generate immediate value and insight; validated solutions evolve into products and eventually platforms.",
    },
  ],
  contact: {
    phoneRaw: "9330388612",
    phoneDisplay: "+91 93303 88612",
    phoneHref: "tel:+919330388612",
    whatsappNumber: "919330388612",
    whatsappHref:
      "https://wa.me/919330388612?text=Hello%20ADXverse%2C%20I%20would%20like%20to%20discuss%20a%20project.",
    publicEmail: "contact@adxverse.com",
    publicEmailHref: "mailto:contact@adxverse.com",
    directEmail: "altamash@adxverse.com",
    directEmailHref: "mailto:altamash@adxverse.com",
    address: {
      streetAddress: "170/1 AJC Bose Road",
      addressLocality: "Kolkata",
      addressRegion: "West Bengal",
      postalCode: "700014",
      addressCountry: "IN",
      countryName: "India",
      full: "170/1 AJC Bose Road, Kolkata 700014, West Bengal, India",
      mapSearchUrl:
        "https://www.google.com/maps/search/?api=1&query=170%2F1%20AJC%20Bose%20Road%2C%20Kolkata%20700014",
    },
  },
  // Verified social URLs — populated from confirmed profiles and overridable via env.
  social: {
    linkedin:
      normalizeHttpsUrl(process.env.NEXT_PUBLIC_LINKEDIN_URL) ??
      "https://www.linkedin.com/in/md-altamash-asgar/",
    instagram:
      normalizeHttpsUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL) ??
      "https://www.instagram.com/official.adxverse/",
    facebook:
      normalizeHttpsUrl(process.env.NEXT_PUBLIC_FACEBOOK_URL) ??
      "https://www.facebook.com/profile.php?id=61589451527359",
    youtube: normalizeHttpsUrl(process.env.NEXT_PUBLIC_YOUTUBE_URL),
    gbp: normalizeHttpsUrl(process.env.NEXT_PUBLIC_GBP_URL),
  },
} as const;

export function getVerifiedSameAs(): string[] {
  return [
    ADXVERSE.social.instagram,
    ADXVERSE.social.facebook,
    ADXVERSE.social.linkedin,
    ADXVERSE.social.youtube,
  ].filter((url): url is string => Boolean(url));
}

export const DISCOVERY_SOURCES = [
  "Google Search",
  "Google Maps",
  "ChatGPT or another AI assistant",
  "Social media",
  "YouTube",
  "Referral",
  "Existing relationship",
  "Other",
] as const;

export const BUDGET_RANGES = [
  "Prefer to discuss",
  "Exploratory / advisory scope",
  "Single-division project",
  "Multi-division programme",
] as const;

export const TIMELINE_OPTIONS = [
  "Flexible / exploring",
  "Immediate (within 30 days)",
  "Next 1–3 months",
  "Next 3–6 months",
] as const;
