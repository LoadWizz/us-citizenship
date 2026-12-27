/* =========================================================================
 * interview-data.js — Mülakat hazırlığı: memur akışı, small talk,
 * yemin soruları, N-400 gözden geçirme hatırlatmaları.
 * critical: true => "kritik an" (make-or-break) işareti
 * ========================================================================= */
"use strict";

/* Mülakatın baştan sona akışı — memurun izlediği sıra */
const INTERVIEW_FLOW = [
  {
    step: 1, title: "Karşılama ve kısa sohbet", critical: true,
    en: "\"Good morning! How are you today? Did you have any trouble finding the office?\"",
    tr: "Memur seni bekleme salonundan alır ve yürürken sohbet eder. DİKKAT: İngilizcen bu sohbetten başlayarak dinleniyor olabilir. Rahat, kısa ve doğal cevaplar ver: \"I'm fine, thank you. No, it was easy to find.\"",
    tips: ["Gülümse, göz teması kur.", "\"Fine, thank you. And you?\" gibi kısa kalıplar yeterli.", "Anlamadıysan: \"Could you please repeat that?\" demek sorun değil — hiç cevap vermemek sorundur."]
  },
  {
    step: 2, title: "Doğruluk Yemini", critical: true,
    en: "\"Do you swear or affirm that the statements you will give today will be the truth, the whole truth, and nothing but the truth?\"",
    tr: "Ofise girince ayakta, sağ elini kaldırarak doğruyu söyleyeceğine yemin edersin. Cevap tek: \"I do.\" Bundan sonra söylediğin HER ŞEY yeminli ifadedir.",
    tips: ["Cevap: \"I do.\" — bu kadar.", "Bu andan itibaren asla tahmin etme; bilmiyorsan \"I don't remember exactly, but...\" de."]
  },
  {
    step: 3, title: "Kimlik Kontrolü", critical: false,
    en: "\"May I see your green card, passport, and driver's license?\"",
    tr: "Memur kimliğini doğrular. Yanında olması gerekenler: Green Card, tüm pasaportlar (eski/yeni), eyalet kimliği/ehliyet, randevu mektubu.",
    tips: ["Belgeleri düzenli bir dosyada götür.", "Tüm seyahatlerde kullandığın eski pasaportları da götür."]
  },
  {
    step: 4, title: "N-400 Formunun Gözden Geçirilmesi", critical: true,
    en: "\"Have you traveled outside the United States since you filed your application?\" ... \"Have you ever failed to file taxes?\"",
    tr: "Memur, N-400'deki cevaplarını tek tek seninle doğrular — adresler, işler, seyahatler, evlilik, vergiler, sabıka. Formda ne yazdıysan onu bilmen gerekir. Formdan sonra değişen bir şey varsa (yeni seyahat, adres değişikliği) MUTLAKA söyle.",
    tips: ["Başvurundaki N-400'ün bir kopyasını sınavdan önce baştan sona tekrar oku.", "Seyahat tarihlerini listele: son 5 yıldaki tüm ABD dışı seyahatler.", "Vergi beyannamelerini (son 3-5 yıl) yanında götür.", "\"Yes/No\" sorularını dikkatli dinle — 'Have you EVER...' soruları tüm hayatını kapsar."]
  },
  {
    step: 5, title: "İngilizce Okuma Testi", critical: true,
    en: "\"Please read this sentence aloud.\" (örn: \"Who was the first President?\")",
    tr: "En çok 3 cümle gösterilir; birini doğru okuman yeter. Cümleler soru biçimindedir ve resmî kelime listesinden yazılır.",
    tips: ["Yavaş ve net oku — hız puanı yok.", "Bir kelimeyi atlarsan telaşlanma, tekrar oku."]
  },
  {
    step: 6, title: "İngilizce Yazma Testi", critical: true,
    en: "\"Please write this sentence: 'Citizens can vote.'\"",
    tr: "Memur en çok 3 cümle söyler; birini doğru yazman yeter. Anlamı bozmayan küçük imla hataları sayılmaz. Kısaltma yazma: “U.S.” yerine “United States”.",
    tips: ["Dikte pratiği yap (İngilizce sekmesi).", "Büyük harf ve nokta kullan — özensizlik izlenimi verme."]
  },
  {
    step: 7, title: "Vatandaşlık soruları (20 soru)", critical: true,
    en: "\"What is the supreme law of the land?\" ...",
    tr: "2025 kuralları: memur 128 sorudan 20 tanesini sorar, 12 doğru = geçer. Test SÖZLÜdür. 12 doğruda ya da 9 yanlışta test biter.",
    tips: ["Cevabı bilmiyorsan tahmin et — yanlış cevap ile boş cevap aynı sayılır.", "Kısa cevap ver; tek kelime/kalıp yeterli.", "Anlamadıysan: \"Could you repeat the question, please?\""]
  },
  {
    step: 8, title: "Karar ve Sonraki Adımlar", critical: false,
    en: "\"Congratulations, I'm recommending your application for approval.\"",
    tr: "Memur sonda sonucu yazan bir kâğıt verir (Form N-652): onay önerisi, ek belge isteği ya da devam eden inceleme. Onaylanırsa yemin töreni (Oath Ceremony) tarihi bildirilir — vatandaşlık yemin töreninde tamamlanır.",
    tips: ["N-652 kağıdını sakla.", "Yemin törenine kadar green card statün devam eder — yurtdışı seyahatte dikkat."]
  }
];

