"use client";

import DailyQuestionsCard from "@/components/dashboard/DailyQuestionsCard";
import TodayPlanCard from "@/components/dashboard/TodayPlanCard";

export default function TaskGrid() {
  return (
    <section aria-label="Günlük destek görevleri" className="space-y-2.5">
      <TodayPlanCard />
      <DailyQuestionsCard />
    </section>
  );
}
