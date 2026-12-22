import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";

// Forzar todas las páginas a dynamic — reduce memoria en build (no SSG)
export const dynamic = 'force-dynamic'

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ImpulsePymes360 — El sistema que impulsa tu negocio",
  description:
    "ImpulsePymes360 es el ecosistema de marketing integral para PYMEs: Dimarclub (marketplace B2C con red de afiliados de 3 niveles), PubliBags, Fuerza Delta, Web Express, Directorio360 y más, en una sola plataforma.",
  keywords: [
    "ImpulsePymes360", "Dimarclub", "marketplace", "afiliados", "B2C", "comisiones",
    "red de afiliados", "PubliBags", "Fuerza Delta", "Web Express", "Directorio360",
    "logística", "CRM", "email marketing", "Ecuador",
  ],
  icons: { icon: "/icon.png", apple: "/icon.png", shortcut: "/icon.png" },
  openGraph: {
    title: "ImpulsePymes360",
    description:
      "El sistema que impulsa tu negocio. Compra, recomienda y gana con Dimarclub, un elemento del ecosistema ImpulsePymes360.",
    siteName: "ImpulsePymes360",
    images: [{ url: "/icon.png" }],
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={`${geistSans.variable} antialiased bg-background text-foreground`}>
        {children}
        <Toaster />
        <SonnerToaster richColors position="top-right" />
      </body>
    </html>
  );
}
