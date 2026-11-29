"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useState,
} from "react";

import { useAuth } from "@/app/context/AuthContext";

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
  const { user, profile, loading: authLoading, refreshProfile } = useAuth();
  const [unlockedExams] = useState<string[]>([]);

  const refreshCredits = useCallback(async () => {
    await refreshProfile();
  }, [refreshProfile]);

  const credits = user ? (profile?.credits ?? 0) : 0;
  const isPremium = user ? profile?.is_premium === true : false;
  const loading = authLoading || Boolean(user && !profile);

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
