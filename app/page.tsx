"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, Target } from "lucide-react";
import OfficialBrandLogo from "@/components/brand/OfficialBrandLogo";
import { TeosferDuelIcon } from "@/components/icons/TeosferIcons";
import { useAuth } from "@/app/context/AuthContext";

export default function Home() {
  const { user } = useAuth();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F6F9FF] px-6 py-12 text-[#0C1424] dark:bg-[#0B1220] dark:text-white sm:px-8">
      <section className="mx-auto w-full max-w-[680px] text-center">
        <OfficialBrandLogo
          width={48}
          priority
          className="mx-auto mb-10 !w-[min(42vw,160px)] max-w-full [&_img]:!w-full [&_svg]:!w-full"
        />

        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#4771AC] dark:text-[#94B5EA]">
          DKAB · DHBT · MBSTS
        </p>

        <h1 className="mx-auto mt-5 max-w-[620px] text-[clamp(1.85rem,8vw,3.5rem)] font-extrabold leading-[1.08] tracking-[-0.04em]">
          <span className="block whitespace-nowrap">
            Sınavda Farkı
          </span>
          <span className="block whitespace-nowrap">
            Ölçülebilir
          </span>
          <span className="block whitespace-nowrap">
            Başarıyla Yakalayın
          </span>
        </h1>

        <p className="mx-auto mt-5 max-w-[510px] text-[14px] leading-7 text-[#52647E] dark:text-slate-300 sm:text-[15px]">
          Branş odaklı çalışma, denemeler, kişisel analiz ve canlı rekabet tek sistemde.
        </p>

        <div className="mx-auto mt-9 flex max-w-[590px] flex-wrap items-center justify-center gap-x-7 gap-y-4 text-[12px] font-medium text-[#263C59] dark:text-slate-200 sm:text-[13px]">
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Target
              size={19}
              strokeWidth={1.9}
              className="shrink-0 text-[#2869C8] dark:text-[#8EBBFF]"
              aria-hidden="true"
            />
            Branş Odaklı Çalışma
          </span>

          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <BarChart3
              size={19}
              strokeWidth={1.9}
              className="shrink-0 text-[#138A87] dark:text-[#72DCD2]"
              aria-hidden="true"
            />
            Kişisel Gelişim Analizi
          </span>

          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span
              className="inline-flex shrink-0 text-[#2869C8] dark:text-[#8EBBFF]"
              aria-hidden="true"
            >
              <TeosferDuelIcon size={24} />
            </span>
            Canlı Düello
          </span>
        </div>

        <div className="mx-auto mt-10 flex w-full max-w-[380px] flex-col items-center gap-4">
          <Link
            href={user ? "/panel" : "/sign-up"}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#83A6E2] px-5 text-[13px] font-bold text-white transition-colors hover:bg-[#6F94D4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4677C9]"
          >
            {user ? "Çalışmaya Devam Et" : "Hesap Oluştur ve Başla"}
            <ArrowRight
              size={16}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </Link>

          {!user && (
            <p className="text-[12px] text-[#52647E] dark:text-slate-300">
              Zaten hesabın var mı?{" "}
              <Link
                href="/sign-in"
                className="font-bold text-[#174078] hover:underline dark:text-[#94B5EA]"
              >
                Giriş Yap
              </Link>
            </p>
          )}
        </div>
      </section>
    </main>
  );
}