/* Kısa sohbet. Örnek cevaplar kalıptır; parantezli yeri kendi bilginle doldur. */
const SMALL_TALK = [
  { en: "How are you today?", sample: "I'm fine, thank you. And you?", tr: "Bugün nasılsın?" },
  { en: "How did you get here today?", sample: "I came by car.", tr: "Buraya nasıl geldin?" },
  { en: "Did you have any trouble getting here?", sample: "No, it was easy to find.", tr: "Gelirken zorluk yaşadın mı?" },
  { en: "How is the weather outside?", sample: "It is sunny today.", tr: "Dışarıda hava nasıl?" },
  { en: "Where do you live?", sample: "I live in (your city).", tr: "Nerede yaşıyorsun?" },
  { en: "What do you do for work?", sample: "I work as a (your job).", tr: "Ne iş yapıyorsun?" },
  { en: "How long have you been a permanent resident?", sample: "For about (number) years.", tr: "Ne zamandır green card sahibisin?" },
  { en: "Do you understand why you are here today?", sample: "Yes, for my citizenship interview.", tr: "Bugün neden burada olduğunu biliyor musun?" }
];

/* Yemin soruları: N-400 01/30/26 baskısı, Part 11, 31–37. Cevap önerilmez. */
const OATH_QUESTIONS = [
  {"no": 31, "en": "Do you support the Constitution and form of Government of the United States?", "easy": "Do you believe in and support the U.S. Constitution and the U.S. system of government?", "tr": "ABD Anayasası'nı ve ABD'nin yönetim biçimini destekliyor musunuz?"},
  {"no": 32, "en": "Do you understand the full Oath of Allegiance to the United States (see Part 18. Oath of Allegiance)?", "easy": "Do you know what the whole citizenship promise means?", "tr": "ABD'ye Bağlılık Yemini'nin tamamını anlıyor musunuz (bkz. Part 18)?"},
  {"no": 33, "en": "Are you unable to take the Oath of Allegiance because of a physical or developmental disability or mental impairment? If you answer “Yes,” skip Item Numbers 34. - 37. and see the Legal Guardian, Surrogate, or Designated Representative section in the Instructions.", "easy": "Is there a disability that makes it impossible for you to take the Oath? (Note the word UNable.)", "tr": "Fiziksel veya gelişimsel bir engel ya da zihinsel bir rahatsızlık nedeniyle Bağlılık Yemini'ni edemeyecek durumda mısınız? (Dil notu: soru “able” değil “unable”, yani “yapamaz durumda” diye soruyor.)"},
  {"no": 34, "en": "Are you willing to take the full Oath of Allegiance to the United States?", "easy": "Are you ready to say the whole citizenship promise?", "tr": "ABD'ye Bağlılık Yemini'nin tamamını etmeye razı mısınız?"},
  {"no": 35, "en": "If the law requires it, are you willing to bear arms (carry weapons) on behalf of the United States?", "easy": "If a law says you must, will you carry weapons for the U.S.?", "tr": "Yasa gerektirirse, ABD adına silah taşımaya razı mısınız?"},
  {"no": 36, "en": "If the law requires it, are you willing to perform noncombatant services (do something that does not include fighting in a war) in the U.S. armed forces?", "easy": "If a law says you must, will you do non-fighting work in the U.S. military?", "tr": "Yasa gerektirirse, ABD silahlı kuvvetlerinde muharip olmayan (savaşmayı içermeyen) hizmet yapmaya razı mısınız?"},
  {"no": 37, "en": "If the law requires it, are you willing to perform work of national importance under civilian direction (do non-military work that the U.S. Government says is important to the country)?", "easy": "If a law says you must, will you do important non-military work for the country?", "tr": "Yasa gerektirirse, sivil yönetim altında ulusal önemdeki işleri (ABD hükümetinin ülke için önemli saydığı askerlik dışı işleri) yapmaya razı mısınız?"}
];

/* Yeminde verilen sözler — Soru 67 ile birebir bağlantılı */
const OATH_PROMISES = {
  questionId: 67,
  intro: "Yemin töreninde verilen sözler. Aynı zamanda 67. sorunun cevapları: ikisini söylemen yeter.",
  promises: [
    { en: "Give up loyalty to other countries", tr: "Diğer ülkelere bağlılıktan vazgeçmek" },
    { en: "Defend the (U.S.) Constitution", tr: "ABD Anayasası'nı savunmak" },
    { en: "Obey the laws of the United States", tr: "ABD yasalarına uymak" },
    { en: "Serve in the military (if needed)", tr: "Gerekirse askerlik yapmak" },
    { en: "Serve (help, do important work for) the nation (if needed)", tr: "Gerekirse ulusa hizmet etmek" },
    { en: "Be loyal to the United States", tr: "ABD'ye sadık olmak" }
  ]
};

/* Sınav günü kontrol listesi */
const CHECKLIST = [
  { item: "Randevu mektubu (interview notice)", critical: true },
  { item: "Green Card (Permanent Resident Card)", critical: true },
  { item: "Tüm pasaportlar ve seyahat belgeleri (eski pasaportlar dahil)", critical: true },
  { item: "Eyalet kimliği / ehliyet", critical: true },
  { item: "Son 5 yılın vergi beyannameleri (tax returns / IRS transcript)", critical: false },
  { item: "N-400 kopyası (verdiğin cevapları tekrar okumuş ol)", critical: true },
  { item: "Evlilik cüzdanı / boşanma kararları (durumuna göre)", critical: false },
  { item: "Seyahat tarihleri listesi (son 5 yıl, tüm ABD dışı seyahatler)", critical: false },
  { item: "Varsa: trafik cezası dahil tüm mahkeme/sabıka evrakları", critical: false }
];
