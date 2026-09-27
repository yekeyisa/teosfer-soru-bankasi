"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

type AdminCreditUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  credits: number | null;
  outstanding_refund_credits: number;
};

type AdjustmentResponse = {
  success: boolean;
  previous_balance: number;
  new_balance: number;
  delta: number;
  requested_delta: number;
  effective_delta: number;
  refund_offset: number;
};

export default function AdminCreditPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuth();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<AdminCreditUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminCreditUser | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/sign-in");
      return;
    }
    if (profile && profile.role !== "admin") router.replace("/panel");
  }, [authLoading, user, profile, router]);

  const getAccessToken = useCallback(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) {
      throw new Error("Oturum doğrulanamadı. Yeniden giriş yapın.");
    }
    return data.session.access_token;
  }, []);

  const searchUsers = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedQuery = query.trim();
    if (normalizedQuery.length < 3) {
      setErrorMessage("Arama için en az 3 karakter girin.");
      return;
    }

    setSearching(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setSelectedUser(null);
    try {
      const token = await getAccessToken();
      const response = await fetch(
        `/api/admin/credits?q=${encodeURIComponent(normalizedQuery)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }
      );
      const result = (await response.json()) as {
        users?: AdminCreditUser[];
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || "Kullanıcılar aranamadı.");
      setUsers(result.users ?? []);
      if (!result.users?.length) setErrorMessage("Eşleşen kullanıcı bulunamadı.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Arama başarısız.");
    } finally {
      setSearching(false);
    }
  };

  const adjustCredits = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedUser) return;

    const parsedAmount = Number(amount);
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount === 0 || Math.abs(parsedAmount) > 100000) {
      setErrorMessage("Kredi miktarı 0 dışında, tam sayı ve en fazla 100.000 olmalı.");
      return;
    }
    if (reason.trim().length < 3 || reason.trim().length > 300) {
      setErrorMessage("İşlem gerekçesi 3–300 karakter olmalı.");
      return;
    }

    const outstandingRefundCredits = Math.max(
      0,
      Number(selectedUser.outstanding_refund_credits ?? 0)
    );

    const potentialRefundOffset =
      parsedAmount > 0
        ? Math.min(parsedAmount, outstandingRefundCredits)
        : 0;

    const confirmationAction =
      parsedAmount > 0
        ? `bakiyesine ${parsedAmount} kredi eklemek`
        : `bakiyesinden ${Math.abs(parsedAmount)} kredi düşürmek`;

    const refundWarning =
      potentialRefundOffset > 0
        ? `\n\nBu kullanıcının ${outstandingRefundCredits} kredi açık iade borcu var. Mevcut kayda göre bu işlemin en fazla ${potentialRefundOffset} kredisi iade borcuna mahsup edilebilir. Kesin mahsup işlem sırasında belirlenir.`
        : "";

    if (
      !window.confirm(
        `${selectedUser.email ?? selectedUser.id} kullanıcısının ${confirmationAction} istiyor musunuz?${refundWarning}`
      )
    ) {
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const token = await getAccessToken();
      const response = await fetch("/api/admin/credits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          targetUserId: selectedUser.id,
          amount: parsedAmount,
          reason: reason.trim(),
        }),
      });
      const result = (await response.json()) as {
        adjustment?: AdjustmentResponse;
        error?: string;
      };
      if (!response.ok || !result.adjustment?.success) {
        throw new Error(result.error || "Kredi işlemi tamamlanamadı.");
      }

      const adjustment = result.adjustment;
      const remainingRefundCredits = Math.max(
        0,
        Number(selectedUser.outstanding_refund_credits ?? 0) - adjustment.refund_offset
      );

      const updatedUser: AdminCreditUser = {
        ...selectedUser,
        credits: adjustment.new_balance,
        outstanding_refund_credits: remainingRefundCredits,
      };

      setSelectedUser(updatedUser);
      setUsers((current) =>
        current.map((item) =>
          item.id === updatedUser.id ? updatedUser : item
        )
      );
      setAmount("");
      setReason("");

      const requestedText =
        adjustment.requested_delta > 0
          ? `+${adjustment.requested_delta}`
          : `${adjustment.requested_delta}`;

      const effectiveText =
        adjustment.effective_delta > 0
          ? `+${adjustment.effective_delta}`
          : `${adjustment.effective_delta}`;

      const refundText =
        adjustment.refund_offset > 0
          ? `${adjustment.refund_offset} kredi iade borcuna mahsup edildi.`
          : "İade borcu mahsubu yapılmadı.";

      setSuccessMessage(
        `İşlem tamamlandı. Talep: ${requestedText} kredi. Net bakiye değişimi: ${effectiveText} kredi. ${refundText} Önceki bakiye: ${adjustment.previous_balance}, yeni bakiye: ${adjustment.new_balance}.`
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Kredi işlemi başarısız.");
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || !user || profile?.role !== "admin") return null;

  return (
    <main className="min-h-screen bg-[#070a0f] px-4 py-5 text-white sm:px-8 sm:py-6">
      <div className="mx-auto max-w-4xl space-y-4">
        <header>
          <button
            type="button"
            onClick={() => router.push("/admin")}
            className="mb-3 inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-400 no-underline decoration-transparent transition-colors hover:text-white"
          >
            Admin ana sayfasına dön
          </button>
          <h1 className="text-xl font-bold sm:text-2xl">Kredi Yönetimi</h1>
          <p className="mt-1.5 text-sm text-slate-300">
            Kullanıcıyı e-posta adresi veya adıyla bulup gerekçeli kredi düzeltmesi yapın.
            Her işlem yönetici kaydına ve kredi hareketlerine eklenir.
          </p>
        </header>

        <section className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <h2 className="mb-2 text-base font-semibold">Kullanıcı bul</h2>
          <form onSubmit={searchUsers} className="flex flex-col gap-2 sm:flex-row">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="E-posta veya ad (en az 3 karakter)"
              className="min-h-10 flex-1 rounded-lg border border-slate-600 bg-slate-950 px-3 text-sm outline-none focus:border-[#C1A15D]"
            />
            <button
              type="submit"
              disabled={searching}
              className="min-h-10 rounded-lg bg-[#C1A15D] px-5 text-sm font-bold text-slate-950 transition-colors hover:bg-[#d2b474] disabled:opacity-60"
            >
              {searching ? "Aranıyor…" : "Ara"}
            </button>
          </form>

          {users.length > 0 && (
            <ul className="mt-2 divide-y divide-slate-700">
              {users.map((item) => (
                <li key={item.id} className="flex flex-col justify-between gap-2 py-2 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-medium">{item.full_name || "İsimsiz kullanıcı"}</p>
                    <p className="text-sm text-slate-300">{item.email || "E-posta yok"}</p>
                    <p className="text-xs text-slate-400">Bakiye: {item.credits ?? 0} kredi</p>
                    {item.outstanding_refund_credits > 0 && (
                      <p className="mt-1 text-xs font-semibold text-amber-300">
                        Açık iade borcu: {item.outstanding_refund_credits} kredi
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectedUser(item); setErrorMessage(null); setSuccessMessage(null); }}
                    className="rounded-xl border border-[#C1A15D]/30 bg-[#C1A15D]/10 px-4 py-2 text-sm font-bold text-[#C1A15D] transition-colors hover:bg-[#C1A15D]/15"
                  >
                    {selectedUser?.id === item.id ? "Seçildi" : "Kullanıcıyı seç"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {selectedUser && (
          <section className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
            <h2 className="text-base font-semibold">Kredi düzeltmesi</h2>
            <p className="mt-1 text-sm text-slate-300">
              {selectedUser.full_name || selectedUser.email || selectedUser.id} · Mevcut bakiye: {selectedUser.credits ?? 0}
            </p>
            {selectedUser.outstanding_refund_credits > 0 && (
              <div
                role="note"
                className="mt-3 rounded-xl border border-amber-700/60 bg-amber-950/30 p-3 text-sm text-amber-200"
              >
                Bu kullanıcıda {selectedUser.outstanding_refund_credits} kredi açık iade borcu var.
                Pozitif kredi eklemelerinde borç, eklenen krediden otomatik olarak mahsup edilir.
              </div>
            )}
            <form onSubmit={adjustCredits} className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span>Kredi miktarı (+ yükler, − düşürür)</span>
                <input
                  type="number"
                  step="1"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  required
                  className="min-h-10 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 outline-none focus:border-[#C1A15D]"
                />
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span>İşlem gerekçesi</span>
                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  minLength={3}
                  maxLength={300}
                  required
                  rows={2}
                  className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 outline-none focus:border-[#C1A15D]"
                />
              </label>
              <button
                type="submit"
                disabled={saving}
                className="min-h-10 rounded-xl bg-[#C1A15D] px-5 font-bold text-slate-950 transition-colors hover:bg-[#d2b474] disabled:opacity-60 sm:col-span-2"
              >
                {saving ? "Kaydediliyor…" : "Kredi işlemini uygula"}
              </button>
            </form>
          </section>
        )}

        {errorMessage && <p role="alert" className="rounded-lg border border-rose-800 bg-rose-950/40 p-3 text-sm text-rose-200">{errorMessage}</p>}
        {successMessage && <p role="status" className="rounded-lg border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-200">{successMessage}</p>}
      </div>
    </main>
  );
}
