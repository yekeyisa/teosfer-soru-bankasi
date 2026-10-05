// Platform Kredi, Fiyatlandırma ve Paket Ayarları (Merkezi Konfigürasyon)

export interface CreditPackage {
  id: number;
  key: string;
  name: string;
  credits: number;
  bonus: string;
  price: number;
  priceFormatted: string;
  badge: string;
  popular?: boolean;
  description: string;
}

export const CREDIT_CONFIG = {
  // 1. Deneme Başına 1 Yıllık Kilit Açma / Çözüm Kredi Ücretleri
  EXAM_PRICES: {
    DKAB: 80,       // DKAB / AGS Karma Deneme Ücreti
    AGS: 80,        // AGS Genel Deneme Ücreti
    MBSTS: 100,     // MBSTS Karma Deneme Ücreti
    DHBT: 65,       // DHBT Karma Deneme Ücreti
    BRANS: 35,      // 25 Soruluk Branş Denemesi Ücreti
  },

  // 2. 1v1 Canlı Düello Ayarları
  DUELLO: {
    ENTRY_FEE: 10,     // Düelloya giriş ücreti (Kredi)
    WINNER_PRIZE: 18,  // Kazananın alacağı ödül kredi
  },

  // 3. Yeni Üye Başlangıç Hoş Geldin Hediyesi
  INITIAL_USER_CREDITS: 100, // Canlı handle_new_user() ile eşleşen referans; gerçek kredi sunucuda atanır

  // 4. Ödüllü Reklam (Rewarded Ads) Ayarları
  REWARDED_ADS: {
    CREDIT_PER_AD: 5,        // 1 Video izleme karşılığı verilecek kredi
    DAILY_LIMIT: 4,          // Günlük maksimum reklam izleme hakkı
  },

  // 5. Mağaza / İyzico Satış Paketleri (TL Fiyatları ve Krediler)
  // Market, Checkout API ve Callback API ile %100 Eşitlenmiştir
  PACKAGES: [
    {
      id: 1,
      key: "pkg_test",
      name: "Test Paketi",
      credits: 80,
      bonus: "+30 Bonus",
      price: 79,
      priceFormatted: "79.00",
      badge: "HIZLI TEST",
      popular: false,
      description: "Platformu ve sınav modüllerini denemek için en uygun başlangıç paketi.",
    },
    {
      id: 2,
      key: "pkg_basic",
      name: "Temel Paket",
      credits: 230,
      bonus: "+20 Bonus",
      price: 299,
      priceFormatted: "299.00",
      badge: "DÜZENLİ ÇALIŞMA",
      popular: false,
      description: "Haftalık hedeflerle ilerleyip eksiklerini kapatmak isteyen adaylar için.",
    },
    {
      id: 3,
      key: "pkg_growth",
      name: "Gelişim Paketi",
      credits: 424,
      bonus: "+25 Bonus",
      price: 599,
      priceFormatted: "599.00",
      badge: "⭐ EN ÇOK TERCİH EDİLEN",
      popular: true,
      description: "Sınav maratonunda en yüksek başarı oranına sahip ana hazırlık paketi.",
    },
    {
      id: 4,
      key: "pkg_master",
      name: "Master Pro Paket",
      credits: 1500,
      bonus: "+75 Bonus",
      price: 2299,
      priceFormatted: "2299.00",
      badge: "DERECE HEDEFİ",
      popular: false,
      description: "Geniş soru arşivini eksiksiz tüketip derece hedefleyen adaylar için.",
    },
    {
      id: 5,
      key: "pkg_vip_mega",
      name: "6 Aylık VIP Mega Paket",
      credits: 4000,
      bonus: "+700 Bonus",
      price: 3699,
      priceFormatted: "3699.00",
      badge: "VIP DÖNEM PAKETİ",
      popular: false,
      description: "Sınav dönemine kadar tüm branş testleri ve genel denemelerde tam hazırlık seti.",
    },
  ] as CreditPackage[],

  // Yardımcı Arama Fonksiyonları
  getPackageById(id: number | string): CreditPackage | undefined {
    return this.PACKAGES.find((p) => p.id === Number(id) || p.key === String(id));
  },

  getPackageByKey(key: string): CreditPackage | undefined {
    return this.PACKAGES.find((p) => p.key === key);
  }
};