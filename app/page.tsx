"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Gauge,
  GraduationCap,
  PlayCircle,
  Sparkles,
  Swords,
  Target,
  TimerReset,
  Zap,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";

type ExamCard = {
  id: string;
  examType: "dkab" | "mbsts" | "dhbt";
  title: string;
  subtitle: string;
  count: string;
  duration: string;
  cost: number;
};

const EXAMS: readonly ExamCard[] = [
  {
    id: "dkab-1",
    examType: "dkab",
    title: "DKAB Karma Deneme",
    subtitle: "ÖABT Din Kültürü ve Ahlak Bilgisi",
    count: "Sınav blueprint'i",
    duration: "Gerçek tempo",
    cost: 75,
  },
  {
    id: "mbsts-1",
    examType: "mbsts",
    title: "MBSTS Karma Deneme",
    subtitle: "Mesleki Bilgiler Seviye Tespit",
    count: "Tam kapsam",
    duration: "Gerçek tempo",
    cost: 75,
  },
  {
    id: "dhbt-1",
    examType: "dhbt",
    title: "DHBT Karma Deneme",
    subtitle: "DHBT-1 + DHBT-2 Alan Bilgisi",
    count: "Tam kapsam",
    duration: "Gerçek tempo",
    cost: 75,
  },
];

