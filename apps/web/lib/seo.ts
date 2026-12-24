import { ADG_BUSINESS, SITE_URL } from "./adg-data";

export function buildLocalBusinessJsonLd() {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": ADG_BUSINESS.businessId,
    name: ADG_BUSINESS.legalName,
    alternateName: "ADG",
    founder: {
      "@type": "Person",
      name: ADG_BUSINESS.proprietor,
      jobTitle: "Founder & Proprietor",
    },
    foundingDate: ADG_BUSINESS.foundingDate,
    foundingLocation: {
      "@type": "Place",
      name: "Kolkata, West Bengal, India",
    },
    award: `${ADG_BUSINESS.pressFeature.recognition} (${ADG_BUSINESS.pressFeature.publication})`,
    subjectOf: {
      "@type": "Article",
      name: ADG_BUSINESS.pressFeature.articleTitle,
      headline: ADG_BUSINESS.pressFeature.articleTitle,
      url: ADG_BUSINESS.pressFeature.url,
      publisher: {
        "@type": "Organization",
        name: ADG_BUSINESS.pressFeature.publication,
      },
    },
    url: `${SITE_URL}/`,
    logo: `${SITE_URL}/adg-logo.png`,
    image: `${SITE_URL}/images/work/manyavar-heritage-led-fascia-kolkata.webp`,
    telephone: ADG_BUSINESS.phoneDisplay,
    geo: {
      "@type": "GeoCoordinates",
      latitude: 22.552875,
      longitude: 88.362396,
    },
    description:
      "AD Graphics & Company (ADG) is a Kolkata-based multidisciplinary design, signage, precision fabrication, and commercial interior execution studio.",
    address: {
      "@type": "PostalAddress",
      streetAddress: ADG_BUSINESS.office.street,
      addressLocality: ADG_BUSINESS.office.city,
      addressRegion: ADG_BUSINESS.office.region,
      postalCode: ADG_BUSINESS.office.postalCode,
      addressCountry: "IN",
    },
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone: ADG_BUSINESS.phoneDisplay,
        contactType: "sales",
        areaServed: "IN",
        availableLanguage: ["English", "Hindi", "Bengali"],
        ...(ADG_BUSINESS.contactEmail ? { email: ADG_BUSINESS.contactEmail } : {}),
      },
    ],
    department: [
      {
        "@type": "LocalBusiness",
        name: `${ADG_BUSINESS.legalName} — Fabrication & Manufacturing Facility`,
        telephone: ADG_BUSINESS.phoneDisplay,
        hasMap: ADG_BUSINESS.factory.mapUrl,
        address: {
          "@type": "PostalAddress",
          streetAddress: ADG_BUSINESS.factory.street,
          addressLocality: ADG_BUSINESS.factory.city,
          addressRegion: ADG_BUSINESS.factory.region,
          postalCode: ADG_BUSINESS.factory.postalCode,
          addressCountry: "IN",
        },
      },
    ],
    areaServed: [
      {
        "@type": "City",
        name: "Kolkata",
      },
      {
        "@type": "State",
        name: "West Bengal",
      },
    ],
    knowsAbout: [
      "LED Signage",
      "3D Acrylic Letters",
      "Stainless Steel Metal Letters",
      "ACP Signage and Cladding",
      "CNC Jali Cutting",
      "Commercial Interior Design and Execution",
      "Retail Branding",
      "Custom Metal Fabrication",
      "Custom Furniture Fabrication",
    ],
  };

  if (ADG_BUSINESS.contactEmail) {
    data.email = ADG_BUSINESS.contactEmail;
  }
  if (ADG_BUSINESS.gbpUrl) {
    data.hasMap = ADG_BUSINESS.gbpUrl;
  }

  const sameAs = [
    ADG_BUSINESS.social.instagram,
    ADG_BUSINESS.social.linkedin,
    ADG_BUSINESS.social.facebook,
    ...(ADG_BUSINESS.hasCustomGbpUrl ? [ADG_BUSINESS.gbpUrl] : []),
  ].filter((url): url is string => Boolean(url));

  if (sameAs.length > 0) {
    data.sameAs = sameAs;
  }

  return data;
}

export function buildWebsiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": ADG_BUSINESS.websiteId,
    url: `${SITE_URL}/`,
    name: ADG_BUSINESS.legalName,
    publisher: {
      "@id": ADG_BUSINESS.businessId,
    },
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: ["h1", ".aeo-answer-first"],
    },
    inLanguage: "en-IN",
  };
}

export function buildPersonJsonLd() {
  return buildLeadershipJsonLd()[0];
}

export function buildLeadershipJsonLd() {
  const workLocation = {
    "@type": "Place",
    name: ADG_BUSINESS.office.label,
    address: {
      "@type": "PostalAddress",
      streetAddress: ADG_BUSINESS.office.street,
      addressLocality: ADG_BUSINESS.office.city,
      addressRegion: ADG_BUSINESS.office.region,
      postalCode: ADG_BUSINESS.office.postalCode,
      addressCountry: "IN",
    },
  };

  return [
    {
      "@context": "https://schema.org",
      "@type": "Person",
      "@id": `${SITE_URL}/#founder`,
      name: ADG_BUSINESS.proprietor,
      jobTitle: "Founder & Proprietor",
      worksFor: {
        "@id": ADG_BUSINESS.businessId,
      },
      workLocation,
    },
  ];
}

export function buildWebPageJsonLd(params: {
  path: string;
  title: string;
  description: string;
}) {
  const url = `${SITE_URL}${params.path === "/" ? "/" : params.path}`;
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: params.title,
    description: params.description,
    isPartOf: { "@id": ADG_BUSINESS.websiteId },
    about: { "@id": ADG_BUSINESS.businessId },
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: ["h1", ".aeo-answer-first"],
    },
    inLanguage: "en-IN",
  };
}

export function buildBreadcrumbJsonLd(
  items: readonly { name: string; path: string }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

export function buildServiceJsonLd(params: {
  slug: string;
  title: string;
  description: string;
  serviceType: string;
}) {
  const url = `${SITE_URL}/services/${params.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    url,
    name: params.title,
    serviceType: params.serviceType,
    description: params.description,
    provider: {
      "@id": ADG_BUSINESS.businessId,
    },
    areaServed: {
      "@type": "City",
      name: "Kolkata",
    },
  };
}

export function buildArticleJsonLd(params: {
  slug: string;
  title: string;
  description: string;
  datePublished?: string;
}) {
  const url = `${SITE_URL}/insights/${params.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    mainEntityOfPage: url,
    headline: params.title,
    description: params.description,
    ...(params.datePublished ? { datePublished: params.datePublished } : {}),
    author: {
      "@id": ADG_BUSINESS.businessId,
    },
    publisher: {
      "@id": ADG_BUSINESS.businessId,
    },
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: ["h1", ".aeo-answer-first"],
    },
    inLanguage: "en-IN",
  };
}

export function buildFaqJsonLd(
  faqs: readonly { question: string; answer: string }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
