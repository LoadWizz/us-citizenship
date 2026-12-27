/* =========================================================================
 * selfcheck.js — Veri ve mantık bütünlüğü kendini-doğrulama.
 * Başlangıçta çalışır; sonuçlar konsola ve Ayarlar ekranına yazılır.
 * Kapsam: 128 soru, yıldızlı 20, dinamik 8, ipucu benzersizliği, TR paketi,
 * blok bölüşümü, konu sınavı ve deneme eşiği, tekrar düzeni,
 * (yüklüyse) entitlement kapıları.
 * ========================================================================= */
"use strict";

const SelfCheck = (() => {
  const EXPECTED_STARS = [2, 7, 12, 20, 30, 36, 38, 39, 44, 52, 61, 66, 74, 78, 86, 94, 113, 115, 121, 126];
  const EXPECTED_DYN = [23, 29, 30, 38, 39, 57, 61, 62];
  /* TR cevap çevirisi null olabilecek sorular: özel isimler / ayarlardan gelenler */
  const TR_NULL_OK = [23, 29, 30, 38, 39, 57, 61, 62, 78, 81, 83, 99, 117, 123];

  const norm = s => s.toLowerCase()
    .replace(/[‘’']/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/ +/g, " ")
    .trim();

  function run() {
    const results = [];
    const ok = (name, pass, detail = "") => results.push({ name, pass, detail });

    /* ---------- 1) Soru bankası ---------- */
    ok("Soru sayısı = 128", QUESTIONS.length === 128, `bulunan: ${QUESTIONS.length}`);
    const ids = QUESTIONS.map(q => q.id);
    ok("ID'ler benzersiz ve 1-128 sıralı",
       new Set(ids).size === 128 && ids.every((v, i) => v === i + 1));

    const stars = QUESTIONS.filter(q => q.star).map(q => q.id);
    ok("Yıldızlı 20 resmi listeyle birebir",
       stars.length === 20 && stars.every((v, i) => v === EXPECTED_STARS[i]), `[${stars.join(",")}]`);

    const dyn = QUESTIONS.filter(q => q.dyn).map(q => q.id);
    ok("Dinamik soru etiketleri doğru",
       dyn.length === EXPECTED_DYN.length && dyn.every((v, i) => v === EXPECTED_DYN[i]));

    ok("Her sorunun cevabı mevcut",
       QUESTIONS.every(q => q.a.length > 0 || q.pers));
    ok("Türkçe açıklama + kanca tam",
       QUESTIONS.every(q => q.tr && q.hook));

    /* ---------- 2) İpucu (cue) bütünlüğü ----------
     * NOT (6 Tem, ürün kararı): benzersizlik şartı KALDIRILDI — ipucu artık
     * kısa KONU ÇAPASIDIR ve aynı çapa birden çok soruda renklenebilir
     * ("Declaration of Independence" 8/78). Kalan kurallar: var + birebir
     * alt dize + makul uzunluk (çapa cümle olmasın). */
    let cueMissing = [], cueNotSub = [], cueTooLong = [];
    for (const q of QUESTIONS) {
      const cue = CUES[q.id];
      if (!cue) { cueMissing.push(q.id); continue; }
      if (!q.q.includes(cue)) cueNotSub.push(q.id);
      if (cue.split(" ").length > 6) cueTooLong.push(q.id);
    }
    ok("Her soruda ipucu (cue) var", cueMissing.length === 0, cueMissing.join(","));
    ok("İpucu soru metninin birebir parçası", cueNotSub.length === 0, cueNotSub.join(","));
    ok("İpucu kısa konu çapası (≤6 kelime)", cueTooLong.length === 0, cueTooLong.join(","));

    /* ---------- 3) Türkçe dil paketi ---------- */
    let trFail = [];
    for (const q of QUESTIONS) {
      const t = LANG_TR[q.id];
      if (!t || !t.q || !t.q.trim()) { trFail.push(q.id + ":q"); continue; }
      if (!t.cue || !t.q.includes(t.cue)) trFail.push(q.id + ":cue");
      if (t.a === null) {
        if (!TR_NULL_OK.includes(q.id)) trFail.push(q.id + ":null?");
      } else if (!Array.isArray(t.a) || t.a.length !== q.a.length || t.a.some(x => !x || !x.trim())) {
        trFail.push(q.id + ":a");
      }
    }
    ok("TR paketi tam (soru+ipucu+paralel cevaplar)", trFail.length === 0, trFail.slice(0, 8).join(","));

    /* ---------- 3a-ES) İspanyolca dil paketi (yüklüyse — TR ile aynı kurallar) ---------- */
    if (typeof LANG_ES !== "undefined") {
      let esFail = [];
      for (const q of QUESTIONS) {
        const t = LANG_ES[q.id];
        if (!t || !t.q || !t.q.trim()) { esFail.push(q.id + ":q"); continue; }
        if (!t.cue || !t.q.includes(t.cue)) esFail.push(q.id + ":cue");
        if (t.a === null) {
          if (!TR_NULL_OK.includes(q.id)) esFail.push(q.id + ":null?");
        } else if (!Array.isArray(t.a) || t.a.length !== q.a.length || t.a.some(x => !x || !x.trim())) {
          esFail.push(q.id + ":a");
        }
      }
      ok("ES paketi tam (soru+ipucu+paralel cevaplar)", esFail.length === 0, esFail.slice(0, 8).join(","));
    }

    /* ---------- 3b) "En kolay cevap" küratörlüğü ---------- */
    let bestFail = [];
    for (const q of QUESTIONS) {
      const b = BEST_ANSWERS[q.id];
      const multi = q.a.length > 1 && !q.pers;
      if (multi && !b) bestFail.push(q.id + ":eksik");
      if (!multi && b) bestFail.push(q.id + ":gereksiz");
      if (b && (!Array.isArray(b) || b.some(i => !Number.isInteger(i) || i < 0 || i >= q.a.length)))
        bestFail.push(q.id + ":indeks");
      if (b && new Set(b).size !== b.length) bestFail.push(q.id + ":tekrar");
    }
    ok("En kolay cevap seti tam ve geçerli (çok cevaplı 128 alt kümesi)", bestFail.length === 0, bestFail.slice(0, 8).join(","));

    /* ---------- 3c) Kaldıraç katmanı (freq.js) ---------- */
    if (typeof FREQ !== "undefined") {
      let fqFail = [];
      const idSet = new Set(ids);
      for (const c of FREQ.CLUSTERS) {
        if (new Set(c.ids).size !== c.ids.length) fqFail.push(c.key + ":tekrar");
        for (const id of c.ids) {
          if (!idSet.has(id)) { fqFail.push(c.key + ":" + id + ":yok"); continue; }
          if (c.type === "answer") {
            const q = QUESTIONS[id - 1];
            const coreN = norm(c.core);
            if (!q.a.some(ans => norm(ans).includes(coreN))) fqFail.push(c.key + ":" + id + ":cevap-dışı");
          }
          if (!FREQ.noteOf(id)) fqFail.push(c.key + ":" + id + ":not-yok");
        }
      }
      /* Tanıtım sırası: en yüksek öncelik yıldızlı+dinamik (38: başkan) önde olmalı */
      const order = FREQ.orderNew(QUESTIONS);
      const rankHead = FREQ.rankOf(order[0]);
      const rankOkay = order.every((q, i) => i === 0 || FREQ.rankOf(order[i - 1]) >= FREQ.rankOf(q));
      if (!rankOkay || rankHead < FREQ.rankOf(QUESTIONS[37])) fqFail.push("sıralama");
      ok("Kaldıraç kümeleri geçerli (cevap-çekirdeği + not + sıra)", fqFail.length === 0, fqFail.slice(0, 8).join(","));
    }

    /* ---------- 3d) Öğreten diyagramlar (mnemo.js) ---------- */
    if (typeof MNEMO !== "undefined") {
      let mnFail = [];
      const idSet2 = new Set(ids);
      for (const [id, m] of Object.entries(MNEMO.MAP)) {
        if (!idSet2.has(Number(id))) mnFail.push(id + ":yok");
        if (!m.svg || !m.svg.includes("<svg") || !m.svg.includes("aria-label")) mnFail.push(id + ":svg");
      }
      ok("Diyagramlar geçerli (id + svg + erişilebilir etiket)", mnFail.length === 0, mnFail.slice(0, 8).join(","));
    }

    /* ---------- 4) Kategori aralıkları ---------- */
    const catCheck =
      QUESTIONS.slice(0, 15).every(q => q.cat === "GOV_A") &&
      QUESTIONS.slice(15, 62).every(q => q.cat === "GOV_B") &&
      QUESTIONS.slice(62, 72).every(q => q.cat === "GOV_C") &&
      QUESTIONS.slice(72, 89).every(q => q.cat === "HIST_A") &&
      QUESTIONS.slice(89, 99).every(q => q.cat === "HIST_B") &&
      QUESTIONS.slice(99, 118).every(q => q.cat === "HIST_C") &&
      QUESTIONS.slice(118, 124).every(q => q.cat === "SYM") &&
      QUESTIONS.slice(124, 128).every(q => q.cat === "HOL");
    ok("Kategori aralıkları doğru", catCheck);

    /* ---------- 5) Blok bölüşümü ---------- */
    const allBlockIds = BLOCKS.flatMap(b => b.ids);
    const blockSet = new Set(allBlockIds);
    ok("Konular 128 soruyu tam ve çakışmasız bölüyor",
       allBlockIds.length === 128 && blockSet.size === 128 &&
       ids.every(id => blockSet.has(id)),
       `toplam: ${allBlockIds.length}, benzersiz: ${blockSet.size}`);
    ok("Ücretsiz gruplar 20'lik denemeye yeter", FREE_BLOCKS.flatMap(b => b.ids).length >= 20);

    /* eski 7 blok → 12 grup taşıması */
    const oldAll = s => Object.keys(OLD_BLOCKS_V7).map(k => ({ blockId: +k, status: s, sealedAt: "2026-01-01" }));
    const conv = rows => Blocks.convertOldStates(rows).map(s => s.status);
    const onlyFirst = conv([{ blockId: 1, status: "sealed", sealedAt: "2026-01-01" }]);
    ok("Eski ilerleme yeni gruplara taşınıyor",
       conv(oldAll("sealed")).every(s => s === "sealed") &&
       conv(oldAll("learning")).every(s => s === "learning") &&
       onlyFirst[0] === "learning" && onlyFirst.slice(1).every(s => s === "locked"));

    /* ---------- 6) Konu sınavı matematiği (%85, ceil) ---------- */
    const thrOk =
      Blocks.passNeed(20) === 17 && Blocks.passNeed(19) === 17 &&
      Blocks.passNeed(18) === 16 && Blocks.passNeed(17) === 15 &&
      Blocks.passNeed(16) === 14 &&
      Blocks.passed(17, 20) === true && Blocks.passed(16, 20) === false;
    ok("Konu sınavı eşiği doğru (ceil %85)", thrOk);

    /* ---------- 7) Deneme sınavı matematiği (12/20) ---------- */
    ok("Sınav matematiği (12/20 geçer, 11/20 kalır)",
       examPassed(12, 20) === true && examPassed(11, 20) === false && examPassed(20, 20) === true);

    /* ---------- 8) Tekrar düzeni ve "biliyorsun" ölçüsü ---------- */
    let srsOk = true;
    try {
      const t0 = Day.startMs("2026-03-02") + 10 * 3600e3, at = d => Day.startMs(Day.addDays("2026-03-02", d)) + 10 * 3600e3;
      let c = SRS.grade(SRS.newCard(1), true, { spoken: true, now: t0 });
      srsOk = c.interval === 1;
      c = SRS.grade(c, true, { spoken: true, now: at(1) }); srsOk = srsOk && c.interval >= 2 && !SRS.isMastered(c, at(1));
      c = SRS.grade(c, false, { now: at(4) }); srsOk = srsOk && c.stage === 0 && c.enCorrectDays.length === 0;
    } catch (e) { srsOk = false; }
    ok("Tekrar günleri doğru", srsOk);

    /* ---------- 8b) Cevap kuralları ---------- */
    const M = (id, t) => { const q = QUESTIONS[id - 1]; return Speech.matchAnswer([t], q.a, q).match; };
    ok("Her sorunun kendi cevabı kabul ediliyor", QUESTIONS.every(q => !q.a.length || Lang.speakableAnswers(q, {}).length === 0 || Speech.matchAnswer([Lang.speakableAnswers(q, {}).map(Speech.speakable).join(" and ")], q.a, q).match),
      QUESTIONS.filter(q => q.a.length && Lang.speakableAnswers(q, {}).length && !Speech.matchAnswer([Lang.speakableAnswers(q, {}).map(Speech.speakable).join(" and ")], q.a, q).match).map(q => q.id).join(","));
    ok("Boş ve ilgisiz cevap kabul edilmiyor", !QUESTIONS.some(q => M(q.id, "bla bla bla")));
    ok("Her soruda cevap kuralı var", QUESTIONS.every(q => !!ACCEPT[q.id] !== !!q.dyn));

    /* ---------- 8c) Form, eyalet ve okuma verisi ---------- */
    ok("Formda 73 soru, hepsinin anlamı var", N400_QUESTIONS.length === 73 && N400_QUESTIONS.every(q => q.en && q.easy && q.tr));
    ok("50 eyalet tam", STATES.length === 50 && STATES.every(r => r.slice(0, 6).every(Boolean)));
    const outside = (list, vocab) => {
      const words = x => x.toLowerCase().replace(/[?.,/()]/g, " ").split(" ").filter(Boolean);
      const known = new Set(vocab.flatMap(g => g.words.flatMap(words)));
      return [...new Set(list.flatMap(x => words(x.en)).filter(w => !known.has(w)))];
    };
    const badR = outside(READING_SENTENCES, READING_VOCAB), badW = outside(ENGLISH_SENTENCES, WRITING_VOCAB);
    ok("Okuma cümleleri resmî kelime listesinden", badR.length === 0, badR.join(","));
    ok("Yazma cümleleri resmî kelime listesinden", badW.length === 0, badW.join(","));

    /* ---------- 9) Entitlement kapıları (modül yüklüyse) ---------- */
    if (typeof Entitlements !== "undefined") {
      try {
        const gateOk =
          Entitlements.planHas("free", "full_blocks") === false &&
          Entitlements.planHas("free", "ai_coach") === false &&
          Entitlements.planHas("prep", "full_blocks") === true &&
          Entitlements.planHas("prep", "ai_coach") === false &&
          Entitlements.planHas("pro", "full_blocks") === true &&
          Entitlements.planHas("pro", "ai_coach") === true &&
          Entitlements.planHas("lifetime", "ai_coach") === true;
        ok("Entitlement plan kapıları doğru", gateOk);
        const expOk =
          Entitlements.isActive({ plan: "pro", expiresAt: Date.now() + 86400000 }) === true &&
          Entitlements.isActive({ plan: "pro", expiresAt: Date.now() - 8 * 86400000 }) === false &&
          Entitlements.isActive({ plan: "pro", expiresAt: Date.now() - 86400000 }) === true; // 7 gün grace
        ok("Entitlement süre + çevrimdışı grace mantığı", expOk);
      } catch (e) { ok("Entitlement testi", false, e.message); }
    }

    const passed = results.filter(r => r.pass).length;
    const summary = { results, passed, total: results.length, allPass: passed === results.length };

    console.group("%c[US Citizenship] Kendini-doğrulama", "font-weight:bold");
    for (const r of results) console.log(`${r.pass ? "✅" : "❌"} ${r.name}${r.detail ? " — " + r.detail : ""}`);
    console.log(`Sonuç: ${passed}/${results.length}`);
    console.groupEnd();

    return summary;
  }

  /* Deneme sınavı geçme kuralı — tek gerçek kaynak */
  function examPassed(correct, total = 20) {
    return correct >= 12;
  }

  return { run, examPassed };
})();
