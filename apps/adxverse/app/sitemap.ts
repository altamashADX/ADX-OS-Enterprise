import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { DIVISIONS } from "@/content/divisions";
import { INDUSTRIES } from "@/content/industries";
import { CAPABILITY_BLUEPRINTS } from "@/content/projects";
import { INSIGHTS } from "@/content/insights";

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: {
    path: string;
    priority: number;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  }[] = [
    { path: "", priority: 1.0, changeFrequency: "weekly" },
    { path: "/about", priority: 0.85, changeFrequency: "monthly" },
    { path: "/adx-os", priority: 0.92, changeFrequency: "weekly" },
    { path: "/businesses", priority: 0.95, changeFrequency: "weekly" },
    ...DIVISIONS.map((d) => ({
      path: `/businesses/${d.slug}`,
      priority: 0.9,
      changeFrequency: "monthly" as const,
    })),
    { path: "/industries", priority: 0.85, changeFrequency: "monthly" },
    ...INDUSTRIES.map((ind) => ({
      path: `/industries/${ind.slug}`,
      priority: 0.75,
      changeFrequency: "monthly" as const,
    })),
    { path: "/projects", priority: 0.85, changeFrequency: "monthly" },
    ...CAPABILITY_BLUEPRINTS.map((bp) => ({
      path: `/projects/${bp.slug}`,
      priority: 0.7,
      changeFrequency: "monthly" as const,
    })),
    { path: "/insights", priority: 0.8, changeFrequency: "weekly" },
    ...INSIGHTS.map((a) => ({
      path: `/insights/${a.slug}`,
      priority: 0.7,
      changeFrequency: "monthly" as const,
    })),
    { path: "/locations/kolkata", priority: 0.85, changeFrequency: "monthly" },
    { path: "/commercial-signage-kolkata", priority: 0.9, changeFrequency: "monthly" },
    { path: "/ai-automation-kolkata", priority: 0.9, changeFrequency: "monthly" },
    { path: "/tools/signage-area-estimator", priority: 0.8, changeFrequency: "monthly" },
    { path: "/contact", priority: 0.85, changeFrequency: "monthly" },
    { path: "/privacy-policy", priority: 0.3, changeFrequency: "yearly" },
  ];

  return entries.map((entry) => ({
    url: `${SITE_URL}${entry.path}`,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));
}
