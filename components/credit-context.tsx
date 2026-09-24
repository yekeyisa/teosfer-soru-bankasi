"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

interface CreditContextType {
  credits: number;
  isPremium: boolean;
  unlockedExams: string[];
  loading: boolean;
  refreshCredits: () => Promise<void>;
}

const CreditContext =
  createContext<CreditContextType | undefined>(undefined);

export function CreditProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile } = useAuth();

  const [credits, setCredits] = useState<number>(0);
  const [isPremium, setIsPremium] = useState<boolean>(false);
  const [unlockedExams, setUnlockedExams] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Supabase Profile'dan kredileri çek
  const refreshCredits = useCallback(async () => {
    if (!user) {
      setCredits(0);
      setIsPremium(false);
      setUnlockedExams([]);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("credits, is_premium")
        .eq("id", user.id)
        .single();

      if (!error && data) {
        setCredits(data.credits ?? 0);
        setIsPremium(data.is_premium === true);
      }
    } catch {
      // Hata durumunda akışı bozma
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Auth / Profile değiştikçe krediyi güncelle.
  // State güncellemesini effect gövdesinde senkron çalıştırmamak için
  // bir sonraki görev döngüsüne erteliyoruz.
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (profile?.credits !== undefined) {
        setCredits(profile.credits);
        setIsPremium(profile.is_premium === true);
        setLoading(false);
        return;
      }

      void refreshCredits();
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [profile?.credits, profile?.is_premium, refreshCredits]);

  return (
    <CreditContext.Provider
      value={{
        credits,
        isPremium,
        unlockedExams,
        loading,
        refreshCredits,
      }}
    >
      {children}
    </CreditContext.Provider>
  );
}

export function useCredits() {
  const context = useContext(CreditContext);

  if (!context) {
    throw new Error(
      "useCredits must be used within a CreditProvider"
    );
  }

  return context;
}
