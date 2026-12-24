import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, Manrope, Space_Mono, Syne } from "next/font/google";
import "./globals.css";
import { ADXVERSE, SITE_URL } from "@/lib/site";
import { Header } from "@/components/navigation/Header";
import { Footer } from "@/components/navigation/Footer";
import { AdxBotWidget } from "@/components/chatbot/AdxBotWidget";
import { AnalyticsScripts } from "@/components/analytics/AnalyticsScripts";
import { SmoothScrollProvider } from "@/components/motion/SmoothScrollProvider";
import { CinemaPreloader } from "@/components/motion/CinemaPreloader";
import { CustomCursor } from "@/components/motion/CustomCursor";
import { ScrollTelemetry } from "@/components/motion/ScrollTelemetry";
import { JsonLd } from "@/components/seo/JsonLd";
import { organizationSchema, websiteSchema } from "@/lib/schema/jsonld";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-manrope",
  display: "swap",
});

const syne = Syne({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-syne",
  display: "swap",
});

const bodoniModa = Bodoni_Moda({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-bodoni-moda",
  display: "swap",
});

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#070708",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "ADXverse | Technology, Branding, AI & Engineering in India",
    template: "%s",
  },
  description:
    "ADXverse is a five-division group delivering AI automation, growth, software, signage and interiors from Kolkata for Indian MSMEs and global clients.",
  applicationName: ADXVERSE.name,
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en-IN"
      className={`${manrope.variable} ${syne.variable} ${bodoniModa.variable} ${spaceMono.variable}`}
    >
      <body className="min-h-screen bg-[#070708] font-sans text-[#F2EFE9] antialiased selection:bg-[#D4AF37]/30 selection:text-white">
        <JsonLd data={[organizationSchema(), websiteSchema()]} />
        <div className="film-grain pointer-events-none fixed inset-0 z-[60]" aria-hidden="true" />
        <CinemaPreloader />
        <SmoothScrollProvider>
          <Header />
          <ScrollTelemetry />
          <CustomCursor />
          <main id="main-content" className="min-h-screen">
            {children}
          </main>
          <Footer />
        </SmoothScrollProvider>
        <AdxBotWidget />
        <AnalyticsScripts />
      </body>
    </html>
  );
}
