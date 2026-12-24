import { ADXVERSE, SITE_URL, getVerifiedSameAs } from "@/lib/site";
import { DIVISIONS, type Division } from "@/content/divisions";

export function organizationSchema() {
  const sameAs = getVerifiedSameAs();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ADXVERSE.organizationId,
    name: ADXVERSE.name,
    alternateName: ["ADXverse Group", "ADXverse Kolkata"],
    disambiguatingDescription:
      "ADXverse (ADXverse Group, Kolkata, India) is a multidisciplinary technology, creativity and engineering group operating five equal divisions: ADX AI, ADX Growth, ADX Digital, ADX Nexus and ADX Studios. Distinct from dictionary terms or unrelated companies.",
    url: `${SITE_URL}/`,
    description:
      "A technology, creativity and engineering group operating through five business divisions.",
    email: ADXVERSE.contact.publicEmail,
    telephone: `+91-${ADXVERSE.contact.phoneRaw}`,
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        telephone: `+91-${ADXVERSE.contact.phoneRaw}`,
        email: ADXVERSE.contact.publicEmail,
        areaServed: "IN",
        availableLanguage: ["en"],
      },
    ],
    address: {
      "@type": "PostalAddress",
      streetAddress: ADXVERSE.contact.address.streetAddress,
      addressLocality: ADXVERSE.contact.address.addressLocality,
      addressRegion: ADXVERSE.contact.address.addressRegion,
      postalCode: ADXVERSE.contact.address.postalCode,
      addressCountry: ADXVERSE.contact.address.addressCountry,
    },
    areaServed: [
      { "@type": "City", name: "Kolkata" },
      { "@type": "AdministrativeArea", name: "West Bengal" },
      { "@type": "Country", name: "India" },
    ],
    subOrganization: DIVISIONS.map((division) => ({
      "@type": "Organization",
      name: division.name,
      url: `${SITE_URL}/businesses/${division.slug}`,
    })),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function websiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": ADXVERSE.websiteId,
    url: `${SITE_URL}/`,
    name: ADXVERSE.name,
    publisher: { "@id": ADXVERSE.organizationId },
    inLanguage: ADXVERSE.inLanguage,
  };
}

export function serviceSchema(division: Division) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${SITE_URL}/businesses/${division.slug}#service`,
    name: `${division.name} — ${division.shortTagline}`,
    serviceType: division.serviceType,
    url: `${SITE_URL}/businesses/${division.slug}`,
    provider: { "@id": ADXVERSE.organizationId },
    areaServed: [
      { "@type": "City", name: "Kolkata" },
      { "@type": "AdministrativeArea", name: "West Bengal" },
      { "@type": "Country", name: "India" },
    ],
    description: division.directAnswer,
  };
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${SITE_URL}${item.path === "/" ? "/" : item.path}`,
    })),
  };
}

export function articleSchema(article: {
  slug: string;
  title: string;
  directAnswer: string;
  author: string;
  datePublished: string;
  dateReviewed: string;
  category: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${SITE_URL}/insights/${article.slug}#article`,
    headline: article.title,
    description: article.directAnswer,
    articleSection: article.category,
    datePublished: article.datePublished,
    dateModified: article.dateReviewed,
    author: {
      "@type": "Organization",
      name: article.author,
      url: `${SITE_URL}/`,
    },
    publisher: { "@id": ADXVERSE.organizationId },
    mainEntityOfPage: `${SITE_URL}/insights/${article.slug}`,
    inLanguage: ADXVERSE.inLanguage,
  };
}

export function contactPageSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    "@id": `${SITE_URL}/contact#contactpage`,
    url: `${SITE_URL}/contact`,
    name: `Contact ${ADXVERSE.name}`,
    description: `Contact ${ADXVERSE.name} for AI automation, branding & SEO, software development, signage & fabrication, or interior & spatial design enquiries.`,
    mainEntity: { "@id": ADXVERSE.organizationId },
    inLanguage: ADXVERSE.inLanguage,
  };
}

export function localBusinessSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    "@id": `${SITE_URL}/locations/kolkata#localbusiness`,
    name: ADXVERSE.name,
    url: `${SITE_URL}/locations/kolkata`,
    parentOrganization: { "@id": ADXVERSE.organizationId },
    telephone: `+91-${ADXVERSE.contact.phoneRaw}`,
    email: ADXVERSE.contact.publicEmail,
    address: {
      "@type": "PostalAddress",
      streetAddress: ADXVERSE.contact.address.streetAddress,
      addressLocality: ADXVERSE.contact.address.addressLocality,
      addressRegion: ADXVERSE.contact.address.addressRegion,
      postalCode: ADXVERSE.contact.address.postalCode,
      addressCountry: ADXVERSE.contact.address.addressCountry,
    },
    areaServed: [
      { "@type": "City", name: "Kolkata" },
      { "@type": "AdministrativeArea", name: "West Bengal" },
      { "@type": "Country", name: "India" },
    ],
  };
}

export function faqPageSchema(
  items: ReadonlyArray<{ question: string; answer: string }>,
  pagePath = "/",
) {
  const url = `${SITE_URL}${pagePath === "/" ? "/" : pagePath}`;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${url}#faqpage`,
    url,
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function howToSchema(input: {
  name: string;
  description: string;
  pagePath?: string;
  steps: ReadonlyArray<{ name: string; text: string }>;
}) {
  const pagePath = input.pagePath ?? "/";
  const url = `${SITE_URL}${pagePath === "/" ? "/" : pagePath}`;
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    "@id": `${url}#howto`,
    name: input.name,
    description: input.description,
    url,
    step: input.steps.map((step, idx) => ({
      "@type": "HowToStep",
      position: idx + 1,
      name: step.name,
      text: step.text,
      url: `${url}#step-${idx + 1}`,
    })),
  };
}
