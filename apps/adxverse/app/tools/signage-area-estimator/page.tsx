import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { SignageAreaEstimator } from "@/components/tools/SignageAreaEstimator";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Free ACP & Signage Area Estimator (sq ft) | ADXverse",
  description:
    "Calculate net signage area in sq ft and sq m, standard 8x4 ft ACP sheet counts with wastage allowance, and edge perimeter linear feet for commercial facades.",
  path: "/tools/signage-area-estimator",
});

export default function SignageAreaEstimatorPage() {
  return (
    <div className="bg-[#0B0B0D] pt-24 pb-24 text-[#F2EFE9] sm:pt-28">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Commercial Signage Kolkata", path: "/commercial-signage-kolkata" },
            { name: "Area Estimator", path: "/tools/signage-area-estimator" },
          ]}
        />

        <div className="mt-10 max-w-3xl border-b border-white/10 pb-10">
          <p className="font-serif text-lg italic text-[#E7C96D]">
            Free planning utility · ADX Nexus
          </p>
          <h1 className="text-hero-gradient mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.025em] sm:text-5xl">
            ACP Cladding &amp; Signage Area Estimator
          </h1>
          <p className="mt-4 text-base leading-[1.72] text-[#C8CCD4]">
            Quickly plan facade measurements in feet or meters. Estimate total
            surface area (sq ft / sq m), standard 8×4 ft (32 sq ft) ACP sheet
            counts including cutting wastage, and perimeter linear feet for trim
            or LED edge profiles.
          </p>
        </div>

        <div className="py-12">
          <SignageAreaEstimator />
        </div>

        <div className="border-t border-white/10 pt-8 text-sm text-[#A2A7B2]">
          Planning a facade or illuminated signboard in Kolkata? Read our{" "}
          <Link
            href="/commercial-signage-kolkata"
            className="inline-flex items-center gap-1 text-[#E7C96D] underline underline-offset-2"
          >
            <span>Commercial Signage &amp; ACP Cladding Guide</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
          .
        </div>
      </div>
    </div>
  );
}
