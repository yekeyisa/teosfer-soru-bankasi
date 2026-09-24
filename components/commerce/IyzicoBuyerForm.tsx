"use client";

import type { ReactNode } from "react";

import type { IyzicoBuyerInput } from "@/lib/commerce/iyzico-buyer";

type Props = {
  value: IyzicoBuyerInput;
  onChange: (value: IyzicoBuyerInput) => void;
  disabled?: boolean;
};

const inputClass =
  "min-h-11 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3 text-sm font-semibold text-[var(--ts-text)] outline-none transition placeholder:text-[var(--ts-muted)] focus:border-[var(--ts-brand)] focus:ring-2 focus:ring-[var(--ts-brand)]/15 disabled:cursor-not-allowed disabled:opacity-60";

export function IyzicoBuyerForm({ value, onChange, disabled = false }: Props) {
  const setField = (field: keyof IyzicoBuyerInput, nextValue: string) => {
    onChange({ ...value, [field]: nextValue });
  };

  return (
    <div className="rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 sm:p-5">
      <h3 className="text-[15px] font-extrabold text-[var(--ts-text)]">
        Fatura bilgileri
      </h3>
      <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
        Bu bilgiler güvenli ödeme ve faturalandırma işlemi için gereklidir.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Ad" htmlFor="iyzico-name">
          <input id="iyzico-name" className={inputClass} value={value.name} onChange={(event) => setField("name", event.target.value)} autoComplete="given-name" maxLength={80} disabled={disabled} required />
        </Field>
        <Field label="Soyad" htmlFor="iyzico-surname">
          <input id="iyzico-surname" className={inputClass} value={value.surname} onChange={(event) => setField("surname", event.target.value)} autoComplete="family-name" maxLength={80} disabled={disabled} required />
        </Field>
        <Field label="Cep telefonu" htmlFor="iyzico-phone">
          <input id="iyzico-phone" className={inputClass} value={value.gsmNumber} onChange={(event) => setField("gsmNumber", event.target.value)} placeholder="05xx xxx xx xx" inputMode="tel" autoComplete="tel" maxLength={20} disabled={disabled} required />
        </Field>
        <Field label="Kimlik veya pasaport numarası" htmlFor="iyzico-identity">
          <input id="iyzico-identity" className={inputClass} value={value.identityNumber} onChange={(event) => setField("identityNumber", event.target.value)} autoComplete="off" maxLength={64} disabled={disabled} required />
        </Field>
        <Field label="İl" htmlFor="iyzico-city">
          <input id="iyzico-city" className={inputClass} value={value.city} onChange={(event) => setField("city", event.target.value)} autoComplete="address-level2" maxLength={80} disabled={disabled} required />
        </Field>
        <Field label="Adres" htmlFor="iyzico-address">
          <input id="iyzico-address" className={inputClass} value={value.address} onChange={(event) => setField("address", event.target.value)} autoComplete="street-address" maxLength={250} disabled={disabled} required />
        </Field>
      </div>
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block">
      <span className="mb-1.5 block text-[12px] font-bold text-[var(--ts-text-secondary)]">{label}</span>
      {children}
    </label>
  );
}
