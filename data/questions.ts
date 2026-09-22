export interface Question {
  id: number;
  category: string;
  subCategory: string;
  question: string;
  options: Record<string, string>;
  correct: string;
  explanation: string;
  isFree?: boolean;
  examTypes?: string[];
}

export const questionsData: Question[] = [
  {
    id: 1,
    category: "dinler-tarihi",
    subCategory: "yahudilik",
    examTypes: ["DHBT", "DKAB", "MBSTS"],
    isFree: true,
    question: "Yahudi dinî literatürü ve Kur'ân-ı Kerîm'deki veriler ışığında Hz. Yakup ile ilgili aşağıda verilen bilgilerden hangisi yanlıştır?",
    options: {
      A: "Hz. İbrahim ve Hz. İshak ile birlikte, Yahudi tarihinin etnik kökenini oluşturan üç büyük 'İbrânî atası'ndan biridir.",
      B: "Tanah'taki anlatıya göre, bir gece 'Tanrı adamı' ile sabaha kadar güreşmesi sonucunda kendisine 'Tanrı ile uğraşan / Tanrı ile güçlü olan' manasına gelen 'İsrail' lakabı verilmiştir.",
      C: "Hz. Yusuf dahil on iki oğlu, kutsal metinlerde bu peygamberin lakabına atfen tarih boyunca 'İsrailoğulları' (Benî İsrâil) olarak anılacak olan kabilelerin temelini oluşturmuştur.",
      D: "Kur'ân-ı Kerîm'de hem ismiyle zikredilen hem de 'İsrail' terimiyle bizzat kendisinin kastedildiği belirtilen bir peygamberdir.",
      E: "Yahudi dinî sisteminin ve hukukunun (Halaha) temeli olan Tevrat, Sina Dağı'nda bir ahit eşliğinde kendisine indirilmiş olan kutsal kitaptır."
    },
    correct: "E",
    explanation: "Tevrat ve Vahiy: Yahudi inancına göre Tevrat (Tora), Hz. Yakup'a değil; yüzyıllar sonra İsrâiloğulları'nı Mısır'dan çıkaran Hz. Musa'ya Sina Dağı'nda vahyedilmiştir. Hz. Yakup ise 'Atalar Dönemi' peygamberidir ve Tevrat öncesi dönemde yaşamıştır.\n\nİsrail Lakabı: 'İsrail' terimi, etimolojik olarak 'Tanrı ile uğraşan/güreşen' anlamında bizzat Hz. Yakub'un lakabıdır.\n\nİslami Literatür: Kur'an-ı Kerim'de de Hz. Yakup'un 'İsrail' lakabıyla anıldığı (Âl-i İmrân 3/93; Meryem 19/58) ve onun Hz. Yusuf'un babası olduğu açıkça belirtilir."
  },
  {
    id: 2,
    category: "dinler-tarihi",
    subCategory: "yahudilik",
    examTypes: ["DHBT", "DKAB", "MBSTS"],
    isFree: true,
    question: "Yahudi kutsal metinler koleksiyonu Tanah'ın üçüncü ana bölümü olan Ketuvim (Yazılar) içerisinde yer alan; lirik bir üslupla kaleme alınmış münâcâtlar, Tanrı'ya hamd, şükür ve yakarışlardan oluşan literatür, İslâmî gelenekte bizzat bir peygambere vahyedilen müstakil bir kitap olarak kabul edilir. Yahudi geleneğinde 'kralların en büyüğü', İslam geleneğinde ise kendisine kitap verildiği zikredilen bir 'melik-peygamber' olarak nitelendirilen Hz. Davud’a nispet edilen ve dinî hükümler (ahkâm) içermek yerine daha çok hikmetli sözler ile yakarışlara odaklanan bu bölüm aşağıdakilerden hangisidir?",
    options: {
      A: "Tekvin (Bereşit)",
      B: "Tesniye (Devarim)",
      C: "Mezmurlar (Tehillim)",
      D: "Mişna",
      E: "Gemara"
    },
    correct: "C",
    explanation: "Tanah İçindeki Yeri: Yahudi kutsal kitabı Tanah; Tora (Tevrat), Neviim (Peygamberler) ve Ketuvim (Yazılar) olmak üzere üç ana bölümden oluşur. Mezmurlar, Ketuvim bölümünün en önemli kısımlarından biridir.\n\nİçerik ve Mahiyet: İslam literatüründe Zebur olarak bilinen Mezmurlar, Hz. Davud’a nispet edilen ilahiler ve dualardan meydana gelir."
  },
  {
    id: 3,
    category: "dinler-tarihi",
    subCategory: "yahudilik",
    examTypes: ["DHBT", "DKAB", "MBSTS"],
    isFree: false,
    question: "Yahudi dinî geleneğinde ilahî vahyin somutlaşmış hali kabul edilen ve 'Yazılı Tevrat' (Tora şebikhtav) olarak tanımlanan literatür; kanunlar, peygamberlerin tebliğleri ve edebî-felsefî yazılar hiyerarşisinden oluşur. İslâm kaynaklarında çoğunlukla bütünü ifade edecek şekilde genel bir isimlendirmeyle (Tevrat) anılan; ancak Yahudi geleneğinde bünyesindeki üç ana bölümün (Tora, Neviim, Ketuvim) baş harflerinden mülhem bir kısaltmayla ifade edilen bu en kapsamlı yazılı koleksiyon aşağıdakilerden hangisidir?",
    options: {
      A: "Talmud",
      B: "Mişna",
      C: "Tanah",
      D: "Gemara",
      E: "Midraş"
    },
    correct: "C",
    explanation: "Tanah'ın Yapısı ve İsmi: Yahudi kutsal kitabı olan Tanah, ismini Tora (Yasalar/Beş Kitap), Neviim (Peygamberler) ve Ketuvim (Yazılar) bölümlerinin İbranice baş harflerinin birleşmesinden alan suni bir kelimedir. Toplam 24 kitaptan oluşan bu külliyat, Yahudiliğin en temel yazılı otoritesidir."
  },
  {
    id: 4,
    category: "dinler-tarihi",
    subCategory: "yahudilik",
    examTypes: ["DHBT", "DKAB", "MBSTS"],
    isFree: false,
    question: "Yahudi düşünce tarihinde “Mûsâ’dan Mûsâ’ya kadar onun gibisi gelmedi” sözüyle onurlandırılan; Endülüs’te doğup Mısır’da Eyyûbî sarayında Selâhaddîn-i Eyyûbî’nin özel tabipliğini ve yahudi cemaati liderliğini yapmış olan ünlü hekim ve filozof hakkında şu bilgiler verilmiştir:\n\n• Felsefî Çizgisi: İslâm filozofları Fârâbî ve İbn Sînâ’nın etkisinde kalarak Yahudi teolojisini Aristotelesçi bir mantıkla yeniden yorumlamış ve akıl ile imanı uzlaştırmaya çalışmıştır.\n• İnanç Esasları: Yahudilikte bağlayıcı tek bir amentü olmamasından hareketle, bugün modern yahudi dua kitaplarına kadar giren on üç maddelik inanç esaslarını (On Üç İman Esası) sistemleştirmiştir.\n• Başlıca Eseri: Din ile felsefe arasında tereddütte kalan entelektüellere yol göstermek amacıyla kaleme aldığı ve İslâmî literatürde Delâletü’l-Hâirîn (Şaşkınların Kılavuzu) adıyla bilinen şaheseriyle tanınır.\n\nYukarıda özellikleri paylaşılan bilgin aşağıdakilerden hangisidir?",
    options: {
      A: "Ezra",
      B: "Saadia Gaon (Feyyûmî)",
      C: "Musa b. Meymûn (Maimonides)",
      D: "Baruch Spinoza",
      E: "Yehuda Halevi"
    },
    correct: "C",
    explanation: "Yaşamı ve Kimliği: 1135 yılında Kurtuba’da doğan İbn Meymûn, İslâmî kültür ortamında yetişmiş ve eserlerinin çoğunu Arapça kaleme almıştır. Yahudi literatüründe ismi Rambam kısaltmasıyla anılır."
  },
  {
    id: 5,
    category: "dinler-tarihi",
    subCategory: "yahudilik",
    examTypes: ["DHBT", "DKAB", "MBSTS"],
    isFree: false,
    question: "Yahudilikte 'On Günlük Tövbe Dönemi'nin (Yamim Noraim) son günü olan; mutlak oruç, dua ve günahlardan arınma günü kabul edilen, Tanah'ta 'Şabatlar Şabatı' olarak nitelendirilen en kutsal bayram aşağıdakilerden hangisidir?",
    options: {
      A: "Roş Haşana",
      B: "Yom Kippur (Kefaret Günü)",
      C: "Pesah (Fısıh)",
      D: "Şavuot (Haftalar Bayramı)",
      E: "Sukot (Çardaklar Bayramı)"
    },
    correct: "B",
    explanation: "Yom Kippur (Kefaret Günü): Yahudi takviminin en kutsal günüdür. Roş Haşana (Yeni Yıl) ile başlayan tövbe günlerinin 10. gününde kutlanır. Yaklaşık 25 saat boyunca tam bir oruç tutulur, dünyevi işlerden tamamen el çekilir ve Tanrı'dan af dilenir.\n\nDiğer Bayramlar: Roş Haşana Yahudi yeni yılıdır. Pesah Mısır'dan çıkışı, Şavuot Tevrat'ın verilişini, Sukot ise çöldeki barınmayı simgeleyen üç hac bayramıdır (Şaloş Regalim)."
  },
  {
    id: 6,
    category: "dinler-tarihi",
    subCategory: "yahudilik",
    examTypes: ["DHBT", "DKAB", "MBSTS"],
    isFree: false,
    question: "Yahudi kutsal kitabı Tora’nın Çıkış (Şemot) bölümünde mimari detayları, boyutları ve yapım aşamaları ilahî bir talimat olarak ayrıntılı şekilde betimlenen; İsrailoğulları’nın Mısır’dan çıkışından sonra Kenan topraklarına yerleşene kadar geçen çöl hayatı süresince kullandıkları, içerisinde On Emir levhalarının bulunduğu Ahit Sandığı'nı barındıran taşınabilir nitelikteki kutsal mekân aşağıdakilerden hangisidir?",
    options: {
      A: "Bet ha-Mikdaş",
      B: "Mişkan (Toplanma Çadırı)",
      C: "Sinagog",
      D: "Süleyman Mabedi",
      E: "Ağlama Duvarı"
    },
    correct: "B",
    explanation: "Tanımı ve Önemi: Hz. Musa döneminde çölde inşa edilen ve 'taşınabilir sade mâbed' niteliği taşıyan bu yapıya İbranice Mişkan veya Ohel Mo'ed denir. Kalıcı Kudüs Mabedi yapılana kadar Tanrı'nın hazır bulunuşunun simgesi olmuştur."
  },
  {
    id: 7,
    category: "dinler-tarihi",
    subCategory: "yahudilik",
    examTypes: ["DHBT", "DKAB", "MBSTS"],
    isFree: false,
    question: "Yahudi dinî geleneğinde ilahî iradenin anlaşılması ve yaşanması amacıyla asırlar boyu zengin bir literatür teşekkül etmiştir. Bu literatürde yer alan temel kavramlar ve açıklamalarıyla ilgili aşağıda yapılan eşleştirmelerden hangisi yanlıştır?",
    options: {
      A: "Tanah: İsmini Tora, Neviim ve Ketuvim bölümlerinin baş harflerinden alan, Yahudiliğin temel yazılı otoritesi olan 24 kitaplık kutsal metinler koleksiyonudur.",
      B: "Mişna: 'Tannaim' adı verilen din âlimlerince sistemleştirilen ve Hz. Musa’dan itibaren şifahen aktarılan dinî-hukukî geleneklerin (Sözlü Tevrat) yazıya geçirilmiş ilk temel metnidir.",
      C: "Gemara: Yazıya geçirilen sözlü hukukun (Mişna) daha iyi anlaşılması için 'Amoraim' denilen nesil tarafından hazırlanan; hukukî, felsefî ve tarihî tartışmaları içeren geniş kapsamlı şerhlerdir.",
      D: "Talmud: Yahudi sözlü geleneğinin iki ana omurgası olan Mişna ve Gemara metinlerinin birleşmesiyle oluşan devasa külliyattır.",
      E: "Mezmurlar (Tehillim): Yahudi kutsal kitap koleksiyonu (Tanah) dışında kalan, sinagog ibadetlerinden bağımsız olarak sadece bireysel duaları ve toplumsal normları içeren şifahî (sözlü) hukuk kurallarıdır."
    },
    correct: "E",
    explanation: "Mezmurlar'ın Yeri: Mezmurlar (Tehillim), Tanah koleksiyonunun dışında değildir; aksine Tanah'ın üçüncü ana bölümü olan Ketuvim (Yazılar) içerisinde yer alır ve sinagog ibadetlerinin ayrılmaz bir parçasıdır."
  }
];

// Uyumluluk için alternatif exportlar
export const questions = questionsData;
export const sampleQuestions = questionsData;