import type {
  Metadata,
  Viewport,
} from "next";

import { Geist, Geist_Mono } from "next/font/google";

import "./globals.css";

import AndroidDeepLinkController from "@/components/mobile/AndroidDeepLinkController";
import NativeAppEffects from "@/components/mobile/NativeAppEffects";
import ProtectedAppProviders from "./ProtectedAppProviders";
import QueryProvider from "./QueryProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "TEOSFER | Sınava Hazırlık Platformu",
  description:
    "DKAB, DHBT ve MBSTS adayları için konu testleri, denemeler ve gelişim takibi.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  userScalable: true,
  viewportFit: "cover",
};

const themeScript = `
  (function () {
    try {
      var stored = window.localStorage.getItem("theme");
      var dark = stored === "dark" || (!stored && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      document.documentElement.style.colorScheme = dark ? "dark" : "light";
    } catch (_) {}
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="tr"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${geistSans.className} ${geistSans.variable} ${geistMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        className={`
          ${geistSans.className}
          min-h-screen
          flex flex-col
          bg-[var(--ts-bg)]
          text-[var(--ts-text)]
          antialiased
          tracking-[-0.01em]
          selection:bg-[#1657C8]/20
          transition-colors
          duration-300
          dark:bg-[var(--ts-bg)]
          dark:text-slate-100
        `}
      >
        <NativeAppEffects />
        <QueryProvider>
          <ProtectedAppProviders>
            <AndroidDeepLinkController />
            {children}
          </ProtectedAppProviders>
        </QueryProvider>
      </body>
    </html>
  );
}
