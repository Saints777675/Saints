import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { ScrollReveal } from "@/components/marketing/ScrollReveal";
import localFont from "next/font/local";
import { brand } from "@/config/brand";
import "@/styles/foundation.css";
import palette from "@/styles/palette.json";
import type { CSSProperties } from "react";
const colors = Object.fromEntries(Object.entries(palette).map(([key, value]) => ["--" + key, value])) as CSSProperties;
const geistSans = localFont({
  src: "../../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
});
const geistMono = localFont({
  src: "../../node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
  preload: false,
});
export const metadata: Metadata = {
  title: `${brand.name} · ${brand.promise}`,
  description: "Orçamentos, agenda por box e retornos para estúdios de estética automotiva.",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: brand.name,
  },
};
export const viewport: Viewport = { themeColor: palette.bg, colorScheme: "dark" };
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  return <html lang="pt-BR" style={colors} className={`${geistSans.variable} ${geistMono.variable}`}><body><ScrollReveal/>{children}</body></html>;
}
