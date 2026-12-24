import { z } from "zod";
import { DISCOVERY_SOURCES } from "@/lib/site";

export const DIVISION_SLUGS = [
  "adx-ai",
  "adx-growth",
  "adx-digital",
  "adx-nexus",
  "adx-studios",
  "multi-division",
] as const;

export const enquirySchema = z
  .object({
    name: z.string().trim().min(2, "Please enter your name.").max(120),
    company: z.string().trim().max(160).optional().or(z.literal("")),
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .max(180)
      .optional()
      .or(z.literal("")),
    phone: z
      .string()
      .trim()
      .max(30)
      .optional()
      .or(z.literal("")),
    division: z.enum(DIVISION_SLUGS).default("multi-division"),
    service: z.string().trim().max(160).optional().or(z.literal("")),
    location: z.string().trim().max(160).optional().or(z.literal("")),
    budget: z.string().trim().max(100).optional().or(z.literal("")),
    timeline: z.string().trim().max(100).optional().or(z.literal("")),
    requirement: z
      .string()
      .trim()
      .min(10, "Please share a brief description of your requirement.")
      .max(3000),
    source: z.enum(DISCOVERY_SOURCES).optional().or(z.literal("")),
    sourcePage: z.string().trim().max(240).optional().or(z.literal("")),
    channel: z.enum(["website-form", "adx-bot"]).default("website-form"),
    consent: z.literal(true, {
      errorMap: () => ({
        message: "Please confirm permission for ADXverse to follow up.",
      }),
    }),
    // Anti-spam honeypot field — must stay empty
    website: z.string().max(0).optional().or(z.literal("")),
    utmSource: z.string().trim().max(100).optional().or(z.literal("")),
    utmMedium: z.string().trim().max(100).optional().or(z.literal("")),
    utmCampaign: z.string().trim().max(120).optional().or(z.literal("")),
  })
  .refine(
    (data) => Boolean(data.email?.trim()) || Boolean(data.phone?.trim()),
    {
      message: "Please provide either an email address or a phone number.",
      path: ["email"],
    },
  );

export type EnquiryInput = z.infer<typeof enquirySchema>;
