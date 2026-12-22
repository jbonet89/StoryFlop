import type { Metadata, Viewport } from "next";
import { Instrument_Serif } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { AdvertisingConsent } from "@/components/AdvertisingConsent";
import { PrivacyAnalytics } from "@/components/PrivacyAnalytics";
import { APP_NAME } from "@/lib/brand";
import "./globals.css";
import { Providers } from "./providers";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#FF645A",
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  const googleSiteVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
  return {
    applicationName: APP_NAME,
    referrer: "origin",
    title: { default: t("title"), template: `%s · ${APP_NAME}` },
    description: t("description"),
    other: { "google-adsense-account": "ca-pub-2657741160026304" },
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://storyflop.com"),
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    keywords: ["Agile", "Scrum", "Scrum Poker", "story points", "team estimation", "sprint planning", "user stories"],
    openGraph: { title: t("title"), description: t("socialDescription"), siteName: APP_NAME, images: [{ url: "/og.png", width: 1200, height: 630, alt: APP_NAME }] },
    twitter: { card: "summary_large_image", title: t("title"), description: t("socialDescription"), images: ["/og.png"] },
    verification: googleSiteVerification ? { google: googleSiteVerification } : undefined,
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  return <html lang={locale} dir="ltr" className={instrumentSerif.variable}><body><NextIntlClientProvider locale={locale} messages={messages}><Providers><AdvertisingConsent />{children}</Providers></NextIntlClientProvider><PrivacyAnalytics /></body></html>;
}
