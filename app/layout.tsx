import type { Metadata, Viewport } from "next";
import { Hind, Hind_Vadodara } from "next/font/google";
import { LanguageProvider } from "@/lib/i18n";
import "./globals.css";

// One family for Hindi and English, drawn for interfaces. Self-hosted at build
// time by next/font, so the page fetches nothing from outside.
const hind = Hind({
  subsets: ["latin", "devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-app",
});
// Hind's Gujarati sister, for the Gujarati screens (Plan 03, decision 3).
const hindGujarati = Hind_Vadodara({
  subsets: ["gujarati"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-gujarati",
});

export const metadata: Metadata = {
  title: { default: "Bol ke Order", template: "%s · Bol ke Order" },
  description: "Kirana reordering by voice, for the shop and its distributors.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // The page colours from app/globals.css, so the browser's bar matches the page.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f0ea" },
    { media: "(prefers-color-scheme: dark)", color: "#11151e" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The page starts in Hinglish, written in Latin letters; LanguageProvider sets lang when another is chosen.
    // translate="no": browsers otherwise offer to translate the page, which
    // rewrites transcripts on screen and hides what was really heard.
    <html lang="hi-Latn" translate="no" className={`notranslate ${hind.variable} ${hindGujarati.variable}`}>
      <body>
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
