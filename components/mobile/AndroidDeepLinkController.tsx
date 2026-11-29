"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { App as CapacitorApp, type URLOpenListenerEvent } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabaseClient";

const VALID_EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function normalizeEmailOtpType(
  raw: string | null,
  fallback: EmailOtpType
): EmailOtpType {
  const normalized = String(raw ?? "").trim().toLowerCase() as EmailOtpType;
  return VALID_EMAIL_OTP_TYPES.has(normalized) ? normalized : fallback;
}

export default function AndroidDeepLinkController() {
  const router = useRouter();
  const lastHandledUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let isMounted = true;

    const handleDeepLinkUrl = async (rawUrl: string) => {
      if (!isMounted || !rawUrl || lastHandledUrlRef.current === rawUrl) {
        return;
      }

      try {
        const url = new URL(rawUrl);
        if (url.protocol.toLowerCase() !== "com.teosfer.app:") {
          return;
        }

        const routeTarget = `${url.host}${url.pathname}`
          .replace(/^\/+|\/+$/g, "")
          .toLowerCase();
        const isRecovery =
          routeTarget === "auth/recovery" ||
          routeTarget.startsWith("auth/recovery/");
        const isConfirmed =
          routeTarget === "auth/confirmed" ||
          routeTarget.startsWith("auth/confirmed/");

        if (!isRecovery && !isConfirmed) {
          return;
        }

        lastHandledUrlRef.current = rawUrl;

        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
        const tokenHash =
          url.searchParams.get("token_hash") ?? hashParams.get("token_hash");
        const code = url.searchParams.get("code") ?? hashParams.get("code");
        const typeParam =
          url.searchParams.get("type") ?? hashParams.get("type");
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");

        if (isRecovery) {
          let verified = false;

          if (tokenHash && (typeParam ?? "recovery") === "recovery") {
            const { error } = await supabase.auth.verifyOtp({
              token_hash: tokenHash,
              type: "recovery",
            });

            if (error) {
              console.error(
                "Şifre sıfırlama token doğrulama hatası:",
                error.message
              );
            } else {
              verified = true;
            }
          } else if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) {
              console.error(
                "Şifre sıfırlama code doğrulama hatası:",
                error.message
              );
            } else {
              verified = true;
            }
          } else if (accessToken && refreshToken) {
            const { error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (!error) {
              verified = true;
            }
          }

          if (!isMounted) return;

          if (verified) {
            router.replace("/update-password");
            router.refresh();
          } else {
            router.replace("/reset-password?error=recovery_invalid");
          }
          return;
        }

        if (isConfirmed) {
          if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) {
              console.error(
                "E-posta onayı code doğrulama hatası:",
                error.message
              );
            }
          } else if (tokenHash) {
            const otpType = normalizeEmailOtpType(typeParam, "signup");
            const { error } = await supabase.auth.verifyOtp({
              token_hash: tokenHash,
              type: otpType,
            });
            if (error) {
              console.error(
                "E-posta onayı token doğrulama hatası:",
                error.message
              );
            }
          } else if (accessToken && refreshToken) {
            const { error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (error) {
              console.error(
                "E-posta onayı oturum kurma hatası:",
                error.message
              );
            }
          }

          if (!isMounted) return;

          const { data: sessionData } = await supabase.auth.getSession();
          if (!isMounted) return;

          router.replace(sessionData?.session ? "/panel" : "/sign-in");
          router.refresh();
        }
      } catch (err) {
        console.error("Deep link işleme hatası:", err);
      }
    };

    const setupListener = async () => {
      const handle = await CapacitorApp.addListener(
        "appUrlOpen",
        (event: URLOpenListenerEvent) => {
          void handleDeepLinkUrl(event.url);
        }
      );

      try {
        const launch = await CapacitorApp.getLaunchUrl();
        if (launch?.url) {
          await handleDeepLinkUrl(launch.url);
        }
      } catch {
        // Başlangıç URL'si alınamazsa normal akış korunur.
      }

      return handle;
    };

    const listenerPromise = setupListener();

    return () => {
      isMounted = false;
      void listenerPromise.then((handle) => handle?.remove());
    };
  }, [router]);

  return null;
}
