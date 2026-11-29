import Link from "next/link";
import { BarChart3, Target } from "lucide-react";

import OfficialBrandLogo from "@/components/brand/OfficialBrandLogo";
import { TeosferDuelIcon } from "@/components/icons/TeosferIcons";
import LandingAuthCta from "@/components/public/LandingAuthCta";

const LEGAL_LINKS = [
  { href: "/marketing/gizlilik-politikasi", label: "Gizlilik Politikası" },
  { href: "/marketing/kullanim-kosullari", label: "Kullanım Koşulları" },
  { href: "/marketing/mesafeli-satis", label: "Mesafeli Satış Sözleşmesi" },
  { href: "/marketing/iade-kosullari", label: "İptal ve İade" },
  { href: "/marketing/hesap-silme", label: "Hesap Silme" },
  { href: "/marketing/iletisim", label: "İletişim" },
] as const;

export default function Home() {
  const currentYear = new Date().getFullYear();

  return (
    <div className="flex min-h-dvh flex-col bg-[#F6F9FF] text-[#0C1424] dark:bg-[#0B1220] dark:text-white">
      <main className="flex flex-1 items-center justify-center px-6 py-12 sm:px-8">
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
            <span className="block">Sınavda Farkı</span>
            <span className="block">Ölçülebilir</span>
            <span className="block">Başarıyla Yakalayın</span>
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

          <LandingAuthCta />
        </section>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/60 px-6 py-6 backdrop-blur-sm dark:border-white/[0.08] dark:bg-slate-950/40 sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 text-center md:flex-row md:text-left">
          <p
            suppressHydrationWarning
            className="text-xs font-medium text-[#52647E] dark:text-slate-400"
          >
            © {currentYear} Teosfer. Tüm hakları saklıdır.
          </p>

          <nav
            aria-label="Yasal sözleşmeler ve iletişim"
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium text-[#3D5270] dark:text-slate-300"
          >
            {LEGAL_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="transition-colors hover:text-[var(--ts-brand)] hover:underline dark:hover:text-[#94B5EA]"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
