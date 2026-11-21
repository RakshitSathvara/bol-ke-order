import type { Metadata, Viewport } from "next";
import { Hind } from "next/font/google";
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

export const metadata: Metadata = {
  title: { default: "Bol ke Order", template: "%s · Bol ke Order" },
  description: "Kirana reordering by voice, for the shop and its distributor.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f3ee" },
    { media: "(prefers-color-scheme: dark)", color: "#121110" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The page starts in English; LanguageProvider sets lang when Hindi is chosen.
    // translate="no": browsers otherwise offer to translate the page, which
    // rewrites transcripts on screen and hides what was really heard.
    <html lang="en" translate="no" className={`notranslate ${hind.variable}`}>
      <body>
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
