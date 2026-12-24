import type { Division } from "@/content/divisions";

export function DivisionHeroVisual({ slug }: { slug: Division["slug"] }) {
  if (slug === "adx-ai") {
    return (
      <div className="rounded-xl border border-white/12 bg-[#121316]/90 p-5 sm:p-6">
        <p className="font-display text-[10.5px] uppercase tracking-[0.2em] text-[#E7C96D]">
          System Topology · Grounded Workflow
        </p>
        <svg
          viewBox="0 0 380 230"
          className="mt-4 w-full"
          role="img"
          aria-label="ADX AI grounded workflow topology showing intake, approved knowledge retrieval, validation, and human oversight"
        >
          <defs>
            <linearGradient id="aiLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#E7C96D" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          {/* Connection lines */}
          <path d="M88 55 H140 V115 H165" stroke="url(#aiLine)" strokeWidth="1.2" fill="none" />
          <path d="M88 175 H140 V115 H165" stroke="url(#aiLine)" strokeWidth="1.2" fill="none" />
          <path d="M250 115 H285 V65 H300" stroke="url(#aiLine)" strokeWidth="1.2" fill="none" />
          <path d="M250 115 H285 V165 H300" stroke="url(#aiLine)" strokeWidth="1.2" fill="none" />

          {/* Input nodes */}
          <rect x="8" y="34" width="80" height="42" rx="4" fill="#18191D" stroke="rgba(255,255,255,0.2)" />
          <text x="48" y="59" textAnchor="middle" fill="#E5E7EB" fontSize="9.5" fontFamily="monospace">ENQUIRY</text>

          <rect x="8" y="154" width="80" height="42" rx="4" fill="#18191D" stroke="rgba(255,255,255,0.2)" />
          <text x="48" y="179" textAnchor="middle" fill="#E5E7EB" fontSize="9.5" fontFamily="monospace">DOCS / KB</text>

          {/* Core grounded node */}
          <rect x="165" y="80" width="85" height="70" rx="6" fill="#1E1A0E" stroke="#D4AF37" strokeWidth="1.4" />
          <text x="207.5" y="109" textAnchor="middle" fill="#E7C96D" fontSize="9" fontFamily="monospace">GUARDED</text>
          <text x="207.5" y="123" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace">AI ENGINE</text>
          <text x="207.5" y="138" textAnchor="middle" fill="#989EA8" fontSize="7.5" fontFamily="monospace">+ VALIDATION</text>

          {/* Output nodes */}
          <rect x="300" y="44" width="72" height="42" rx="4" fill="#18191D" stroke="rgba(255,255,255,0.2)" />
          <text x="336" y="69" textAnchor="middle" fill="#E5E7EB" fontSize="9" fontFamily="monospace">CRM / API</text>

          <rect x="300" y="144" width="72" height="42" rx="4" fill="#18191D" stroke="rgba(212,175,55,0.55)" />
          <text x="336" y="169" textAnchor="middle" fill="#E7C96D" fontSize="8.8" fontFamily="monospace">HUMAN QA</text>
        </svg>
        <p className="mt-3 text-[11px] leading-relaxed text-[#989EA8]">
          Deterministic rules govern permissions and pricing; AI assists with
          retrieval, classification and structured summaries.
        </p>
      </div>
    );
  }

  if (slug === "adx-growth") {
    return (
      <div className="rounded-xl border border-[#141518]/12 bg-[#F4F3EF] p-6">
        <p className="font-display text-[10.5px] uppercase tracking-[0.2em] text-[#8A6B13]">
          Discovery Architecture
        </p>
        <div className="mt-5 space-y-3">
          {[
            { label: "SEO", title: "Crawlable Search Foundations", width: "w-full" },
            { label: "AEO", title: "Direct Buyer-Answer Clarity", width: "w-[86%]" },
            { label: "GEO", title: "Consistent Entity Facts for AI", width: "w-[74%]" },
            { label: "CRO", title: "Qualified Enquiry Conversion", width: "w-[62%]" },
          ].map((row) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-display font-semibold tracking-[0.12em] text-[#8A6B13]">
                  {row.label}
                </span>
                <span className="text-[#4B5059]">{row.title}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#141518]/8">
                <div className={`h-2 rounded-full bg-[#141518] ${row.width}`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (slug === "adx-digital") {
    return (
      <div className="rounded-xl border border-white/12 bg-[#12151A] p-5 sm:p-6">
        <p className="font-display text-[10.5px] uppercase tracking-[0.2em] text-[#E7C96D]">
          Engineering Stack Blueprint
        </p>
        <div className="mt-4 space-y-2.5 font-display text-xs">
          {[
            { layer: "L1 · INTERFACE", detail: "Accessible SSR React · TypeScript · Core Web Vitals" },
            { layer: "L2 · EXPERIENCE", detail: "Progressive 3D (R3F) · Motion · Static Fallbacks" },
            { layer: "L3 · API & GUARD", detail: "Zod Validation · Rate Limits · Security Headers" },
            { layer: "L4 · DATA & OPS", detail: "PostgreSQL · CRM Webhooks · Observability" },
          ].map((item, idx) => (
            <div
              key={item.layer}
              className={`rounded-md border px-3.5 py-3 ${
                idx === 2
                  ? "border-[#D4AF37]/50 bg-[#D4AF37]/10"
                  : "border-white/10 bg-white/[0.03]"
              }`}
            >
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#E7C96D]">
                {item.layer}
              </p>
              <p className="mt-1 font-sans text-xs text-[#DDE1E8]">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (slug === "adx-nexus") {
    return (
      <div className="rounded-xl border border-[#D4AF37]/25 bg-[#191714] p-5 sm:p-6">
        <p className="font-display text-[10.5px] uppercase tracking-[0.2em] text-[#E7C96D]">
          Elevation Section · Signage Assembly
        </p>
        <svg
          viewBox="0 0 380 215"
          className="mt-4 w-full"
          role="img"
          aria-label="ADX Nexus architectural signage elevation diagram showing wall anchor, structural frame, ACP fascia and illuminated acrylic lettering"
        >
          {/* Wall */}
          <rect x="20" y="20" width="28" height="175" fill="#2A2620" stroke="rgba(255,255,255,0.22)" />
          <line x1="20" y1="35" x2="48" y2="20" stroke="rgba(255,255,255,0.12)" />
          <line x1="20" y1="65" x2="48" y2="50" stroke="rgba(255,255,255,0.12)" />
          <line x1="20" y1="95" x2="48" y2="80" stroke="rgba(255,255,255,0.12)" />
          <line x1="20" y1="125" x2="48" y2="110" stroke="rgba(255,255,255,0.12)" />
          <line x1="20" y1="155" x2="48" y2="140" stroke="rgba(255,255,255,0.12)" />
          <line x1="20" y1="185" x2="48" y2="170" stroke="rgba(255,255,255,0.12)" />

          {/* Steel frame */}
          <rect x="48" y="42" width="46" height="130" fill="none" stroke="#C5C5C5" strokeWidth="1.5" strokeDasharray="4 3" />
          {/* ACP Cladding */}
          <rect x="94" y="34" width="20" height="146" fill="#222328" stroke="#E7C96D" strokeWidth="1.2" />
          {/* LED Channel */}
          <rect x="114" y="64" width="38" height="86" fill="#2F2918" stroke="#D4AF37" strokeWidth="1.5" />
          <rect x="152" y="64" width="8" height="86" fill="#F2DA83" opacity="0.88" />

          {/* Callouts */}
          <line x1="34" y1="190" x2="180" y2="190" stroke="rgba(255,255,255,0.22)" />
          <text x="190" y="193" fill="#C5C5C5" fontSize="9" fontFamily="monospace">WALL &amp; ANCHORS</text>

          <line x1="71" y1="42" x2="180" y2="42" stroke="rgba(255,255,255,0.22)" />
          <text x="190" y="45" fill="#C5C5C5" fontSize="9" fontFamily="monospace">STRUCTURAL SUBFRAME</text>

          <line x1="104" y1="78" x2="180" y2="78" stroke="#D4AF37" />
          <text x="190" y="81" fill="#E7C96D" fontSize="9" fontFamily="monospace">ACP CLADDING PANEL</text>

          <line x1="138" y1="112" x2="180" y2="112" stroke="#D4AF37" />
          <text x="190" y="115" fill="#FFFFFF" fontSize="9" fontFamily="monospace">CNC METAL / LED CHANNEL</text>

          <line x1="160" y1="145" x2="180" y2="145" stroke="#F2DA83" />
          <text x="190" y="148" fill="#F2DA83" fontSize="9" fontFamily="monospace">DIFFUSED ACRYLIC FACE</text>
        </svg>
      </div>
    );
  }

  /* ADX Studios — gallery spatial proportion frame */
  return (
    <div className="rounded-xl border border-[#141518]/12 bg-white p-6">
      <p className="font-display text-[10.5px] uppercase tracking-[0.2em] text-[#8A6B13]">
        Spatial Study · Proportion &amp; Light
      </p>
      <div className="mt-4 grid grid-cols-12 grid-rows-2 gap-2.5 h-[190px]">
        <div className="col-span-7 row-span-2 flex flex-col justify-between rounded-md bg-[#141518] p-4 text-white">
          <span className="font-display text-[10px] tracking-[0.2em] text-[#E7C96D]">
            VOLUME
          </span>
          <span className="text-xs leading-snug text-[#D4D8E0]">
            Circulation, acoustics &amp; natural daylighting
          </span>
        </div>
        <div className="col-span-5 flex flex-col justify-between rounded-md border border-[#141518]/12 bg-[#ECEEF1] p-3">
          <span className="font-display text-[10px] tracking-[0.2em] text-[#8A6B13]">
            MATERIAL
          </span>
          <span className="text-[11px] text-[#4B5059]">Finish boards &amp; durability</span>
        </div>
        <div className="col-span-5 flex flex-col justify-between rounded-md border border-[#8A6B13]/35 bg-[#F8F6F0] p-3">
          <span className="font-display text-[10px] tracking-[0.2em] text-[#8A6B13]">
            IDENTITY
          </span>
          <span className="text-[11px] text-[#4B5059]">Brand walls &amp; visual craft</span>
        </div>
      </div>
    </div>
  );
}

export function DivisionSpecialtyMatrix({ slug }: { slug: Division["slug"] }) {
  if (slug === "adx-ai") {
    return (
      <div className="overflow-x-auto rounded-xl border border-white/12 bg-[#141518]">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="border-b border-white/10 font-display text-[11px] uppercase tracking-[0.18em] text-[#E7C96D]">
            <tr>
              <th className="px-6 py-4">Capability Tier</th>
              <th className="px-6 py-4">Best Suited For</th>
              <th className="px-6 py-4">Control Boundary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/8 text-[#C5C5C5]">
            <tr>
              <td className="px-6 py-4 font-medium text-white">Rule-Based Automation</td>
              <td className="px-6 py-4">Routing forms, alerts, status syncs, validations</td>
              <td className="px-6 py-4">100% deterministic logic</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-white">Grounded AI Assistant</td>
              <td className="px-6 py-4">Service discovery, FAQ retrieval, lead intake</td>
              <td className="px-6 py-4">Approved documents only + human handoff</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-white">Tool-Using Agent Workflow</td>
              <td className="px-6 py-4">Multi-step triage, internal document synthesis</td>
              <td className="px-6 py-4">Scoped APIs, audit logs &amp; approval gates</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-white">Proprietary Systems (ADX OS)</td>
              <td className="px-6 py-4">Recurring internal &amp; client operating workflows</td>
              <td className="px-6 py-4">RBAC governance, Postgres &amp; backups</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  if (slug === "adx-growth") {
    return (
      <div className="overflow-x-auto rounded-xl border border-[#141518]/12 bg-white">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="border-b border-[#141518]/10 bg-[#F4F3EF] font-display text-[11px] uppercase tracking-[0.18em] text-[#8A6B13]">
            <tr>
              <th className="px-6 py-4">Discipline</th>
              <th className="px-6 py-4">Primary Goal</th>
              <th className="px-6 py-4">Key Output</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#141518]/8 text-[#4B5059]">
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">Technical &amp; On-Page SEO</td>
              <td className="px-6 py-4">Crawlability, index hygiene &amp; commercial search rankings</td>
              <td className="px-6 py-4">Clean URLs, metadata, sitemaps &amp; CWV</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">Answer Engine Opt. (AEO)</td>
              <td className="px-6 py-4">Clear, concise responses to high-intent buyer questions</td>
              <td className="px-6 py-4">Answer-first copy, tables &amp; FAQs</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">Generative Engine Opt. (GEO)</td>
              <td className="px-6 py-4">Accurate brand &amp; entity understanding in AI search</td>
              <td className="px-6 py-4">Entity consistency &amp; factual schema</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">Brand &amp; Conversion Funnel</td>
              <td className="px-6 py-4">Turning discovery traffic into qualified enquiries</td>
              <td className="px-6 py-4">Positioning, CTAs &amp; GA4 attribution</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  if (slug === "adx-digital") {
    return (
      <div className="overflow-x-auto rounded-xl border border-[#141518]/12 bg-white">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="border-b border-[#141518]/10 bg-[#ECEEF1] font-display text-[11px] uppercase tracking-[0.18em] text-[#8A6B13]">
            <tr>
              <th className="px-6 py-4">Build Type</th>
              <th className="px-6 py-4">When to Choose It</th>
              <th className="px-6 py-4">Architectural Priority</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#141518]/8 text-[#4B5059]">
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">Corporate / Flagship Website</td>
              <td className="px-6 py-4">Brand authority, search discovery &amp; enquiry capture</td>
              <td className="px-6 py-4">SSR HTML, speed, SEO &amp; progressive visuals</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">Web Application / Portal</td>
              <td className="px-6 py-4">Logins, dashboards, approvals &amp; live workflows</td>
              <td className="px-6 py-4">Auth, role permissions &amp; predictable state</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">Custom Business Software</td>
              <td className="px-6 py-4">Replacing fragile spreadsheets &amp; manual processes</td>
              <td className="px-6 py-4">Relational schema, audit trail &amp; backups</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">API &amp; Cloud Integration</td>
              <td className="px-6 py-4">Connecting CRMs, forms, messaging &amp; ERP tools</td>
              <td className="px-6 py-4">Strict validation, retries &amp; secrets hygiene</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  if (slug === "adx-nexus") {
    return (
      <div className="overflow-x-auto rounded-xl border border-[#141518]/12 bg-white">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="border-b border-[#141518]/10 bg-[#F4F3EF] font-display text-[11px] uppercase tracking-[0.18em] text-[#8A6B13]">
            <tr>
              <th className="px-6 py-4">Material / System</th>
              <th className="px-6 py-4">Typical Application</th>
              <th className="px-6 py-4">Selection Considerations</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#141518]/8 text-[#4B5059]">
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">ACP Cladding &amp; Fascia</td>
              <td className="px-6 py-4">Exterior building fronts &amp; retail signboards</td>
              <td className="px-6 py-4">Panel grade, wind load &amp; weather sealing</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">LED &amp; Acrylic Lettering</td>
              <td className="px-6 py-4">Illuminated corporate logos &amp; store signs</td>
              <td className="px-6 py-4">Viewing distance, IP rating &amp; service access</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">CNC Cut Panels &amp; Screens</td>
              <td className="px-6 py-4">Architectural partitions &amp; reception backdrops</td>
              <td className="px-6 py-4">Substrate thickness, edge finish &amp; fixing points</td>
            </tr>
            <tr>
              <td className="px-6 py-4 font-medium text-[#141518]">Metal &amp; Wayfinding Systems</td>
              <td className="px-6 py-4">Office directories, safety &amp; pylon signage</td>
              <td className="px-6 py-4">Legibility contrast, corrosion &amp; mounting safety</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-3">
      {[
        {
          index: "A",
          title: "Concept & Spatial Strategy",
          description:
            "Zoning diagrams, circulation analysis and brand-aligned spatial narrative tailored to real headcount and operational use.",
        },
        {
          index: "B",
          title: "Visualisation & Direction",
          description:
            "3D architectural previews, graphic identity integration, photography/video planning and physical finish boards reviewed under light.",
        },
        {
          index: "C",
          title: "Execution Coordination",
          description:
            "Working drawings, lighting/MEP alignment, material specs and site supervision—partnering directly with ADX Nexus where fabrication applies.",
        },
      ].map((col) => (
        <div
          key={col.index}
          className="rounded-xl border border-[#141518]/10 bg-white p-6 sm:p-7"
        >
          <span className="font-display text-xs uppercase tracking-[0.2em] text-[#8A6B13]">
            Pillar {col.index}
          </span>
          <h3 className="mt-3 text-lg font-medium text-[#141518]">{col.title}</h3>
          <p className="mt-2.5 text-sm leading-[1.68] text-[#4B5059]">
            {col.description}
          </p>
        </div>
      ))}
    </div>
  );
}
