import type { ReactNode } from "react";

import AuthenticatedAppShell from "@/components/panel/AuthenticatedAppShell";

export default function DuelloLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <AuthenticatedAppShell>{children}</AuthenticatedAppShell>;
}
