import type { Metadata } from "next";
import {
  DM_Mono,
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  Inter,
  Manrope,
  Sora,
  Space_Grotesk,
} from "next/font/google";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
} from "@/lib/theme";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-adx-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-pub-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const dmMono = DM_Mono({
  variable: "--font-pub-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

const ibmPlexSans = IBM_Plex_Sans({
  variable: "--font-adx-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-adx-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const sora = Sora({
  variable: "--font-os-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-os-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://www.adgraphicscompany.com",
  ),
  title: {
    default: "AD Graphics & Company | Signage & Interiors Kolkata",
    template: "%s | ADG Kolkata",
  },
  description:
    "AD Graphics & Company (ADG) is a Kolkata studio for LED & 3D signage, CNC jali fabrication, and commercial interior execution.",
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "AD Graphics & Company",
    title:
      "AD Graphics & Company (ADG) | Signage, Fabrication & Interiors Kolkata",
    description:
      "Design, LED & 3D signage, CNC jali & metal fabrication, and commercial interior execution in Kolkata.",
    images: [
      {
        url: "/images/work/manyavar-heritage-led-fascia-kolkata.webp",
        width: 1400,
        height: 788,
        alt: "AD Graphics & Company — Architectural LED Signage Execution in Kolkata",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title:
      "AD Graphics & Company (ADG) | Signage, Fabrication & Interiors Kolkata",
    description:
      "Design, architectural signage, precision workshop fabrication, and commercial interior execution in Kolkata.",
    images: ["/images/work/manyavar-heritage-led-fascia-kolkata.webp"],
  },
  verification: {
    other: {
      "msvalidate.01": "F53F2DBE3E5DB49086E0641DDC82EFDE",
    },
  },
};

const themeInitScript = `
(function() {
  try {
    var key = ${JSON.stringify(THEME_STORAGE_KEY)};
    var fallback = ${JSON.stringify(DEFAULT_THEME)};
    var saved = window.localStorage.getItem(key);
    var theme = (saved === "light" || saved === "dark") ? saved : fallback;
    var root = document.documentElement;
    root.setAttribute("data-theme", theme);
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  } catch (e) {
    document.documentElement.setAttribute("data-theme", ${JSON.stringify(DEFAULT_THEME)});
    document.documentElement.classList.add("dark");
  }
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${manrope.variable} ${dmMono.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable} ${sora.variable} ${inter.variable} dark h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full bg-pub-charcoal text-pub-paper antialiased selection:bg-[#D4AF37] selection:text-[#090909]">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
