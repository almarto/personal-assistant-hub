import "../globals.css";

import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

import { PrivateSpeedInsights } from "@/components/PrivateSpeedInsights";
import { Locale, routing } from "@/i18n/routing";
import { DangerConfirmProvider } from "@/systemUI/components/DangerConfirm/DangerConfirmProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  // The value of --color-background, so the status bar blends with the page.
  themeColor: "#f7f7f7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Personal Assistant Hub",
  description: "Your central hub to streamline daily routines and keep everything organized.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Assistant",
  },
  formatDetection: {
    telephone: false,
  },
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // Ensure that the incoming `locale` is valid
  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  const messages = await getMessages();

  return (
    // The app lock sets an attribute here before React runs.
    <html lang={locale} suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <NextIntlClientProvider messages={messages}>
          <DangerConfirmProvider>{children}</DangerConfirmProvider>
          <PrivateSpeedInsights />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
