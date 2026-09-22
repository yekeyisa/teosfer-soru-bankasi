"use client";

import ContinueStudyCard from "@/components/dashboard/ContinueStudyCard";
import DashboardHero from "@/components/dashboard/DashboardHero";
import DuelQuickCard from "@/components/dashboard/DuelQuickCard";
import HataReviewCard from "@/components/dashboard/HataReviewCard";
import TaskGrid from "@/components/dashboard/TaskGrid";
import WeakBranchesCard from "@/components/dashboard/WeakBranchesCard";

export default function PanelDashboardPage() {
  return (
    <>
      <DashboardHero />

      <div className="relative z-10 mx-auto max-w-3xl space-y-4 px-4 pb-3 pt-7 sm:px-5 md:px-0">
        <section aria-labelledby="today-plan-title">
          <h2
            id="today-plan-title"
            className="px-1 text-[21px] font-extrabold tracking-[-0.035em] text-[var(--ts-text)]"
          >
            Bugünün Planı
          </h2>

          <div className="mt-3">
            <ContinueStudyCard />
          </div>

          <div className="mt-4">
            <TaskGrid />
          </div>
        </section>

        <section aria-labelledby="strengthen-today-title">
          <h2
            id="strengthen-today-title"
            className="px-1 text-[18px] font-extrabold tracking-[-0.025em] text-[var(--ts-text)]"
          >
            Bugün Güçlendir
          </h2>

          <div className="mt-3 space-y-2.5">
            <HataReviewCard />
            <WeakBranchesCard />
          </div>
        </section>

        <DuelQuickCard />
      </div>
    </>
  );
}