const BRANCHES = [
  ["kuran-bilgisi", "Kur'an / Tecvid"],
  ["tefsir", "Tefsir"],
  ["hadis", "Hadis"],
  ["fikih-ilmihal", "Fıkıh / İslam Hukuku"],
  ["kelam-akaid", "Kelam / Akaid"],
  ["mezhepler-tarihi", "Mezhepler Tarihi"],
  ["siyer", "Siyer"],
  ["islam-tarihi", "İslam Tarihi ve Kültür Medeniyeti"],
  ["dinler-tarihi", "Dinler Tarihi"],
  ["din-felsefesi", "Din Felsefesi"],
  ["islam-felsefesi", "İslam Felsefesi"],
  ["din-sosyolojisi", "Din Sosyolojisi"],
  ["din-psikolojisi", "Din Psikolojisi"],
  ["din-egitimi", "Din Eğitimi"],
  ["dini-hitabet", "Dini Hitabet"],
] as const;

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const isSignedIn = Boolean(user);

  const goStudentArea = (path: string) => {
    router.push(isSignedIn ? path : "/sign-in");
  };

  const handleStartExam = (exam: ExamCard) => {
    // Kredi ve erişim kontrolü gerçek panel/session akışında server-side kalır.
    void exam;
    goStudentArea("/panel/denemeler");
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-950 dark:bg-[#080b11] dark:text-slate-100">
      <main className="mx-auto max-w-7xl space-y-16 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <section className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-white px-5 py-10 shadow-[0_30px_80px_-58px_rgba(15,23,42,0.55)] dark:border-white/[0.08] dark:bg-[#0d121c] sm:px-8 sm:py-14 lg:px-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-40 h-[460px] w-[460px] rounded-full bg-[#C1A15D]/10 blur-3xl" />
          <div className="relative mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#C1A15D]/25 bg-[#C1A15D]/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.15em] text-[#8A6D31] dark:text-[#D8BD7C]">
              <Sparkles size={13} /> TEOSFER sınav hazırlık sistemi
            </span>

            <h1 className="mt-6 text-balance text-4xl font-black leading-[1.05] tracking-[-0.05em] text-slate-950 dark:text-white sm:text-6xl">
              Sınavda Farkı Ölçülebilir Başarıyla Yakalayın
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-sm font-medium leading-7 text-slate-600 dark:text-slate-400 sm:text-base">
              DKAB, DHBT ve MBSTS için gerçek sınav temposu, branş odaklı çalışma, kişisel analiz ve canlı rekabet tek sistemde.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
              {[
                [Target, "Nokta Atışı Kazanımlar"],
                [BarChart3, "Canlı Net Analizi"],
                [Swords, "1v1 Canlı Rakip"],
              ].map(([Icon, label]) => {
                const BadgeIcon = Icon as typeof Target;
                return (
                  <span key={String(label)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-xs font-bold text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-slate-300">
                    <BadgeIcon size={15} className="text-[#C1A15D]" /> {String(label)}
                  </span>
                );
              })}
            </div>

            <div className="mx-auto mt-9 max-w-3xl rounded-[26px] border border-slate-200 bg-[#0F1117] p-5 text-left text-white shadow-[0_24px_60px_-44px_rgba(15,17,23,0.95)] sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#C1A15D] text-[#0F1117]">
                  <PlayCircle size={23} strokeWidth={2.2} />
                </span>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.14em] text-[#D8BD7C]">Ücretsiz Başlangıç</p>
                  <h2 className="mt-1 text-lg font-black">Demo Seviye Tespit Denemesi</h2>
                  <p className="mt-1 text-xs font-medium leading-5 text-slate-400">10 soru · Ücretsiz · Soru kalitesini ve çözüm deneyimini gör.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => goStudentArea("/panel/denemeler")}
                className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C1A15D] px-5 text-sm font-black text-[#0F1117] transition hover:bg-[#b0914d] active:scale-[0.985] sm:mt-0 sm:w-auto"
              >
                Hemen Başla <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </section>

        <section aria-labelledby="general-exams-title">
          <SectionHeading
            eyebrow="Sınav Simülasyonu"
            title="Genel Karma Simülasyonlar"
            description="Aktif sınav kataloglarında yayınlanan denemeleri gerçek session motoruyla çöz."
          />
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            {EXAMS.map((exam) => (
              <article key={exam.id} className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_16px_40px_-32px_rgba(15,23,42,0.38)] transition hover:-translate-y-0.5 hover:border-[#C1A15D]/55 hover:shadow-md dark:border-white/[0.08] dark:bg-[#0d121c]">
                <div className="flex items-start justify-between gap-4">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C1A15D]/12 text-[#9F8145] dark:text-[#D8BD7C]">
                    <GraduationCap size={21} strokeWidth={2} />
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C1A15D]/25 bg-[#C1A15D]/10 px-2.5 py-1 text-[10px] font-black text-[#8A6D31] dark:text-[#D8BD7C]">
                    <Zap size={12} /> {exam.cost} Kredi
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-black text-slate-950 dark:text-white">{exam.title}</h3>
                <p className="mt-1 text-xs font-medium leading-5 text-slate-500 dark:text-slate-400">{exam.subtitle}</p>
                <div className="mt-5 grid grid-cols-2 gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <span className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/[0.035]">{exam.count}</span>
                  <span className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/[0.035]">{exam.duration}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartExam(exam)}
                  className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F1117] px-4 text-sm font-black text-white transition hover:bg-slate-800 active:scale-[0.985] dark:bg-[#C1A15D] dark:text-[#0F1117] dark:hover:bg-[#b0914d]"
                >
                  <Zap size={15} /> Denemeyi Başlat ({exam.cost} Kredi) <ArrowRight size={15} />
                </button>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="branch-exams-title">
          <SectionHeading
            eyebrow="Hedefli Ölçüm"
            title="Nokta Atışı Branş Denemeleri"
            description="TEOSFER'in birleşik akademik branş modelinden alanını seç ve doğrudan ölçüme geç."
          />
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {BRANCHES.map(([slug, title]) => (
              <Link
                key={slug}
                href={isSignedIn ? `/panel/brans-testleri/${slug}` : "/sign-in"}
                className="group relative min-h-[138px] rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_12px_30px_-28px_rgba(15,23,42,0.34)] transition hover:-translate-y-0.5 hover:border-[#C1A15D] hover:shadow-md dark:border-white/[0.08] dark:bg-[#0d121c]"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition group-hover:bg-[#b0914d]/12 group-hover:text-[#9F8145] dark:bg-white/[0.05] dark:text-slate-300">
                    <BookOpen size={17} strokeWidth={1.9} />
                  </span>
                  <span className="rounded-full bg-[#C1A15D]/10 px-2.5 py-1 text-[10px] font-black text-[#8A6D31] dark:text-[#D8BD7C]">35 Kredi</span>
                </div>
                <h3 className="mt-5 pr-6 text-sm font-black leading-5 text-slate-900 dark:text-white">{title}</h3>
                <ChevronRight size={17} className="absolute bottom-4 right-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-[#C1A15D]" />
              </Link>
            ))}
          </div>
        </section>

        <section className="overflow-hidden rounded-[30px] border border-white/[0.08] bg-[#0F1117] p-6 text-white shadow-[0_26px_68px_-48px_rgba(15,17,23,0.9)] sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#C1A15D] text-[#0F1117]">
                <Swords size={23} strokeWidth={2.2} />
              </span>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.15em] text-[#D8BD7C]">Canlı Rekabet</p>
                <h2 className="mt-1 text-2xl font-black">1v1 Canlı Düello</h2>
                <p className="mt-2 max-w-2xl text-sm font-medium leading-6 text-slate-400">
                  10 soru · soru başına 25 saniye · doğru cevap +20 puan. Gerçek oyuncu öncelikli, gerekirse Sistem Rakibi devreye girer.
                </p>
              </div>
            </div>
            <Link href="/duello" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#C1A15D] px-6 text-sm font-black text-[#0F1117] transition hover:bg-[#b0914d] active:scale-[0.985]">
              Arenaya Gir <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        <section className="py-4 sm:py-8">
          <SectionHeading
            eyebrow="TEOSFER Metodu"
            title="3 Adımda Başarı Metodolojisi"
            description="Karar yorgunluğunu azaltan, ölçülebilir ve tekrar edilebilir çalışma akışı."
            centered
          />
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            <MethodCard number="1" icon={Target} title="Hedef Seç" text="Aktif sınavını ve çalışacağın branşı belirle; çalışma akışını tek hedefe indir." />
            <MethodCard number="2" icon={TimerReset} title="Gerçek Süreyle Çöz" text="Sabit soru setini sınav temposunda çöz; süre, cevap ve oturum verisi server-side kaydedilsin." />
            <MethodCard number="3" icon={Gauge} title="Analiz & Gelişim" text="Sonuçlarını, zayıf alanlarını ve hata tekrarlarını bir sonraki doğru aksiyona dönüştür." />
          </div>
        </section>
      </main>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  centered = false,
}: {
  eyebrow: string;
  title: string;
  description: string;
  centered?: boolean;
}) {
  return (
    <div className={centered ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[#9F8145] dark:text-[#D8BD7C]">{eyebrow}</p>
      <h2 className="mt-2 text-2xl font-black tracking-[-0.035em] text-slate-950 dark:text-white sm:text-3xl">{title}</h2>
      <p className="mt-2 text-sm font-medium leading-6 text-slate-500 dark:text-slate-400">{description}</p>
    </div>
  );
}

function MethodCard({
  number,
  icon: Icon,
  title,
  text,
}: {
  number: string;
  icon: typeof Target;
  title: string;
  text: string;
}) {
  return (
    <article className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_16px_40px_-32px_rgba(15,23,42,0.35)] dark:border-white/[0.08] dark:bg-[#0d121c]">
      <div className="flex items-center justify-between">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C1A15D]/12 text-[#9F8145] dark:text-[#D8BD7C]"><Icon size={20} strokeWidth={2} /></span>
        <span className="text-2xl font-black text-slate-200 dark:text-slate-700">{number}</span>
      </div>
      <h3 className="mt-5 text-lg font-black text-slate-950 dark:text-white">{title}</h3>
      <p className="mt-2 text-sm font-medium leading-6 text-slate-500 dark:text-slate-400">{text}</p>
      <div className="mt-5 flex items-center gap-2 text-xs font-black text-[#8A6D31] dark:text-[#D8BD7C]"><CheckCircle2 size={14} /> Ölçülebilir ilerleme</div>
    </article>
  );
}
