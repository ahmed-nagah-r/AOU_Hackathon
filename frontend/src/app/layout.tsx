import type { Metadata } from "next";
import { Noto_Sans_Arabic, Plus_Jakarta_Sans } from "next/font/google";

import { I18nProvider } from "@/lib/i18n";

import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const notoArabic = Noto_Sans_Arabic({
  subsets: ["arabic"],
  variable: "--font-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Masaar Assessment",
  description: "Adaptive AI assessment for sustainable skills",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0"
          rel="stylesheet"
        />
      </head>
      <body
        className={`${jakarta.variable} ${notoArabic.variable} min-h-screen bg-background font-jakarta text-on-surface antialiased [font-family:var(--font-jakarta),var(--font-arabic),sans-serif]`}
      >
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}
