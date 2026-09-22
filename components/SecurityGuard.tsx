"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { ShieldAlert, AlertTriangle } from "lucide-react";

export default function SecurityGuard() {
  const [securityBreach, setSecurityBreach] = useState<string | null>(null);

  useEffect(() => {
    // ==========================================================
    // 1. DOM VE GİRİŞ KORUMALARI (Kopyalama, Sağ Tık, Tuş Kısayolları)
    // ==========================================================
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      return false;
    };

    const handleSelectStart = (e: Event) => {
      const target = e.target as HTMLElement;
      if (target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") {
        e.preventDefault();
        return false;
      }
    };

    const handleCopyCut = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") {
        e.preventDefault();
        return false;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "F12" ||
        e.key === "PrintScreen" ||
        (e.ctrlKey && (e.key === "u" || e.key === "s" || e.key === "p" || e.key === "c" || e.key === "a")) ||
        (e.metaKey && (e.key === "u" || e.key === "s" || e.key === "p" || e.key === "c" || e.key === "a")) ||
        (e.ctrlKey && e.shiftKey && (e.key === "I" || e.key === "i" || e.key === "J" || e.key === "j" || e.key === "C" || e.key === "c"))
      ) {
        e.preventDefault();
        return false;
      }
    };

    // ==========================================================
    // 2. EMÜLATÖR VE SANAL MAKİNE TESPİTİ (PC / Bot Koruması)
    // ==========================================================
    const detectEmulatorAndEnvironment = () => {
      const ua = navigator.userAgent.toLowerCase();
      const isEmulatorUA = 
        ua.includes("bluestacks") || 
        ua.includes("nox") || 
        ua.includes("memu") || 
        ua.includes("genymotion") || 
        ua.includes("vbox") || 
        ua.includes("qemu");

      // Donanım özellikleri kontrolü (Tipik sanal ortam anomalileri)
      const isTouchAnomaly = 'ontouchstart' in window && navigator.maxTouchPoints === 0;
      const isWebdriver = navigator.webdriver === true;

      if (isEmulatorUA || isWebdriver || isTouchAnomaly) {
        setSecurityBreach("Sanal makine veya emülatör ortamı tespit edildi. Uygulama yalnızca gerçek mobil cihazlarda çalışır.");
      }
    };

    // ==========================================================
    // 3. SAAT MANİPÜLASYONU VE GEÇMİŞ TARİH HİLESİ TESPİTİ
    // ==========================================================
    const verifySystemTime = () => {
      const lastRecordedTime = Number(localStorage.getItem("sec_last_known_timestamp") || 0);
      const currentTime = Date.now();

      // Cihaz saati daha önce kaydedilen zamandan geriye alınmışsa hile say
      if (lastRecordedTime > 0 && currentTime < lastRecordedTime - 180000) {
        setSecurityBreach("Cihaz saatinin geriye alındığı tespit edildi. Lütfen cihazınızın tarih/saat ayarlarını otomatik yapın.");
        return;
      }

      // Son görülen geçerli zamanı güncelle
      localStorage.setItem("sec_last_known_timestamp", String(currentTime));
    };

    // ==========================================================
    // 4. DONANIM KİMLİĞİ VE TEK CİHAZ KİLİDİ (Hardware Fingerprint)
    // ==========================================================
    const getHardwareFingerprint = () => {
      let hwId = localStorage.getItem("teosfer_hw_fingerprint");
      if (!hwId) {
        const screenSignature = `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}`;
        const randomEntropy = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2);
        hwId = `HW-${btoa(screenSignature)}-${randomEntropy.substring(0, 8)}`;
        localStorage.setItem("teosfer_hw_fingerprint", hwId);
      }
      return hwId;
    };

    const enforceSingleDevice = async () => {
      try {
        const deviceId = getHardwareFingerprint();

        if (navigator.onLine && supabase) {
          const { data } = await supabase.auth.getSession();
          const session = data?.session;

          if (session?.user) {
            const { data: profile } = await supabase
              .from("profiles")
              .select("current_device_id")
              .eq("id", session.user.id)
              .maybeSingle();

            if (profile) {
              if (!profile.current_device_id) {
                await supabase
                  .from("profiles")
                  .update({ current_device_id: deviceId })
                  .eq("id", session.user.id);
              } else if (profile.current_device_id !== deviceId) {
                setSecurityBreach("Hesabınıza başka bir cihazdan giriş yapıldı. Oturumunuz bu cihazda sonlandırıldı.");
                await supabase.auth.signOut();
                localStorage.removeItem("teosfer_hw_fingerprint");
              }
            }
          }
        }
      } catch (err) {
        // Offline modda sessizce devam et
      }
    };

    // ==========================================================
    // 5. GÖZLEMCİLER VE ZAMANLAYICILARIN BAŞLATILMASI
    // ==========================================================
    detectEmulatorAndEnvironment();
    verifySystemTime();
    enforceSingleDevice();

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("selectstart", handleSelectStart);
    document.addEventListener("copy", handleCopyCut);
    document.addEventListener("cut", handleCopyCut);
    document.addEventListener("keydown", handleKeyDown);

    const securityInterval = setInterval(() => {
      verifySystemTime();
      enforceSingleDevice();
    }, 15000);

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("selectstart", handleSelectStart);
      document.removeEventListener("copy", handleCopyCut);
      document.removeEventListener("cut", handleCopyCut);
      document.removeEventListener("keydown", handleKeyDown);
      clearInterval(securityInterval);
    };
  }, []);

  // Güvenlik İhlali Durumunda Ekranı Kitleyen Katman
  if (securityBreach) {
    return (
      <div className="fixed inset-0 z-[9999] bg-slate-950 flex items-center justify-center p-6 text-center select-none">
        <div className="max-w-md w-full bg-slate-900 border-2 border-rose-500/50 rounded-3xl p-8 space-y-5 shadow-2xl animate-in zoom-in-95">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
            <ShieldAlert size={36} />
          </div>
          <h2 className="text-xl font-black text-white">Güvenlik Kalkanı Devrede</h2>
          <p className="text-xs text-slate-300 leading-relaxed font-medium">
            {securityBreach}
          </p>
          <div className="pt-2">
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-black text-xs rounded-xl shadow-lg transition cursor-pointer"
            >
              Yeniden Kontrol Et
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}