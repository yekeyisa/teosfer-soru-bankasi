"use client";

import React from "react";
import { AuthProvider } from "./context/AuthContext";
import { ExamProvider } from "./context/ExamContext";
import { CreditProvider } from "@/components/credit-context";
import ExamOnboardingModal from "@/components/exams/ExamOnboardingModal";
import AndroidBackButtonController from "@/components/mobile/AndroidBackButtonController";
import AndroidDeepLinkController from "@/components/mobile/AndroidDeepLinkController";
import { PersistentStudentShellBoundary } from "@/components/panel/AuthenticatedAppShell";
import { AppFeedbackProvider } from "@/components/ui/AppFeedbackProvider";

export default function ProtectedAppProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <ExamProvider>
        <CreditProvider>
          <AppFeedbackProvider>
            <AndroidBackButtonController />
            <AndroidDeepLinkController />
            <ExamOnboardingModal />
            <PersistentStudentShellBoundary>
              {children}
            </PersistentStudentShellBoundary>
          </AppFeedbackProvider>
        </CreditProvider>
      </ExamProvider>
    </AuthProvider>
  );
}
