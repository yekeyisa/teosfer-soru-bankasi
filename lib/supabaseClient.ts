import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Hem klasik JWT tabanlı anon key hem de yeni sb_publishable_ anahtar formatı
 * desteklenir: createBrowserClient her iki biçimi de kabul eder.
 *
 * İstemci, ilk kullanım anında tembel olarak oluşturulur. Böylece ortam
 * değişkenleri eksikken sayfa derlemesi/modül yüklemesi çökmez; eksik
 * yapılandırma, Supabase çağrısı yapıldığı anda net bir hata mesajıyla
 * bildirilir.
 */
let cachedClient: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (cachedClient) {
    return cachedClient;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Supabase yapılandırması eksik: NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY tanımlı olmalıdır (Vercel proje ayarları veya yerel .env.local)."
    );
  }

  cachedClient = createBrowserClient(supabaseUrl, supabaseAnonKey);
  return cachedClient;
}

// createBrowserClient, oturumu doğrudan tarayıcı çerezlerine (cookies) yazar
// Böylece proxy.ts (middleware) ve Server Component'ler anında oturumu tanır.
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, property) {
    const client = getClient();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export default supabase;
