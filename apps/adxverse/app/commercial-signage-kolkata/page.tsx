import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Calculator, CheckCircle2, MapPin, Plus } from "lucide-react";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageSchema } from "@/lib/schema/jsonld";
import { ADXVERSE, SITE_URL } from "@/lib/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Commercial Signage & ACP Cladding in Kolkata | ADXverse",
  description:
    "Survey-to-installation commercial signage, LED branding, ACP cladding and CNC fabrication in Kolkata by ADX Nexus (ADXverse Group). Request a site spec.",
  path: "/commercial-signage-kolkata",
});

const SPEC_ROWS = [
  {
    material: "ACP Panel (3 mm)",
    typicalUse: "Interior feature walls, fascia boards, low-wind storefront surrounds",
    note: "0.25–0.30 mm aluminium skin typical for light commercial interiors",
  },
  {
    material: "ACP Panel (4 mm)",
    typicalUse: "Exterior commercial facades, showroom elevations, building cladding",
    note: "Preferred balance of rigidity, weather resistance and foldability for Kolkata monsoons",
  },
  {
    material: "ACP Panel (6 mm) / FR Grade",
    typicalUse: "High-traffic facades, institutional buildings, fire-rated commercial sites",
    note: "Confirm fire-retardant (FR) core requirement against building norms and landlord guidelines",
  },
  {
    material: "3D Acrylic & LED Channel Letters",
    typicalUse: "Primary brand fascia, illuminated rooftop or canopy logos, reception walls",
    note: "Requires sealed IP65+ power supply routing and service-hatch planning",
  },
  {
    material: "SS / MS / Brass Fabrication",
    typicalUse: "Monument pylons, heavy-duty fascia frames, architectural fins and directional signs",
    note: "Primer + rust-inhibiting finish critical in humid Eastern India coastal air",
  },
];

const CHECKLIST = [
  "Measured site survey documenting wall plumbness, height, wind exposure and existing electrical points.",
  "Landlord, mall-management or Kolkata Municipal Corporation (KMC) fascia-permission check before fabrication.",
  "Approved shop drawings showing exact letter thickness, return depth, LED colour temperature and mounting fasteners.",
  "Material sample sign-off (ACP shade code, acrylic opacity, metallic finish and sealant colour).",
  "Accessible SMPS / transformer placement with safe maintenance clearance for future LED servicing.",
  "Coordinated night or off-hours installation window for active retail, hospital or corporate entrances.",
];

const FAQS = [
  {
    question: "How is commercial signage and ACP cladding cost calculated in Kolkata?",
    answer:
      "Signage and ACP fabrication pricing depends on actual measured surface area (sq ft), panel thickness and brand grade (3 mm, 4 mm or 6 mm FR), sub-frame steel or aluminium requirement, elevation height/scaffolding, LED module specification and electrical routing. ADXverse issues final quotes only after a measured site survey rather than guessing flat online rates.",
  },
  {
    question: "Which areas of Kolkata does ADX Nexus cover for site surveys?",
    answer:
      "From our base at 170/1 AJC Bose Road (Kolkata 700014), ADX Nexus coordinates site surveys across Entally, Park Street, Camac Street, Salt Lake Sector V, New Town, Ballygunge, Howrah and nearby Eastern India commercial corridors. Exact site-delivery and installation coverage is confirmed for every enquiry.",
  },
  {
    question: "Do I need municipal or building permission before installing exterior signage?",
    answer:
      "Most exterior commercial signage, projecting boards and illuminated facade installations require building-owner approval and applicable Kolkata Municipal Corporation (KMC) advertisement/display compliance. Confirm exact local permissions before production starts.",
  },
  {
    question: "Can ADXverse handle both interior design and exterior signage together?",
    answer:
      "Yes. ADX Nexus executes physical signage, ACP cladding, CNC routing and fabrication while ADX Studios leads interior layout, lighting and 3D visualisation under one unified ADXverse Group brief.",
  },
];

