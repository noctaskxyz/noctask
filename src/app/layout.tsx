import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ASSETS } from "@/config/assets";
import { BRAND, DOMAIN_LIVE } from "@/config/brand";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { Motion } from "@/components/site/Motion";
import { WalletModalProvider } from "@/components/wallet/WalletButton";
import { WalletProvider } from "@/components/wallet/WalletProvider";
import "./globals.css";

const sans = localFont({ src: "../fonts/geist.woff2", weight: "100 900", variable: "--sans", display: "swap" });
const mono = localFont({ src: "../fonts/geist-mono.woff2", weight: "100 900", variable: "--mono", display: "swap" });

const title = `${BRAND.name}: ${BRAND.tagline}`;
export const metadata: Metadata = {
  metadataBase: new URL(BRAND.url),
  title: { default: title, template: `%s · ${BRAND.name}` },
  description: BRAND.description,
  applicationName: BRAND.name,
  robots: DOMAIN_LIVE ? undefined : { index: false, follow: false },
  openGraph: { type: "website", siteName: BRAND.name, title, description: BRAND.description, images: [{ url: ASSETS.share, width: 1200, height: 630, alt: title }] },
  twitter: { card: "summary_large_image", title, description: BRAND.description, images: [ASSETS.share], ...(BRAND.hasX ? { site: BRAND.xHandle } : {}) },
  icons: { icon: [{ url: ASSETS.favicon, sizes: "48x48" }, { url: ASSETS.icon, type: "image/png", sizes: "192x192" }], apple: ASSETS.apple },
};
export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body id="top">
        <a className="skip" href="#main">Skip to the page</a>
        <WalletProvider>
          <WalletModalProvider>
            <Header />
            <main id="main" tabIndex={-1}>{children}</main>
            <Footer />
          </WalletModalProvider>
        </WalletProvider>
        <Motion />
      </body>
    </html>
  );
}
