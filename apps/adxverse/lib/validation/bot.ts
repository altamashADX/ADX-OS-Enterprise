import { z } from "zod";
import { DIVISION_SLUGS } from "@/lib/validation/enquiry";

export const botMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000),
});

export const botRequestSchema = z.object({
  messages: z.array(botMessageSchema).min(1).max(20),
  sessionId: z.string().trim().max(120).optional(),
  currentPath: z.string().trim().max(240).optional(),
  intent: z.enum(["chat", "handoff"]).default("chat"),
  lead: z
    .object({
      name: z.string().trim().min(2).max(120),
      company: z.string().trim().max(160).optional(),
      email: z.string().trim().email().max(180).optional().or(z.literal("")),
      phone: z.string().trim().max(30).optional().or(z.literal("")),
      division: z.enum(DIVISION_SLUGS).optional(),
      location: z.string().trim().max(160).optional(),
      requirement: z.string().trim().min(5).max(2000),
      consent: z.literal(true),
    })
    .optional(),
});

export type BotRequest = z.infer<typeof botRequestSchema>;
