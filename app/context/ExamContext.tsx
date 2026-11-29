"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { useAuth } from "@/app/context/AuthContext";
import {
  clearStoredExamPreference,
  DEFAULT_EXAM_TYPE,
  EXAM_CHANGED_EVENT,
  EXAM_ONBOARDED_PREFIX,
  EXAM_STORAGE_KEY,
  isLegacyInvalidExam,
  LEGACY_EXAM_STORAGE_KEY,
  normalizeCanonicalExam,
  readStoredExamPreference,
  type CanonicalExamType,
  writeStoredExamPreference,
} from "@/lib/exam-type";
import { supabase } from "@/lib/supabaseClient";

type SetExamOptions = {
  syncProfile?: boolean;
};

type ExamContextType = {
  selectedExam: CanonicalExamType;
  examReady: boolean;
  setSelectedExam: (
    exam: string,
    options?: SetExamOptions
  ) => Promise<boolean>;
  savingExam: boolean;
  needsExamOnboarding: boolean;
};

const ExamContext = createContext<ExamContextType | null>(null);

function hasLocalOnboardingFlag(userId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(`${EXAM_ONBOARDED_PREFIX}${userId}`) === "1"
    );
  } catch {
    return false;
  }
}

function setLocalOnboardingFlag(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${EXAM_ONBOARDED_PREFIX}${userId}`, "1");
  } catch {
    // Depolama erişim hatalarını yoksay
  }
}

function getExamSnapshot(): CanonicalExamType {
  return readStoredExamPreference() ?? DEFAULT_EXAM_TYPE;
}

function subscribeExam(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === EXAM_STORAGE_KEY ||
      event.key === LEGACY_EXAM_STORAGE_KEY
    ) {
      onChange();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(EXAM_CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EXAM_CHANGED_EVENT, onChange);
  };
}

export const ExamProvider = ({ children }: { children: React.ReactNode }) => {
  const {
    user,
    profile,
    loading: authLoading,
    profileLoading,
    refreshProfile,
    syncProfileExamType,
  } = useAuth();

  const storedExam = useSyncExternalStore(
    subscribeExam,
    getExamSnapshot,
    () => DEFAULT_EXAM_TYPE
  );

  const [savingExam, setSavingExam] = useState(false);
  const [completedOnboardingUserId, setCompletedOnboardingUserId] = useState<
    string | null
  >(null);
  const healedLegacyUserRef = useRef<string | null>(null);

  const userId = user?.id ?? null;
  const profileExam = normalizeCanonicalExam(profile?.exam_type);
  const rawProfileExam = normalizeCanonicalExam(profile?.raw_exam_type);
  const hasLegacyInvalidDbExam = isLegacyInvalidExam(profile?.raw_exam_type);

  // İlk açılışta eski 'selectedExam' veya geçersiz 'AGS' önbellek kayıtlarını temizle/normalize et
  useEffect(() => {
    const validSaved = readStoredExamPreference();
    if (validSaved) {
      writeStoredExamPreference(validSaved);
    } else {
      clearStoredExamPreference();
    }
  }, []);

  // Tek kaynak senkronizasyonu: profile.exam_type -> ExamContext & localStorage,
  // eski 'AGS' veritabanı kayıtlarını da otomatik olarak varsayılan geçerli sınava düşürür.
  useEffect(() => {
    if (!userId || !profile) return;

    if (rawProfileExam) {
      writeStoredExamPreference(rawProfileExam);
      return;
    }

    const fallbackExam = DEFAULT_EXAM_TYPE;
    writeStoredExamPreference(fallbackExam);

    if (hasLegacyInvalidDbExam && healedLegacyUserRef.current !== userId) {
      healedLegacyUserRef.current = userId;
      syncProfileExamType(fallbackExam);
      void supabase
        .from("profiles")
        .update({ exam_type: fallbackExam })
        .eq("id", userId)
        .then(({ error }) => {
          if (error) {
            console.warn("Eski sınav kaydı güncellenemedi:", error);
          }
        });
    }
  }, [
    hasLegacyInvalidDbExam,
    profile,
    rawProfileExam,
    syncProfileExamType,
    userId,
  ]);

  const examReady = Boolean(
    !authLoading && !profileLoading && (!userId || profile !== null)
  );

  const selectedExam: CanonicalExamType = userId
    ? rawProfileExam ?? profileExam ?? DEFAULT_EXAM_TYPE
    : storedExam;

  const needsExamOnboarding = useMemo(() => {
    if (authLoading || profileLoading || !userId || !profile) {
      return false;
    }

    if (profile.role === "admin") {
      return false;
    }

    if (
      completedOnboardingUserId === userId ||
      hasLocalOnboardingFlag(userId)
    ) {
      return false;
    }

    const rawTrimmed =
      typeof profile.raw_exam_type === "string"
        ? profile.raw_exam_type.trim()
        : "";

    // 1) Sınav tercihi henüz hiç belirlenmemiş (null / boş) yeni hesap
    if (!rawTrimmed) {
      return true;
    }

    // 2) Yeni kayıt olmuş (onboarding_completed === false) ve geçmiş çalışma kaydı olmayan hesap
    const hasPriorStudy =
      Boolean(profile.last_study_date) || (profile.streak_days ?? 0) > 0;
    if (profile.onboarding_completed === false && !hasPriorStudy) {
      return true;
    }

    return false;
  }, [
    authLoading,
    completedOnboardingUserId,
    profile,
    profileLoading,
    userId,
  ]);

  const handleSetExam = useCallback(
    async (exam: string, options?: SetExamOptions): Promise<boolean> => {
      const normalizedExam = normalizeCanonicalExam(exam);
      if (!normalizedExam) return false;

      const previousExam = selectedExam;
      const shouldSyncProfile = options?.syncProfile !== false;

      writeStoredExamPreference(normalizedExam);
      if (userId) {
        syncProfileExamType(normalizedExam);
      }

      if (!userId || !shouldSyncProfile) {
        if (userId) {
          setLocalOnboardingFlag(userId);
          setCompletedOnboardingUserId(userId);
        }
        return true;
      }

      setSavingExam(true);
      try {
        const { error } = await supabase
          .from("profiles")
          .update({
            exam_type: normalizedExam,
            onboarding_completed: true,
          })
          .eq("id", userId);

        if (error) {
          console.error("Sınav tercihi kaydedilemedi:", error);
          writeStoredExamPreference(previousExam);
          syncProfileExamType(previousExam);
          return false;
        }

        setLocalOnboardingFlag(userId);
        setCompletedOnboardingUserId(userId);
        await refreshProfile();
        return true;
      } catch (err) {
        console.error("Sınav tercihi güncellenirken hata:", err);
        writeStoredExamPreference(previousExam);
        syncProfileExamType(previousExam);
        return false;
      } finally {
        setSavingExam(false);
      }
    },
    [refreshProfile, selectedExam, syncProfileExamType, userId]
  );

  return (
    <ExamContext.Provider
      value={{
        selectedExam,
        examReady,
        setSelectedExam: handleSetExam,
        savingExam,
        needsExamOnboarding,
      }}
    >
      {children}
    </ExamContext.Provider>
  );
};

export const useExam = () => {
  const context = useContext(ExamContext);
  if (!context) {
    throw new Error("useExam must be used within an ExamProvider");
  }
  return context;
};
