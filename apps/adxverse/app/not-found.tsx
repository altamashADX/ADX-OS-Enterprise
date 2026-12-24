import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function NotFound() {
  return (
    <section className="mx-auto flex min-h-[75vh] max-w-3xl flex-col items-start justify-center px-5 pt-28 pb-20 sm:px-8">
      <p className="font-display text-xs uppercase tracking-[0.24em] text-[#E7C96D]">
        404 — Page Not Found
      </p>
      <h1 className="text-hero-gradient mt-4 text-4xl font-light tracking-[-0.02em] sm:text-5xl">
        This page could not be found.
      </h1>
      <p className="mt-4 text-base text-[#939AA6]">
        The requested URL does not match a published page on ADXverse. Explore
        our five business divisions or return to the homepage.
      </p>
      <div className="mt-8 flex flex-wrap gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-[4px] bg-[#F5F6F8] px-5 py-3 text-sm font-semibold text-[#08090B] hover:bg-white"
        >
          <span>Back to Homepage</span>
          <ArrowUpRight className="h-4 w-4" aria-hidden />
        </Link>
        <Link
          href="/businesses"
          className="inline-flex items-center gap-2 rounded-[4px] border border-white/25 px-5 py-3 text-sm font-medium text-white hover:border-[#D4AF37]/70"
        >
          <span>Explore Our Businesses</span>
        </Link>
      </div>
    </section>
  );
}
