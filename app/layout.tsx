import type {
  Metadata,
  Viewport,
} from "next";

import { Geist, Geist_Mono } from "next/font/google";

import "./globals.css";

import { AuthProvider } from "./context/AuthContext";
import { ExamProvider } from "./context/ExamContext";
import QueryProvider from "./QueryProvider";

import AndroidBackButtonController from "@/components/mobile/AndroidBackButtonController";
import AndroidPlayIntegrityController from "@/components/mobile/AndroidPlayIntegrityController";
import AndroidDeepLinkController from "@/components/mobile/AndroidDeepLinkController";
import { CreditProvider } from "@/components/credit-context";
import MobileBottomNav from "@/components/panel/MobileBottomNav";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Teosfer | Yeni Neslin Sınav Simülasyonu",
  description:
    "DKAB, DHBT ve MBSTS adayları için karma denemeler ve 15 branş soru havuzu.",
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
        <QueryProvider>
          <AuthProvider>
            <ExamProvider>
              <CreditProvider>
                <AndroidBackButtonController />
                <AndroidPlayIntegrityController />
                <AndroidDeepLinkController />
                {children}
                <MobileBottomNav />
              </CreditProvider>
            </ExamProvider>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
