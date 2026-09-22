import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// createBrowserClient, oturumu doğrudan tarayıcı çerezlerine (cookies) yazar
// Böylece proxy.ts (middleware) ve Server Component'ler anında oturumu tanır.
export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);

export default supabase;