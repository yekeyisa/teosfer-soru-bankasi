"use client";

import { getErrorDetails } from "@/lib/error-details";

import React, { useState, useEffect, useCallback } from "react";
import {
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Edit3,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";

interface ReportRow {
  id: string;
  user_id: string;
  question_id: string;
  report_reason: string | null;
  status: string | null;
  created_at: string;
  questions: {
    id: string;
    text: string;
    subject: string;
    category: string;
  } | null;
  profiles: {
    email: string;
    full_name: string | null;
  } | null;
}

type FilterTab = "pending" | "resolved" | "rejected" | "all";

export default function AdminReportsPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuth();
  const { toast } = useAppFeedback();

  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [tab, setTab] = useState<FilterTab>("pending");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("question_reports")
        .select(
          "id, user_id, question_id, report_reason, status, created_at, questions(id, text, subject, category), profiles(email, full_name)"
        )
        .order("created_at", { ascending: false });
      if (!error && data) setReports(data as unknown as ReportRow[]);
    } catch (err) {
      console.error("Raporlar yüklenemedi:", err);
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    void (async () => { await fetchReports(); })();
  }, [fetchReports]);

  if (authLoading || !user || profile?.role !== "admin") {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "60vh" }}>
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  const updateStatus = async (id: string, newStatus: "resolved" | "rejected") => {
    setUpdatingId(id);
    try {
      const { error } = await supabase
        .from("question_reports")
        .update({ status: newStatus })
        .eq("id", id);
      if (error) throw error;
      setReports((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: newStatus } : r))
      );
    } catch (errValue: unknown) {
      const err = getErrorDetails(errValue);
      toast({
        message: "Güncelleme hatası: " + err.message,
        variant: "error",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const normalizedStatus = (s: string | null) => (s ? s : "pending");

  const filteredReports = reports.filter((r) => {
    if (tab === "all") return true;
    return normalizedStatus(r.status) === tab;
  });

  const counts = {
    pending: reports.filter((r) => normalizedStatus(r.status) === "pending").length,
    resolved: reports.filter((r) => normalizedStatus(r.status) === "resolved").length,
    rejected: reports.filter((r) => normalizedStatus(r.status) === "rejected").length,
  };

  const TABS: { id: FilterTab; label: string; count?: number }[] = [
    { id: "pending", label: "Bekleyen", count: counts.pending },
    { id: "resolved", label: "Çözüldü", count: counts.resolved },
    { id: "rejected", label: "Reddedildi", count: counts.rejected },
    { id: "all", label: "Tümü" },
  ];

  return (
    <div className="min-h-screen bg-[#070a0f] text-white p-4 sm:p-8">
      <main className="max-w-5xl mx-auto space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-black">Bildirilen Sorular</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Öğrencilerin hatalı/sorunlu olarak işaretlediği sorular burada listelenir.
          </p>
        </div>

        <div className="flex gap-2 border-b border-slate-800 pb-3 flex-wrap">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                tab === t.id
                  ? "bg-[#C1A15D] text-slate-950"
                  : "bg-slate-900 text-slate-400 hover:text-white"
              }`}
            >
              {t.label}
              {typeof t.count === "number" && (
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                    tab === t.id ? "bg-slate-950/20" : "bg-slate-800"
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {loadingReports && <Loader2 className="animate-spin text-slate-500" />}

        <div className="space-y-3">
          {filteredReports.map((r) => {
            const status = normalizedStatus(r.status);
            return (
              <div
                key={r.id}
                className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 uppercase ${
                        status === "pending"
                          ? "bg-[#C1A15D]/10 text-[#C1A15D] border-[#C1A15D]/20"
                          : status === "resolved"
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          : "bg-slate-800 text-slate-400 border-slate-700"
                      }`}
                    >
                      {status === "pending" && <Clock size={11} />}
                      {status === "resolved" && <CheckCircle2 size={11} />}
                      {status === "rejected" && <XCircle size={11} />}
                      {status === "pending" ? "Bekliyor" : status === "resolved" ? "Çözüldü" : "Reddedildi"}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {new Date(r.created_at).toLocaleString("tr-TR")}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Bildiren: {r.profiles?.email || "bilinmiyor"}
                  </span>
                </div>

                <div className="bg-slate-950/40 border border-white/5 rounded-xl p-3">
                  <p className="text-[11px] text-slate-500 mb-1 uppercase font-bold">
                    {r.questions?.subject || r.questions?.category || "Kategori bilinmiyor"}
                  </p>
                  <p className="text-xs text-slate-200">
                    {r.questions?.text || "(Bu soru silinmiş olabilir)"}
                  </p>
                </div>

                {r.report_reason && (
                  <div className="flex items-start gap-2 text-xs text-rose-300 bg-rose-500/5 border border-rose-500/20 rounded-xl p-3">
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    <span>{r.report_reason}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!r.questions}
                  onClick={() => router.push(`/admin/sorular?edit=${encodeURIComponent(r.question_id)}`)}
                  className="text-xs font-bold px-3 py-2 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Edit3 size={14} />
                  Soruyu Düzenle
                </button>

                {status === "pending" && (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => updateStatus(r.id, "resolved")}
                      disabled={updatingId === r.id}
                      className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {updatingId === r.id ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                      Çözüldü Olarak İşaretle
                    </button>
                    <button
                      onClick={() => updateStatus(r.id, "rejected")}
                      disabled={updatingId === r.id}
                      className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <XCircle size={12} />
                      Reddet
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {!loadingReports && filteredReports.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-8">
              Bu kategoride bildirim yok.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}