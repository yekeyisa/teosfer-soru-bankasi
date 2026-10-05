"use client";

import React, { createContext, useContext, useSyncExternalStore, useEffect } from "react";

type ExamContextType = {
  selectedExam: string;
  setSelectedExam: (exam: string) => void;
};

const ExamContext = createContext<ExamContextType | null>(null);

const EXAM_STORAGE_KEY = "teosfer_exam_type";
const LEGACY_EXAM_STORAGE_KEY = "selectedExam";
const VALID_EXAMS = new Set(["DKAB", "DHBT", "MBSTS"]);

function normalizeExam(value: string | null | undefined) {
  const normalized = String(value ?? "").trim().toUpperCase();
  return VALID_EXAMS.has(normalized) ? normalized : null;
}

const EXAM_CHANGED_EVENT = "teosfer:exam-changed";

function getExamSnapshot() {
  return normalizeExam(localStorage.getItem(EXAM_STORAGE_KEY))
    ?? normalizeExam(localStorage.getItem(LEGACY_EXAM_STORAGE_KEY))
    ?? "DHBT";
}

function subscribeExam(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === EXAM_STORAGE_KEY || event.key === LEGACY_EXAM_STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(EXAM_CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EXAM_CHANGED_EVENT, onChange);
  };
}

export const ExamProvider = ({ children }: { children: React.ReactNode }) => {
  const selectedExam = useSyncExternalStore(subscribeExam, getExamSnapshot, () => "DHBT");

  useEffect(() => {
    const canonicalExam = normalizeExam(localStorage.getItem(EXAM_STORAGE_KEY));
    const legacyExam = normalizeExam(localStorage.getItem(LEGACY_EXAM_STORAGE_KEY));
    const savedExam = canonicalExam ?? legacyExam;

    if (savedExam) {
      localStorage.setItem(EXAM_STORAGE_KEY, savedExam.toLowerCase());
    } else {
      localStorage.removeItem(EXAM_STORAGE_KEY);
    }

    localStorage.removeItem(LEGACY_EXAM_STORAGE_KEY);
  }, []);

  const handleSetExam = (exam: string) => {
    const normalizedExam = normalizeExam(exam);
    if (!normalizedExam) return;

    localStorage.setItem(EXAM_STORAGE_KEY, normalizedExam.toLowerCase());
    localStorage.removeItem(LEGACY_EXAM_STORAGE_KEY);
    window.dispatchEvent(new Event(EXAM_CHANGED_EVENT));
  };

  return (
    <ExamContext.Provider value={{ selectedExam, setSelectedExam: handleSetExam }}>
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