"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { App as CapacitorApp, type URLOpenListenerEvent } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/lib/supabaseClient";

export default function AndroidDeepLinkController() {
  const router = useRouter();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let isMounted = true;

    const setupListener = async () => {
      const handle = await CapacitorApp.addListener(
        "appUrlOpen",
        async (event: URLOpenListenerEvent) => {
          if (!isMounted) return;

          try {
            const url = new URL(event.url);

            if (url.pathname.includes("recovery") || url.host.includes("recovery")) {
              const tokenHash = url.searchParams.get("token_hash");
              const code = url.searchParams.get("code");
              const type = url.searchParams.get("type");

              if (tokenHash && type === "recovery") {
                const { error } = await supabase.auth.verifyOtp({
                  token_hash: tokenHash,
                  type: "recovery",
                });

                if (error) {
                  console.error("Şifre sıfırlama token doğrulama hatası:", error.message);
                }
              } else if (code) {
                const { error } = await supabase.auth.exchangeCodeForSession(code);
                if (error) {
                  console.error("Şifre sıfırlama code doğrulama hatası:", error.message);
                }
              }

              router.replace("/update-password");
            }
          } catch (err) {
            console.error("Deep link işleme hatası:", err);
          }
        }
      );

      return handle;
    };

    const listenerPromise = setupListener();

    return () => {
      isMounted = false;
      listenerPromise.then((handle) => handle?.remove());
    };
  }, [router]);

  return null;
}
