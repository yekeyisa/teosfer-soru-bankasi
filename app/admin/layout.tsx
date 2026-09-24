"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const { user, profile, loading } = useAuth();

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace("/sign-in");
      return;
    }

    if (profile && profile.role !== "admin") {
      router.replace("/panel");
    }
  }, [loading, user, profile, router]);

  if (loading || !user || profile?.role !== "admin") {
    return null;
  }

  return <>{children}</>;
}