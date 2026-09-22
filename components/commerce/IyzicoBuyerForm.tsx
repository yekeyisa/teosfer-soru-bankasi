"use client";

import type { IyzicoBuyerInput } from "@/lib/commerce/iyzico-buyer";

type Props = {
  value: IyzicoBuyerInput;
  onChange: (value: IyzicoBuyerInput) => void;
  disabled?: boolean;
};

const inputClass =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#C1A15D] focus:ring-2 focus:ring-[#C1A15D]/15 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-slate-500";

export function IyzicoBuyerForm({ value, onChange, disabled = false }: Props) {
  const setField = (field: keyof IyzicoBuyerInput, nextValue: string) => {
    onChange({ ...value, [field]: nextValue });
  };

  return (
    <div className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10141d]">
      <h3 className="text-sm font-black text-slate-950 dark:text-white">
        Web ödeme bilgileri
      </h3>
      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
        Bu bilgiler Iyzico ödeme isteğini oluşturmak için kullanılır; TEOSFER kredi veya Premium
        yetkisini bu alanlardan belirlemez.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <input
          className={inputClass}
          value={value.name}
          onChange={(event) => setField("name", event.target.value)}
          placeholder="Ad"
          autoComplete="given-name"
          maxLength={80}
          disabled={disabled}
        />
        <input
          className={inputClass}
          value={value.surname}
          onChange={(event) => setField("surname", event.target.value)}
          placeholder="Soyad"
          autoComplete="family-name"
          maxLength={80}
          disabled={disabled}
        />
        <input
          className={inputClass}
          value={value.gsmNumber}
          onChange={(event) => setField("gsmNumber", event.target.value)}
          placeholder="Cep telefonu (05xx xxx xx xx)"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          disabled={disabled}
        />
        <input
          className={inputClass}
          value={value.identityNumber}
          onChange={(event) => setField("identityNumber", event.target.value)}
          placeholder="T.C. / yabancı kimlik / pasaport no"
          autoComplete="off"
          maxLength={64}
          disabled={disabled}
        />
        <input
          className={inputClass}
          value={value.city}
          onChange={(event) => setField("city", event.target.value)}
          placeholder="Şehir"
          autoComplete="address-level2"
          maxLength={80}
          disabled={disabled}
        />
        <input
          className={inputClass}
          value={value.address}
          onChange={(event) => setField("address", event.target.value)}
          placeholder="Fatura adresi"
          autoComplete="street-address"
          maxLength={250}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
