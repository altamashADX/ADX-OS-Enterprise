"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Send,
  UserRound,
  X,
} from "lucide-react";
import { DIVISIONS } from "@/content/divisions";
import { ADXVERSE } from "@/lib/site";
import { trackEvent } from "@/lib/analytics/events";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: { title: string; url: string }[];
  suggestLeadCapture?: boolean;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Welcome to ADXverse. I'm ADX Bot, your AI digital assistant. I can help you explore our five divisions, understand verified services, find relevant guides and connect you with the right team. What would you like to accomplish?",
};

const QUICK_PROMPTS = [
  "Explore our businesses.",
  "I need AI automation.",
  "I need a website or software.",
  "I need signage or fabrication.",
  "I need interior design.",
  "Discuss a project.",
];

export function AdxBotWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"chat" | "lead">("chat");
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [detectedDivision, setDetectedDivision] = useState("multi-division");
  const [providerLabel, setProviderLabel] = useState<string>("Grounded knowledge assistant");

  // Lead handoff form state
  const [leadName, setLeadName] = useState("");
  const [leadCompany, setLeadCompany] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadLocation, setLeadLocation] = useState("");
  const [leadRequirement, setLeadRequirement] = useState("");
  const [leadConsent, setLeadConsent] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadDone, setLeadDone] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const msgCounter = useRef(0);
  const nextId = (prefix: string) => {
    msgCounter.current += 1;
    return `${prefix}-${msgCounter.current}`;
  };

  useEffect(() => {
    function handleOpenEvent() {
      setOpen(true);
    }
    window.addEventListener("adx-bot:open", handleOpenEvent);
    return () => window.removeEventListener("adx-bot:open", handleOpenEvent);
  }, []);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open, mode]);

  function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (next) {
      trackEvent("adx_bot_open", { source_page: pathname, cta_location: "floating" });
    }
  }

  function startLeadHandoff(prefill?: string) {
    setMode("lead");
    if (prefill && !leadRequirement) setLeadRequirement(prefill);
    trackEvent("adx_bot_lead_started", {
      division: detectedDivision,
      source_page: pathname,
    });
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    if (trimmed.toLowerCase() === "discuss a project.") {
      startLeadHandoff();
      return;
    }

    const userMsg: ChatMessage = {
      id: nextId("u"),
      role: "user",
      content: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    trackEvent("adx_bot_message", { source_page: pathname });

    try {
      const apiMessages = nextMessages
        .filter((m) => m.id !== "welcome")
        .slice(-12)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiMessages,
          currentPath: pathname,
          intent: "chat",
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        provider?: "gemini" | "openai" | "local-grounded";
        recommendedDivision?: string;
        citations?: { title: string; url: string }[];
        suggestLeadCapture?: boolean;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: nextId("a-err"),
            role: "assistant",
            content:
              data.error ||
              `I'm unable to answer right now. Please contact our team directly at ${ADXVERSE.contact.phoneDisplay} or ${ADXVERSE.contact.publicEmail}.`,
          },
        ]);
        return;
      }

      if (data.provider === "gemini" || data.provider === "openai") {
        setProviderLabel("Live LLM · Grounded in approved info");
      } else if (data.provider === "local-grounded") {
        setProviderLabel("Deterministic mode · Approved knowledge base");
      }

      if (data.recommendedDivision) {
        setDetectedDivision(data.recommendedDivision);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: nextId("a"),
          role: "assistant",
          content: data.reply!,
          citations: data.citations,
          suggestLeadCapture: data.suggestLeadCapture,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId("a-net"),
          role: "assistant",
          content: `Connection interrupted. You can reach ADXverse directly on ${ADXVERSE.contact.phoneDisplay} or ${ADXVERSE.contact.publicEmail}.`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function handleLeadSubmit(e: FormEvent) {
    e.preventDefault();
    setLeadError(null);
    if (!leadName.trim() || !leadRequirement.trim()) {
      setLeadError("Please enter your name and project requirement.");
      return;
    }
    if (!leadEmail.trim() && !leadPhone.trim()) {
      setLeadError("Please provide an email address or phone number.");
      return;
    }
    if (!leadConsent) {
      setLeadError("Please confirm consent for ADXverse to follow up.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: leadRequirement.trim() }],
          currentPath: pathname,
          intent: "handoff",
          lead: {
            name: leadName.trim(),
            company: leadCompany.trim() || undefined,
            email: leadEmail.trim() || undefined,
            phone: leadPhone.trim() || undefined,
            division: detectedDivision,
            location: leadLocation.trim() || undefined,
            requirement: leadRequirement.trim(),
            consent: true,
          },
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setLeadError(data.error || "Unable to submit right now.");
        return;
      }

      trackEvent("adx_bot_lead_submitted", {
        division: detectedDivision,
        source_page: pathname,
      });
      trackEvent("adx_bot_human_handoff", {
        division: detectedDivision,
        source_page: pathname,
      });
      setLeadDone(
        data.message ||
          "Thank you. Your enquiry has been passed to the ADXverse team.",
      );
    } catch {
      setLeadError("Network error. Please call or WhatsApp us directly.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Floating Gold Launcher */}
      {!open && (
        <button
          type="button"
          onClick={toggleOpen}
          aria-label="Open ADX Bot"
          className="fixed right-4 bottom-4 z-40 inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/60 bg-[#0B0B0D]/90 px-4 py-2.5 text-[13px] font-medium text-[#F5F3EE] shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-xl transition-all hover:scale-[1.03] hover:border-[#E7C96D] hover:bg-[#171717]"
        >
          <Image
            src="/brand/adx-mark-gold.png"
            alt=""
            width={18}
            height={17}
            className="h-[15px] w-auto"
          />
          <span className="tracking-[-0.01em]">Ask ADXverse</span>
        </button>
      )}

      {/* Assistant Panel — full screen on mobile, docked side panel on desktop */}
      {open && (
        <section
          role="dialog"
          aria-label="ADX Bot Assistant"
          aria-modal="false"
          className="fixed inset-0 z-50 flex flex-col border-white/15 bg-[#0A0C10]/97 shadow-[0_24px_80px_rgba(0,0,0,0.8)] backdrop-blur-2xl sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[600px] sm:max-h-[84vh] sm:w-[400px] sm:rounded-xl sm:border"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#E7C96D]">
                <Bot className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <p className="font-display text-sm font-medium tracking-[0.06em] text-white">
                  ADX Bot
                </p>
                <p className="text-[10.5px] text-[#939AA6]">
                  {providerLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close ADX Bot"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 text-[#939AA6] transition-colors hover:border-white/30 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="flex border-b border-white/10 bg-[#0D1016] text-xs">
            <button
              type="button"
              onClick={() => setMode("chat")}
              className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 transition-colors ${
                mode === "chat"
                  ? "border-b border-[#D4AF37] font-medium text-[#E7C96D]"
                  : "text-[#939AA6] hover:text-white"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden />
              <span>Assistant</span>
            </button>
            <button
              type="button"
              onClick={() => startLeadHandoff()}
              className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 transition-colors ${
                mode === "lead"
                  ? "border-b border-[#D4AF37] font-medium text-[#E7C96D]"
                  : "text-[#939AA6] hover:text-white"
              }`}
            >
              <UserRound className="h-3.5 w-3.5" aria-hidden />
              <span>Human Handoff</span>
            </button>
          </div>

          {/* Body */}
          {mode === "chat" ? (
            <>
              <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[88%] whitespace-pre-line rounded-lg px-3.5 py-2.5 text-[13px] leading-relaxed ${
                        msg.role === "user"
                          ? "bg-[#D4AF37]/20 text-white border border-[#D4AF37]/35"
                          : "border border-white/10 bg-[#14171F] text-[#DDE1E8]"
                      }`}
                    >
                      {msg.content}
                    </div>

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {msg.citations.map((c) => (
                          <Link
                            key={c.url}
                            href={c.url}
                            className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10.5px] text-[#E7C96D] transition-colors hover:border-[#D4AF37]/50"
                          >
                            <span>{c.title}</span>
                            <ArrowUpRight className="h-2.5 w-2.5" aria-hidden />
                          </Link>
                        ))}
                      </div>
                    )}

                    {msg.suggestLeadCapture && (
                      <button
                        type="button"
                        onClick={() => startLeadHandoff()}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-1 text-[11px] font-medium text-[#E7C96D] transition-colors hover:bg-[#D4AF37]/20"
                      >
                        <span>Connect with our team</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden />
                      </button>
                    )}
                  </div>
                ))}

                {loading && (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#14171F] px-3 py-2 text-xs text-[#939AA6]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D4AF37]" aria-hidden />
                    <span>Checking approved ADXverse info…</span>
                  </div>
                )}

                {messages.length === 1 && (
                  <div className="pt-2">
                    <p className="mb-2 text-[10.5px] uppercase tracking-[0.16em] text-[#7D8593]">
                      Suggested prompts
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => sendMessage(prompt)}
                          className="rounded-full border border-white/12 bg-white/[0.03] px-3 py-1.5 text-[11.5px] text-[#C8CCD4] transition-colors hover:border-[#D4AF37]/60 hover:text-white"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="border-t border-white/10 bg-[#0D1016] p-3"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask about our divisions or services…"
                    maxLength={1000}
                    className="flex-1 rounded-md border border-white/12 bg-[#08090B] px-3 py-2 text-[13px] text-white placeholder-[#646B78] focus:border-[#D4AF37]/75 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    aria-label="Send message"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#D4AF37] text-[#08090B] transition-opacity hover:bg-[#E7C96D] disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <p className="mt-2 text-[10px] leading-tight text-[#646B78]">
                  AI disclosure: Replies are generated from approved ADXverse
                  info only. Do not share passwords or payment details.{" "}
                  <Link href="/privacy-policy" className="underline hover:text-[#C8CCD4]">
                    Privacy
                  </Link>
                </p>
              </form>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto px-4 py-4">
              {leadDone ? (
                <div className="space-y-3 rounded-lg border border-[#D4AF37]/30 bg-[#14171F] p-4 text-sm text-[#DDE1E8]">
                  <CheckCircle2 className="h-6 w-6 text-[#E7C96D]" aria-hidden />
                  <p className="leading-relaxed">{leadDone}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setLeadDone(null);
                      setMode("chat");
                    }}
                    className="text-xs font-medium text-[#E7C96D] underline underline-offset-4"
                  >
                    Return to chat
                  </button>
                </div>
              ) : (
                <form onSubmit={handleLeadSubmit} className="space-y-3 text-xs">
                  <p className="leading-relaxed text-[#939AA6]">
                    Share a brief enquiry and our team will follow up directly.
                    Or call / WhatsApp{" "}
                    <a
                      href={ADXVERSE.contact.phoneHref}
                      className="text-[#E7C96D] hover:underline"
                    >
                      {ADXVERSE.contact.phoneDisplay}
                    </a>
                    .
                  </p>
                  <input
                    type="text"
                    required
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="Your name *"
                    className="w-full rounded-md border border-white/15 bg-[#08090B] px-3 py-2 text-white placeholder-[#646B78] focus:border-[#D4AF37]/75 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={leadCompany}
                    onChange={(e) => setLeadCompany(e.target.value)}
                    placeholder="Company / organisation (optional)"
                    className="w-full rounded-md border border-white/15 bg-[#08090B] px-3 py-2 text-white placeholder-[#646B78] focus:border-[#D4AF37]/75 focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="email"
                      value={leadEmail}
                      onChange={(e) => setLeadEmail(e.target.value)}
                      placeholder="Email"
                      className="w-full rounded-md border border-white/15 bg-[#08090B] px-3 py-2 text-white placeholder-[#646B78] focus:border-[#D4AF37]/75 focus:outline-none"
                    />
                    <input
                      type="tel"
                      value={leadPhone}
                      onChange={(e) => setLeadPhone(e.target.value)}
                      placeholder="Phone / WhatsApp"
                      className="w-full rounded-md border border-white/15 bg-[#08090B] px-3 py-2 text-white placeholder-[#646B78] focus:border-[#D4AF37]/75 focus:outline-none"
                    />
                  </div>
                  <select
                    value={detectedDivision}
                    onChange={(e) => setDetectedDivision(e.target.value)}
                    className="w-full rounded-md border border-white/15 bg-[#08090B] px-3 py-2 text-white focus:border-[#D4AF37]/75 focus:outline-none"
                  >
                    <option value="multi-division">Division: Multi / Not sure</option>
                    {DIVISIONS.map((d) => (
                      <option key={d.slug} value={d.slug}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={leadLocation}
                    onChange={(e) => setLeadLocation(e.target.value)}
                    placeholder="Location (required for site/physical services)"
                    className="w-full rounded-md border border-white/15 bg-[#08090B] px-3 py-2 text-white placeholder-[#646B78] focus:border-[#D4AF37]/75 focus:outline-none"
                  />
                  <textarea
                    required
                    rows={3}
                    value={leadRequirement}
                    onChange={(e) => setLeadRequirement(e.target.value)}
                    placeholder="What would you like help with? *"
                    className="w-full rounded-md border border-white/15 bg-[#08090B] px-3 py-2 text-white placeholder-[#646B78] focus:border-[#D4AF37]/75 focus:outline-none"
                  />
                  <label className="flex items-start gap-2 text-[11px] text-[#939AA6]">
                    <input
                      type="checkbox"
                      checked={leadConsent}
                      onChange={(e) => setLeadConsent(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 accent-[#D4AF37]"
                    />
                    <span>
                      I consent to ADXverse contacting me regarding this enquiry.
                    </span>
                  </label>
                  {leadError && (
                    <p className="rounded border border-red-500/35 bg-red-950/35 px-2.5 py-1.5 text-[11px] text-red-200">
                      {leadError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#F5F6F8] py-2.5 text-xs font-semibold text-[#08090B] hover:bg-white disabled:opacity-50"
                  >
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : null}
                    <span>Send to ADXverse Team</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}
