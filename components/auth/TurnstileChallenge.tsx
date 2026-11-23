"use client";

import Script from "next/script";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

type TurnstileRenderOptions = {
  sitekey: string;
  theme?: "light" | "dark" | "auto";
  size?: "flexible" | "compact";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: () => void;
};

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export type TurnstileChallengeHandle = {
  reset: () => void;
};

type TurnstileChallengeProps = {
  onTokenChange: (token: string | null) => void;
  className?: string;
};

const TURNSTILE_SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/*
 * Cloudflare'in resmi "her zaman geçer" test site anahtarı.
 * Yalnızca geliştirme/önizleme derlemelerinde, gerçek anahtar
 * tanımlı değilse yedek olarak kullanılır. Üretim derlemesinde
 * (NODE_ENV=production) gerçek anahtar zorunludur; yoksa widget
 * fail-closed olarak "kullanılamıyor" gösterir.
 */
const CLOUDFLARE_DEV_TEST_SITE_KEY = "1x00000000000000000000AA";

const SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
  (process.env.NODE_ENV === "production"
    ? ""
    : CLOUDFLARE_DEV_TEST_SITE_KEY);

const TurnstileChallenge = forwardRef<
  TurnstileChallengeHandle,
  TurnstileChallengeProps
>(function TurnstileChallenge({ onTokenChange, className }, ref) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const tokenHandlerRef = useRef(onTokenChange);
  const [scriptReady, setScriptReady] = useState(false);
  const [widgetError, setWidgetError] = useState(false);
  const [compact, setCompact] = useState<boolean | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      setCompact(entry.contentRect.width < 300);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    tokenHandlerRef.current = onTokenChange;
  }, [onTokenChange]);

  useImperativeHandle(ref, () => ({
    reset() {
      tokenHandlerRef.current(null);
      if (window.turnstile && widgetIdRef.current) {
        window.turnstile.reset(widgetIdRef.current);
      }
    },
  }));

  useEffect(() => {
    if (!SITE_KEY || !scriptReady || compact === null || !containerRef.current || !window.turnstile) {
      return;
    }

    if (widgetIdRef.current) {
      return;
    }

    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: SITE_KEY,
      theme: "auto",
      size: compact ? "compact" : "flexible",
      callback: (token) => {
        setWidgetError(false);
        tokenHandlerRef.current(token);
      },
      "expired-callback": () => tokenHandlerRef.current(null),
      "error-callback": () => {
        setWidgetError(true);
        tokenHandlerRef.current(null);
      },
    });

    return () => {
      if (window.turnstile && widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
      }
      widgetIdRef.current = null;
    };
  }, [scriptReady, compact]);

  if (!SITE_KEY) {
    return (
      <div
        className={
          className ||
          "rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-700 dark:text-amber-300"
        }
        role="alert"
      >
        Güvenlik doğrulaması şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.
      </div>
    );
  }

  return (
    <>
      <Script
        src={TURNSTILE_SCRIPT}
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
        onReady={() => setScriptReady(true)}
      />
      <div className={className}>
        <div className="w-full min-w-0">
          <div ref={containerRef} className="w-full min-h-[65px]" aria-label="Bot doğrulaması" />
          {widgetError && (
            <p className="mt-2 text-center text-[11px] font-bold text-rose-600 dark:text-rose-400">
              Güvenlik doğrulaması yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.
            </p>
          )}
        </div>
      </div>
    </>
  );
});

export default TurnstileChallenge;
