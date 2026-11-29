import {
  BookOpenText,
  CalendarCheck2,
  ChartNoAxesCombined,
  ClipboardCheck,
  FileCheck2,
  Home,
  RotateCcw,
  StickyNote,
  Swords,
  type LucideIcon,
} from "lucide-react";

export type AppNavigationId =
  | "home"
  | "learn"
  | "branch-tests"
  | "exams"
  | "duel"
  | "growth";

export type StudyShortcutId =
  | "today-plan"
  | "error-notebook"
  | "my-notes";

export type AppNavigationItem = {
  id: AppNavigationId;
  label: string;
  href: string;
  icon: LucideIcon;
};

export type StudyShortcutItem = {
  id: StudyShortcutId;
  label: string;
  href: string;
  icon: LucideIcon;
};

export const APP_NAVIGATION: readonly AppNavigationItem[] = [
  { id: "home", label: "Ana Sayfa", href: "/panel", icon: Home },
  {
    id: "learn",
    label: "Konu Öğren",
    href: "/panel/konu-ogren",
    icon: BookOpenText,
  },
  {
    id: "branch-tests",
    label: "Branş Testleri",
    href: "/panel/brans-testleri",
    icon: FileCheck2,
  },
  {
    id: "exams",
    label: "Denemeler",
    href: "/panel/denemeler",
    icon: ClipboardCheck,
  },
  { id: "duel", label: "Canlı Düello", href: "/duello", icon: Swords },
  {
    id: "growth",
    label: "Gelişim",
    href: "/panel/gelisim",
    icon: ChartNoAxesCombined,
  },
] as const;

export const STUDY_SHORTCUTS: readonly StudyShortcutItem[] = [
  {
    id: "today-plan",
    label: "Bugünkü Planım",
    href: "/panel/calisma/bugun",
    icon: CalendarCheck2,
  },
  {
    id: "error-notebook",
    label: "Hata Defteri",
    href: "/panel/calisma/hata-defteri",
    icon: RotateCcw,
  },
  {
    id: "my-notes",
    label: "Notlarım",
    href: "/panel/calisma/notlar",
    icon: StickyNote,
  },
] as const;

export function getActiveShortcutId(
  pathname: string | null
): StudyShortcutId | null {
  if (!pathname) return null;

  if (pathname.startsWith("/panel/calisma/bugun")) {
    return "today-plan";
  }

  if (
    pathname.startsWith("/panel/calisma/hata-defteri") ||
    pathname.startsWith("/panel/calisma/yanlis-havuzu")
  ) {
    return "error-notebook";
  }

  if (pathname.startsWith("/panel/calisma/notlar")) {
    return "my-notes";
  }

  return null;
}

export function getActiveNavigationId(
  pathname: string | null
): AppNavigationId | null {
  if (!pathname) return null;

  // If a study shortcut is active, highlight the shortcut instead of duplicating active state
  if (getActiveShortcutId(pathname)) {
    return null;
  }

  if (pathname === "/panel" || pathname === "/panel/gunluk-10") {
    return "home";
  }

  if (pathname.startsWith("/panel/brans-testleri")) {
    return "branch-tests";
  }

  if (
    pathname.startsWith("/panel/konu-ogren") ||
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
