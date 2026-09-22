"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

// Cihazın tarihi veya saat dilimi erişim hakkını belirlemez.
// Aktif sekmede en geç 60 saniyede, sekmeye dönüldüğünde hemen kontrol edilir.
export function useCatalogAccessRefresh(userId: string | undefined) {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let disposed = false;
    let pending = false;
    let cycle: number | null = null;

    const check = async (force = false) => {
      if (disposed || pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        const { data, error } = await supabase.rpc("current_catalog_access_cycle");
        if (disposed) return;
        if (error || typeof data !== "number" || !Number.isInteger(data)) {
          console.warn("Erişim dönemi kontrol edilemedi.");
          return;
        }
        if (force || (cycle !== null && cycle !== data)) {
          setRevision((value) => value + 1);
        }
        cycle = data;
      } catch {
        if (!disposed) console.warn("Erişim dönemi bağlantısı kurulamadı.");
      } finally {
        pending = false;
      }
    };

    const refresh = () => { void check(true); };
    void check();
    const timer = window.setInterval(() => { void check(); }, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId]);

  return revision;
}
