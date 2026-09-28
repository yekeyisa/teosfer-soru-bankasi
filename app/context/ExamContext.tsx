"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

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

export const ExamProvider = ({ children }: { children: React.ReactNode }) => {
  const [selectedExam, setSelectedExam] = useState<string>("DHBT");

  useEffect(() => {
    const canonicalExam = normalizeExam(localStorage.getItem(EXAM_STORAGE_KEY));
    const legacyExam = normalizeExam(localStorage.getItem(LEGACY_EXAM_STORAGE_KEY));
    const savedExam = canonicalExam ?? legacyExam;

    if (savedExam) {
      setSelectedExam(savedExam);
      localStorage.setItem(EXAM_STORAGE_KEY, savedExam.toLowerCase());
    } else {
      localStorage.removeItem(EXAM_STORAGE_KEY);
    }

    localStorage.removeItem(LEGACY_EXAM_STORAGE_KEY);
  }, []);

  const handleSetExam = (exam: string) => {
    const normalizedExam = normalizeExam(exam);
    if (!normalizedExam) return;

    setSelectedExam(normalizedExam);
    localStorage.setItem(EXAM_STORAGE_KEY, normalizedExam.toLowerCase());
    localStorage.removeItem(LEGACY_EXAM_STORAGE_KEY);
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