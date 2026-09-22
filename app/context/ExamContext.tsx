"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

type ExamContextType = {
  selectedExam: string;
  setSelectedExam: (exam: string) => void;
};

const ExamContext = createContext<ExamContextType | null>(null);

export const ExamProvider = ({ children }: { children: React.ReactNode }) => {
  const [selectedExam, setSelectedExam] = useState<string>("DHBT");

  useEffect(() => {
    const saved = localStorage.getItem("selectedExam");
    if (saved) setSelectedExam(saved);
  }, []);

  const handleSetExam = (exam: string) => {
    setSelectedExam(exam);
    localStorage.setItem("selectedExam", exam);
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