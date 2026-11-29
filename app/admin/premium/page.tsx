"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import { supabase } from "@/lib/supabaseClient";

type User = { id: string; email: string | null; full_name: string | null; is_premium: boolean };
type Grant = { success: boolean; plan_id: string; ends_at: string; credits_added: number };

export default function AdminPremiumPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuth();
  const { confirm } = useAppFeedback();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<User | null>(null);
  const [planId, setPlanId] = useState("premium_monthly");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/sign-in");
    else if (profile && profile.role !== "admin") router.replace("/panel");
  }, [authLoading, user, profile, router]);

  async function token() {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) throw new Error("Oturum doğrulanamadı.");
    return data.session.access_token;
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (query.trim().length < 3) { setErrorMessage("En az 3 karakter girin."); return; }
    setBusy(true); setErrorMessage(""); setMessage(""); setSelected(null); setUsers([]);
    try {
      const response = await fetch(`/api/admin/premium?q=${encodeURIComponent(query.trim())}`, {
        headers: { Authorization: `Bearer ${await token()}` }, cache: "no-store",
      });
      const result = await response.json() as { users?: User[]; error?: string };
      if (!response.ok) throw new Error(result.error || "Arama başarısız.");
      setUsers(result.users ?? []);
      if (!result.users?.length) setErrorMessage("Kullanıcı bulunamadı.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Arama başarısız.");
    } finally { setBusy(false); }
  }

  async function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || selected.is_premium) return;
    if (reason.trim().length < 3 || reason.trim().length > 300) {
      setErrorMessage("Gerekçe 3–300 karakter olmalı."); return;
    }
    const plan = planId === "premium_annual" ? "12 ay" : "1 ay";
    const confirmed = await confirm({
      title: "Premium Üyelik Tanımla",
      description: `${selected.email ?? selected.id} için ${plan} premium ve aylık bonus kredi tanımlansın mı?`,
      confirmLabel: "Tanımla",
      cancelLabel: "Vazgeç",
      tone: "primary",
    });
    if (!confirmed) return;
    setBusy(true); setErrorMessage(""); setMessage("");
    try {
      const response = await fetch("/api/admin/premium", {
        method: "POST",
        headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: selected.id, planId, reason: reason.trim() }),
      });
      const result = await response.json() as { grant?: Grant; error?: string };
      if (!response.ok || !result.grant?.success) throw new Error(result.error || "Premium tanımlanamadı.");
      setUsers((current) => current.map((item) => item.id === selected.id ? { ...item, is_premium: true } : item));
      setSelected({ ...selected, is_premium: true });
      setReason("");
      setMessage(`Premium tanımlandı. Bitiş: ${new Date(result.grant.ends_at).toLocaleString("tr-TR")}. İlk bonus: ${result.grant.credits_added} kredi.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Premium tanımlanamadı.");
    } finally { setBusy(false); }
  }

  if (authLoading || !user || profile?.role !== "admin") return null;
  return (
    <main className="min-h-screen bg-[#070a0f] px-4 py-5 text-white sm:px-8 sm:py-6">
      <div className="mx-auto max-w-4xl space-y-4">
        <header>
          <h1 className="text-xl font-bold sm:text-2xl">Premium Yönetimi</h1>
          <p className="mt-1.5 text-sm text-slate-300">Kullanıcıya gerekçeli, otomatik yenilenmeyen premium üyelik tanımlayın. Ödeme kaydı oluşturulmaz.</p>
        </header>
        <section className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <h2 className="mb-2 text-base font-semibold">Kullanıcı bul</h2>
          <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row">
            <input value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder="E-posta veya ad (en az 3 karakter)"
              className="min-h-10 flex-1 rounded-lg border border-slate-600 bg-slate-950 px-3 text-sm outline-none focus:border-[#C1A15D]" />
            <button disabled={busy} className="min-h-10 rounded-lg bg-[#C1A15D] px-5 text-sm font-bold text-slate-950 disabled:opacity-60">Ara</button>
          </form>
          {users.length > 0 && <ul className="mt-2 divide-y divide-slate-700">
            {users.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{item.full_name || "İsimsiz kullanıcı"}</p>
                <p className="truncate text-sm text-slate-300">{item.email || item.id}</p>
                <p className="text-xs text-slate-400">{item.is_premium ? "Premium işaretli" : "Premium değil"}</p>
              </div>
              <button type="button" onClick={() => { setSelected(item); setErrorMessage(""); setMessage(""); }}
                className="shrink-0 rounded-xl border border-[#C1A15D]/30 bg-[#C1A15D]/10 px-3 py-2 text-sm font-bold text-[#C1A15D]">
                {selected?.id === item.id ? "Seçildi" : "Seç"}
              </button>
            </li>)}
          </ul>}
        </section>
        {selected && <section className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <h2 className="font-semibold">Premium tanımla</h2>
          <p className="mt-1 text-sm text-slate-300">{selected.full_name || selected.email || selected.id}</p>
          <form onSubmit={grant} className="mt-3 grid gap-3">
            <label className="grid gap-1 text-sm">Plan
              <select value={planId} onChange={(event) => setPlanId(event.target.value)}
                className="min-h-10 rounded-lg border border-slate-600 bg-slate-950 px-3">
                <option value="premium_monthly">1 ay premium</option>
                <option value="premium_annual">12 ay premium</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">İşlem gerekçesi
              <textarea value={reason} onChange={(event) => setReason(event.target.value)}
                minLength={3} maxLength={300} required rows={2}
                className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2" />
            </label>
            <p className="text-xs text-slate-400">Aktif üyelik varsa işlem engellenir. Planın ilk 150 bonus kredisi hemen, sonraki aylık bonusları dönemlerinde verilir.</p>
            <button disabled={busy || selected.is_premium}
              className="min-h-10 rounded-xl bg-[#C1A15D] px-5 font-bold text-slate-950 disabled:opacity-50">
              {selected.is_premium ? "Mevcut premium üyelik" : busy ? "Kaydediliyor…" : "Premium tanımla"}
            </button>
          </form>
        </section>}
        {errorMessage && <p role="alert" className="rounded-lg border border-rose-800 bg-rose-950/40 p-3 text-sm text-rose-200">{errorMessage}</p>}
        {message && <p role="status" className="rounded-lg border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-200">{message}</p>}
      </div>
    </main>
  );
}
