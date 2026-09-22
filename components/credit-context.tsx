"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
// @ts-ignore
import { useAuth } from "@/app/context/AuthContext";
// @ts-ignore
import { supabase } from "@/lib/supabaseClient";

interface CreditContextType {
  credits: number;
  isPremium: boolean;
  unlockedExams: string[];
  loading: boolean;
  refreshCredits: () => Promise<void>;
}

const CreditContext = createContext<CreditContextType | undefined>(undefined);

export function CreditProvider({ children }: { children: React.ReactNode }) {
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
        .select("credits")
        .eq("id", user.id)
        .single();

      if (!error && data) {
        setCredits(data.credits ?? 0);
      }
    } catch {
      // Hata durumunda akışı bozma
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Auth / Profile değiştikçe krediyi güncelle
  useEffect(() => {
    if (profile?.credits !== undefined) {
      setCredits(profile.credits);
      setLoading(false);
    } else {
      refreshCredits();
    }
  }, [profile, refreshCredits]);


  return (
    <CreditContext.Provider
      value={{
        credits,
        isPremium,
        unlockedExams,
        loading,
        refreshCredits
      }}
    >
      {children}
    </CreditContext.Provider>
  );
}

export function useCredits() {
  const context = useContext(CreditContext);
  if (!context) {
    throw new Error("useCredits must be used within a CreditProvider");
  }
  return context;
}