"use client";

import type { ReactNode } from "react";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { Capacitor } from "@capacitor/core";
import { ArrowLeft } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

const subscribe = () => () => {};
const getNativeSnapshot = () => Capacitor.isNativePlatform();
const getServerSnapshot = () => false;

export default function MarketingLayout({ children }: { children: ReactNode }) {
  const nativeApp = useSyncExternalStore(
    subscribe,
    getNativeSnapshot,
    getServerSnapshot,
  );

  if (nativeApp) {
    return (
      <div className="flex min-h-screen flex-col bg-[var(--ts-bg)] text-[var(--ts-text)]">
        <header className="sticky top-0 z-40 border-b border-[var(--ts-border)] bg-[var(--ts-surface)] pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
            <Link
              href="/panel/ayarlar"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-[var(--ts-surface-soft)]"
              aria-label="Uygulama ayarlarına dön"
            >
              <ArrowLeft size={20} aria-hidden="true" />
              Geri
            </Link>
            <div className="flex items-center gap-2.5">
              <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-white" aria-hidden="true">
                <Image
                  src="/teosfer-legal-logo.png"
                  alt=""
                  width={80}
                  height={80}
                  unoptimized
                  className="absolute -left-4 -top-3.5 h-20 w-20 max-w-none"
                />
              </span>
              <span className="text-sm font-bold tracking-wide">TEOSFER</span>
            </div>
          </div>
        </header>
        <div className="min-w-0 flex-1 overflow-x-hidden pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col md:min-h-screen">
      <div className="hidden md:block">
        <SiteHeader />
      </div>
      <div className="flex-1">{children}</div>
      <div className="hidden md:block">
        <SiteFooter />
      </div>
    </div>
  );
}