export default function CommercialSignageKolkataPage() {
  const serviceLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${SITE_URL}/commercial-signage-kolkata#service`,
    name: "Commercial Signage, LED Branding & ACP Cladding in Kolkata",
    serviceType: "Commercial Signage, ACP Cladding & Architectural Fabrication",
    url: `${SITE_URL}/commercial-signage-kolkata`,
    provider: { "@id": ADXVERSE.organizationId },
    areaServed: [
      { "@type": "City", name: "Kolkata" },
      { "@type": "AdministrativeArea", name: "West Bengal" },
    ],
    description:
      "Measured site survey, shop drawings, ACP cladding, LED signage, CNC fabrication and coordinated installation across Kolkata by ADX Nexus (ADXverse Group).",
  };

  return (
    <div className="bg-[#0B0B0D] pt-24 pb-24 text-[#F2EFE9] sm:pt-28">
      <JsonLd data={[serviceLd, faqPageSchema(FAQS, "/commercial-signage-kolkata")]} />
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Kolkata", path: "/locations/kolkata" },
            { name: "Commercial Signage & ACP Kolkata", path: "/commercial-signage-kolkata" },
          ]}
        />

        {/* Hero */}
        <section className="mt-10 grid gap-10 border-b border-white/10 pb-14 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className="font-serif text-lg italic text-[#E7C96D]">
              ADX Nexus · ADXverse Kolkata
            </p>
            <h1 className="text-hero-gradient mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.025em] sm:text-5xl">
              Commercial Signage, LED Branding &amp; ACP Cladding in Kolkata
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-[1.74] text-[#C8CCD4]">
              ADX Nexus (part of ADXverse Group, 170/1 AJC Bose Road, Kolkata
              700014) engineers physical brand environments from measured site
              survey through fabrication and installation. We build exterior ACP
              facades, illuminated LED channel letters, precision CNC-routed
              displays and corporate wayfinding built for Eastern India weather
              and real building conditions.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/contact?division=adx-nexus"
                className="inline-flex items-center gap-2 rounded-full bg-[#F5F3EE] px-6 py-3.5 text-sm font-semibold text-[#070708] transition-colors hover:bg-[#D4AF37]"
              >
                <span>Request a site survey</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href="/tools/signage-area-estimator"
                className="inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-3.5 text-sm text-[#E5E7EB] transition-colors hover:border-[#D4AF37] hover:text-[#F2DA83]"
              >
                <Calculator className="h-4 w-4 text-[#D4AF37]" aria-hidden />
                <span>Open ACP &amp; signage area estimator</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/12">
              <Image
                src="/images/blueprint-signage-exec.jpg"
                alt="Architectural bronze-fin ACP cladding and illuminated commercial signage visual study"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
              <p className="absolute bottom-4 left-5 flex items-center gap-1.5 text-xs text-[#F2DA83]">
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                <span>Concept study · Survey-to-install across Kolkata</span>
              </p>
            </div>
          </div>
        </section>

        {/* Material Specification Table */}
        <section className="py-16 border-b border-white/10">
          <div className="max-w-3xl">
            <p className="font-serif text-base italic text-[#E7C96D]">
              Practical specification guide
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-white">
              ACP thickness, LED &amp; fabrication materials compared
            </h2>
            <p className="mt-3 text-sm leading-[1.7] text-[#A2A7B2]">
              Choosing the right substrate prevents warping, water ingress and
              premature LED failure during humid Kolkata summers and monsoon
              seasons. Always confirm exact structural framing and fire-rating
              requirements on site.
            </p>
          </div>
          <div className="mt-8 overflow-x-auto rounded-xl border border-white/12">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-white/[0.04] text-xs text-[#E7C96D]">
                <tr>
                  <th scope="col" className="px-5 py-3.5 font-medium">Material / System</th>
                  <th scope="col" className="px-5 py-3.5 font-medium">Typical Commercial Use</th>
                  <th scope="col" className="px-5 py-3.5 font-medium">Engineering Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-[#C8CCD4]">
                {SPEC_ROWS.map((row) => (
                  <tr key={row.material}>
                    <th scope="row" className="px-5 py-4 font-medium text-white">
                      {row.material}
                    </th>
                    <td className="px-5 py-4">{row.typicalUse}</td>
                    <td className="px-5 py-4 text-[#9A9FA8]">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Pre-Fabrication Checklist */}
        <section className="grid gap-10 border-b border-white/10 py-16 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="font-serif text-base italic text-[#E7C96D]">
              Before cutting a single sheet
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-white">
              Site-survey &amp; compliance checklist for Kolkata facades
            </h2>
            <p className="mt-4 text-sm leading-[1.72] text-[#A2A7B2]">
              Most signage delays happen because drawings ignore real building
              walls, power access or landlord guidelines. Every ADX Nexus scope
              clears these 6 checkpoints prior to workshop production.
            </p>
            <Link
              href="/businesses/adx-nexus"
              className="link-sweep mt-6 text-sm text-[#E7C96D]"
            >
              <span>Explore full ADX Nexus division</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
          <ul className="space-y-4 lg:col-span-7">
            {CHECKLIST.map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 rounded-lg border border-white/10 bg-white/[0.025] p-4 text-sm leading-[1.65] text-[#D4D8E0]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Localities & FAQs */}
        <section className="grid gap-12 py-16 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-2xl font-semibold text-white">
              Kolkata commercial corridors served
            </h2>
            <p className="mt-3 text-sm leading-[1.7] text-[#A2A7B2]">
              Surveys and installations are coordinated from Entally across key
              retail, corporate, healthcare and industrial zones:
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {[
                "AJC Bose Road",
                "Entally",
                "Park Street",
                "Camac Street",
                "Salt Lake Sector V",
                "New Town",
                "Ballygunge",
                "Alipore",
                "Howrah",
              ].map((area) => (
                <span
                  key={area}
                  className="rounded-full border border-white/15 bg-white/[0.03] px-3.5 py-1.5 text-xs text-[#D4D8E0]"
                >
                  {area}
                </span>
              ))}
            </div>
            <p className="mt-6 text-xs text-[#9A9FA8]">
              Also pairing interior architecture? See{" "}
              <Link href="/businesses/adx-studios" className="text-[#E7C96D] underline underline-offset-2">
                ADX Studios
              </Link>{" "}
              or call{" "}
              <a href={ADXVERSE.contact.phoneHref} className="text-white tabular-nums">
                {ADXVERSE.contact.phoneDisplay}
              </a>
              .
            </p>
          </div>

          <div className="lg:col-span-7">
            <h2 className="font-display text-2xl font-semibold text-white">
              Frequently asked questions
            </h2>
            <div className="mt-5 border-t border-white/15">
              {FAQS.map((faq) => (
                <details key={faq.question} className="group border-b border-white/15 py-5">
                  <summary className="flex cursor-pointer items-center justify-between gap-4 font-display text-base text-white">
                    <span>{faq.question}</span>
                    <Plus className="faq-plus h-4 w-4 shrink-0 text-[#D4AF37] transition-transform" aria-hidden />
                  </summary>
                  <p className="mt-3 text-sm leading-[1.7] text-[#A2A7B2]">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
