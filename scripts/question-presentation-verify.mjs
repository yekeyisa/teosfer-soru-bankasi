import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";

const moduleUrl = pathToFileURL(path.resolve("lib/questions/presentation.ts")).href;
const { parseQuestionPresentation } = await import(moduleUrl);

const cases = [
  {
    name: "preserves final III premise and separates prompt",
    text: `Fıkıh akademisyeni Ahmet Bey şu öncülleri özetlemiştir: I. Mâlikî mezhebinde temizlik araçlarından aciz kişinin namaz mükellefiyeti düşer. II. Şâfiî ve Hanefî mezheplerine göre kişi namazını kılar ve sonra kaza eder. III. Hanbelî mezhebine göre kişi farz namazı kılar ve sonradan kaza etmesine gerek kalmaz. Bu fıkhî değerlendirmelerden hangileri akademik kaynaklardaki mezhep görüşleriyle doğru şekilde örtüşmektedir?`,
    options: { A: "Yalnız I", B: "Yalnız II", C: "I ve II", D: "II ve III", E: "I, II ve III" },
    assert(result) {
      assert.deepEqual(result.premises.map((item) => item.numeral), ["I", "II", "III"]);
      assert.match(result.premises[2].text, /^Hanbelî mezhebine göre/);
      assert.match(result.prompt ?? "", /^Bu fıkhî değerlendirmelerden/);
      assert.deepEqual(result.diagnostics.missingReferencedPremises, []);
    },
  },
  {
    name: "treats accidentally numbered V question as prompt",
    text: `Kur'an tarihiyle ilgili olarak: I. Tahmîs işaretleme geleneğidir. II. Secâvendî rumuzları vakıf yerlerini gösterir. III. İlk mushaflarda harfler noktasız bırakılmıştır. IV. Sure başlarına bazı bilgiler sonradan eklenmiştir. V. Vahiy Kitabı metinlerinden kaç tanesi doğrudan Yeni Ahit kutsal yazı kanonunun içerisinde yer almaktadır?`,
    options: { A: "1", B: "2", C: "3", D: "4", E: "5" },
    assert(result) {
      assert.deepEqual(result.premises.map((item) => item.numeral), ["I", "II", "III", "IV"]);
      assert.match(result.prompt ?? "", /^Vahiy Kitabı metinlerinden kaç tanesi/);
    },
  },
  {
    name: "keeps Roman category references inside prompt",
    text: `Doğu Hristiyanlığı kiliseleri üç kategoriye ayrılır: I. Kalkedoniyen kiliseler birinci gruptur. II. Kadıköy Öncesi Monofizit kiliseler ikinci gruptur. III. Efes Öncesi kiliseler üçüncü gruptur. Buna göre, aşağıda verilen kiliselerden hangisi III. kategoride yer alırken, diğer dördü II. kategori içerisinde temsil edilmektedir?`,
    options: { A: "İskenderiye Kıpti Kilisesi", B: "Ermeni Gregoryen Kilisesi", C: "Asur Doğu Kilisesi", D: "Antakya Süryani Kadim Kilisesi", E: "Malankara Hint Ortodoks Kilisesi" },
    assert(result) {
      assert.deepEqual(result.premises.map((item) => item.numeral), ["I", "II", "III"]);
      assert.match(result.prompt ?? "", /III\. kategoride/);
      assert.match(result.prompt ?? "", /II\. kategori/);
    },
  },
  {
    name: "splits paragraph question without premises",
    text: `Yahudilikte sünnet ahdin bedendeki işareti olarak değerlendirilir. Hristiyanlıkta ise biyolojik işaret yerine ruhani aidiyet vurgulanır. Bu parçada sözü edilen manevi ikame olarak kurumsallaşan sakrament aşağıdakilerden hangisidir?`,
    options: { A: "Vaftiz", B: "Evharistiya", C: "Konfirmasyon", D: "Tövbe", E: "Ruhbanlık" },
    assert(result) {
      assert.equal(result.premises.length, 0);
      assert.equal(result.intro.length > 0, true);
      assert.match(result.prompt ?? "", /^Bu parçada/);
    },
  },
  {
    name: "reports true source inconsistency instead of inventing premise",
    text: `I. Birinci öncül. II. İkinci öncül. Bu değerlendirmelerden hangileri doğrudur?`,
    options: { A: "Yalnız I", B: "Yalnız II", C: "I ve III", D: "II ve III", E: "I, II ve III" },
    assert(result) {
      assert.deepEqual(result.premises.map((item) => item.numeral), ["I", "II"]);
      assert.deepEqual(result.diagnostics.missingReferencedPremises, ["III"]);
    },
  },
];

for (const testCase of cases) {
  const result = parseQuestionPresentation(testCase.text, testCase.options);
  testCase.assert(result);
  console.log(`PASS  ${testCase.name}`);
}

console.log(`\n${cases.length}/${cases.length} question presentation checks passed.`);
