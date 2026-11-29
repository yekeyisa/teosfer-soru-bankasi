import {
  BookOpen,
  FileText,
  LayoutDashboard,
  Swords,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

export type AppNavigationId =
  | "home"
  | "learn"
  | "exams"
  | "duel"
  | "growth";

export type AppNavigationItem = {
  id: AppNavigationId;
  label: string;
  href: string;
  icon: LucideIcon;
};

export const APP_NAVIGATION: readonly AppNavigationItem[] = [
  {
    id: "home",
    label: "Ana Sayfa",
    href: "/panel",
    icon: LayoutDashboard,
  },
  {
    id: "learn",
    label: "Konu Öğren",
    href: "/panel/konu-ogren",
    icon: BookOpen,
  },
  {
    id: "exams",
    label: "Denemeler",
    href: "/panel/denemeler",
    icon: FileText,
  },
  {
    id: "duel",
    label: "Canlı Düello",
    href: "/duello",
    icon: Swords,
  },
  {
    id: "growth",
    label: "Gelişim",
    href: "/panel/gelisim",
    icon: TrendingUp,
  },
] as const;

export function getActiveNavigationId(
  pathname: string | null
): AppNavigationId | null {
  if (!pathname) return null;

  if (
    pathname === "/panel" ||
    pathname === "/panel/gunluk-10" ||
    pathname.startsWith("/panel/calisma/bugun") ||
    pathname.startsWith("/panel/calisma/aylik-program")
  ) {
    return "home";
  }

  if (
    pathname.startsWith("/panel/konu-ogren") ||
    pathname.startsWith("/panel/icerik-izle") ||
    pathname.startsWith("/panel/brans-testleri") ||
    pathname.startsWith("/panel/calisma") ||
    pathname.startsWith("/panel/icerikler") ||
    pathname.startsWith("/panel/kesfet")
  ) {
    return "learn";
  }

  if (pathname.startsWith("/panel/denemeler")) return "exams";
  if (pathname.startsWith("/duello")) return "duel";
  if (pathname.startsWith("/panel/gelisim")) return "growth";

  return null;
}
