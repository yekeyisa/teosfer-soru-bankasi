import type { ReactNode } from "react";

import AuthenticatedAppShell from "@/components/panel/AuthenticatedAppShell";

export default function PanelLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <AuthenticatedAppShell>{children}</AuthenticatedAppShell>;
}
