"use client";

import type { ReactNode } from "react";

import { AuthProvider } from "@/app/context/AuthContext";
import { ExamProvider } from "@/app/context/ExamContext";
import { CreditProvider } from "@/components/credit-context";
import AndroidBackButtonController from "@/components/mobile/AndroidBackButtonController";
import AndroidDeepLinkController from "@/components/mobile/AndroidDeepLinkController";
import AndroidPlayIntegrityController from "@/components/mobile/AndroidPlayIntegrityController";

export default function ProtectedAppProviders({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthProvider>
      <ExamProvider>
        <CreditProvider>
          <AndroidBackButtonController />
          <AndroidPlayIntegrityController />
          <AndroidDeepLinkController />
          {children}
        </CreditProvider>
      </ExamProvider>
    </AuthProvider>
  );
}
