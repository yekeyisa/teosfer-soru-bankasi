"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import AuthenticatedAppShell from "@/components/panel/AuthenticatedAppShell";

export default function PanelLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthenticatedAppShell>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex h-full w-full flex-col"
      >
        {children}
      </motion.div>
    </AuthenticatedAppShell>
  );
}