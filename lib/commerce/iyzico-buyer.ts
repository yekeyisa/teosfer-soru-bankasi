export type IyzicoBuyerInput = {
  name: string;
  surname: string;
  gsmNumber: string;
  identityNumber: string;
  city: string;
  address: string;
};

export const EMPTY_IYZICO_BUYER_INPUT: IyzicoBuyerInput = {
  name: "",
  surname: "",
  gsmNumber: "",
  identityNumber: "",
  city: "",
  address: "",
};

type ParseResult =
  | { ok: true; data: IyzicoBuyerInput }
  | { ok: false; error: string };

function cleanText(value: unknown, maxLength: number) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

function normalizeTurkishMobile(value: unknown) {
  const raw = String(value ?? "").trim();
  const digits = raw.replace(/\D/g, "");

  let national = digits;
  if (national.startsWith("0090")) national = national.slice(4);
  else if (national.startsWith("90")) national = national.slice(2);
  else if (national.startsWith("0")) national = national.slice(1);

  if (!/^5\d{9}$/.test(national)) return null;
  return `+90${national}`;
}

export function isIyzicoBuyerInputComplete(value: IyzicoBuyerInput) {
  return Object.values(value).every((entry) => entry.trim().length > 0);
}

export function parseIyzicoBuyerInput(value: unknown): ParseResult {
  if (!value || typeof value !== "object") {
    return { ok: false, error: "Ödeme için fatura bilgilerini doldurun." };
  }

  const input = value as Partial<IyzicoBuyerInput>;
  const name = cleanText(input.name, 80);
  const surname = cleanText(input.surname, 80);
  const city = cleanText(input.city, 80);
  const address = cleanText(input.address, 250);
  const identityNumber = String(input.identityNumber ?? "").trim();
  const gsmNumber = normalizeTurkishMobile(input.gsmNumber);

  if (!name || !surname) {
    return { ok: false, error: "Ödeme için ad ve soyad bilgisi gereklidir." };
  }
  if (!gsmNumber) {
    return { ok: false, error: "Geçerli bir Türkiye cep telefonu numarası girin." };
  }
  if (!/^[A-Za-z0-9]{5,64}$/.test(identityNumber)) {
    return {
      ok: false,
      error: "T.C. kimlik veya yabancı kimlik/pasaport numarası geçersiz.",
    };
  }
  if (city.length < 2) {
    return { ok: false, error: "Geçerli bir şehir bilgisi girin." };
  }
  if (address.length < 5) {
    return { ok: false, error: "Geçerli bir fatura adresi girin." };
  }

  return {
    ok: true,
    data: { name, surname, gsmNumber, identityNumber, city, address },
  };
}
