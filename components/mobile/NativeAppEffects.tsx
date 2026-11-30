"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app"; // Geri tuşu için eklendi
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";

export default function NativeAppEffects() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    // 1. Durum Çubuğu (Status Bar) Ayarları
    const configureStatusBar = async () => {
      if (Capacitor.getPlatform() === "android") {
        await StatusBar.setOverlaysWebView({ overlay: false }).catch(
          (error: unknown) => {
            console.error("Native status bar overlay setup failed:", error);
          }
        );
        await StatusBar.setBackgroundColor({ color: "#FFFFFF" }).catch(
          (error: unknown) => {
            console.error("Native status bar background setup failed:", error);
          }
        );
      }

      // Açık tema kullandığımız için Style.Dark (koyu metin) kullanıyoruz
      await StatusBar.setStyle({ style: Style.Dark }).catch(
        (error: unknown) => {
          console.error("Native status bar text setup failed:", error);
        }
      );
    };

    void configureStatusBar();

    // 2. Splash Screen (Açılış Ekranı) Gizleme
    const splashTimer = window.setTimeout(() => {
      void SplashScreen.hide().catch((error: unknown) => {
        console.error("Native splash screen could not be hidden:", error);
      });
    }, 1_000);

    // 3. Android Donanım Geri Tuşu Dinleyicisi
    const backButtonListener = CapacitorApp.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back(); // Sayfa geçmişi varsa geri git
      } else {
        CapacitorApp.exitApp(); // Ana sayfadaysa uygulamadan çık
      }
    });

    // Temizlik (Cleanup)
    return () => {
      window.clearTimeout(splashTimer);
      backButtonListener.then((listener) => listener.remove());
    };
  }, []);

  return null;
}