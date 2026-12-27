/* =========================================================================
 * blocks.js — 12 konu grubu + iki kapılı mühür (mastery learning)
 *
 * BİLİMSEL TEMEL:
 *  - Mastery learning (Bloom 1968): bir birim ≥%85 başarıyla geçilmeden
 *    ilerlenmez → kalıcılık belirgin artar.
 *  - İki kapı: (1) blok sınavı (kullanıcının dil modunda), (2) İNGİLİZCE
 *    MÜHRÜ (salt İngilizce). Gerekçe: kodlama-geri getirme uyumu /
 *    transfer-appropriate processing — gerçek sınav İngilizce ve sözlüdür;
 *    anadil desteğiyle geçmek yeterli sayılmaz.
 *  - Blok sınavı her seferinde KARIŞIK sırada (sıra ezberini önler).
 *  - Kümülatif karma quiz (interleaving, Rohrer & Taylor 2007): yeni blok
 *    açıldıkça önceki bloklardan karışık tekrar.
 *  - Successive relearning (Rawson & Dunlosky 2011): bir soru ancak FARKLI
 *    İKİ GÜNDE İngilizce modda doğru cevaplanınca "ustalaşmış" sayılır.
 *
 * Durum makinesi: locked → learning → test_passed → sealed
 *
 * Aralık 2026: konu sırası ÖNERİDİR, kilit değildir (TOPIC_LOCK = false).
 * "Biliyorsun" ölçüsü artık 3 ayrı gün (srs.js).
 * ========================================================================= */
"use strict";

const BLOCKS = [
  { id: 1, name: "Bağımsızlık", icon: "🗽", free: true,
    desc: "Vergiler ağırdı, koloniler savaştı; Jefferson bildirgeyi yazdı: 4 Temmuz 1776, 13 koloni, bayrakta 13 çizgi.",
    ids: [73, 77, 76, 80, 78, 79, 125, 9, 8, 11, 10, 81, 121] },
  { id: 2, name: "Kurucu İsimler", icon: "🎩", free: true,
    desc: "Washington, Jefferson, Madison, Hamilton, Franklin: her birinin bir işini söylemen yeter.",
    ids: [86, 87, 88, 89, 85] },
  { id: 3, name: "Anayasa", icon: "📜", free: true,
    desc: "1787'de yazıldı, en üstün yasa oldu. Sonradan 27 ek aldı; Bill of Rights hakları korur.",
    ids: [82, 2, 4, 3, 14, 83, 84, 5, 7, 6, 60, 13] },
  { id: 4, name: "Üç Güç ve Eyaletler", icon: "🏛️",
    desc: "Güç tek elde toplanmasın diye üçe bölündü; bazı yetkiler federal hükümetin, bazıları eyaletlerin.",
    ids: [1, 15, 16, 58, 59, 61, 62, 12] },
  { id: 5, name: "Kongre", icon: "🗳️",
    desc: "Yasaları yazar. Senato: 100 kişi, 6 yıl, eyaleti temsil eder. Temsilciler Meclisi: 435 kişi, 2 yıl, bölgeyi temsil eder.",
    ids: [18, 19, 20, 21, 27, 28, 22, 31, 32, 23, 24, 25, 33, 34, 26, 35, 29, 30] },
  { id: 6, name: "Başkan", icon: "⭐",
    desc: "4 yıl, en çok iki dönem. Yasaları imzalar ya da veto eder, orduya komuta eder.",
    ids: [17, 38, 39, 36, 37, 40, 43, 44, 42, 45, 41, 46, 47, 48, 49] },
  { id: 7, name: "Mahkemeler", icon: "⚖️",
    desc: "En üstte Supreme Court: 9 koltuk, karar için 5 yargıç, ömür boyu görev.",
    ids: [50, 51, 52, 53, 54, 55, 56, 57] },
  { id: 8, name: "Haklar ve Görevler", icon: "🙋",
    desc: "Herkesin hakları (speech burada), vatandaşın görevleri: oy, vergi, yemin.",
    ids: [65, 64, 63, 68, 67, 66, 69, 70, 71, 72] },
  { id: 9, name: "Kölelik ve İç Savaş", icon: "🕊️",
    desc: "Afrikalılar köle olarak satıldı; Kuzey ile Güney savaştı; Lincoln köleleri özgürleştirdi.",
    ids: [90, 91, 75, 92, 93, 94, 95, 96, 97, 98] },
  { id: 10, name: "Hak Mücadelesi", icon: "✊",
    desc: "Susan B. Anthony kadın hakları için, Martin Luther King Jr. ırk eşitliği için mücadele etti.",
    ids: [99, 102, 112, 113] },
  { id: 11, name: "Savaşlar ve 1900'ler", icon: "🌐",
    desc: "İki dünya savaşı, Büyük Buhran, komünizme karşı Soğuk Savaş, Körfez Savaşı, 11 Eylül.",
    ids: [100, 101, 103, 104, 105, 106, 107, 108, 109, 110, 111, 114, 115, 116] },
  { id: 12, name: "Semboller, Bayramlar, Halk", icon: "🎆",
    desc: "Başkent, bayrak, marş, bayramlar; Amerika'nın ilk halkı ve buluşları.",
    ids: [119, 120, 122, 123, 124, 126, 127, 128, 74, 117, 118] }
];

/* true olursa konular eskisi gibi sırayla açılır */
const TOPIC_LOCK = false;

/* Ücretsiz planda açık gruplar (ilk üçü: 30 soru, 20'lik mini denemeye yeter) */
const FREE_BLOCKS = BLOCKS.filter(b => b.free);

/* v14 ve öncesinin 7 bloğu. YALNIZ eski ilerlemeyi yeni gruplara taşımak için. */
const BLOCK_SCHEME = 12;
const OLD_BLOCKS_V7 = {
  1: [2, 7, 12, 20, 30, 36, 38, 39, 44, 52, 61, 66, 74, 78, 86, 94, 113, 115, 121, 126],
  2: [1, 3, 4, 5, 6, 8, 9, 10, 11, 13, 14, 15, 16, 37, 60, 63, 82, 97],
  3: [18, 19, 21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35],
  4: [17, 40, 41, 42, 43, 45, 46, 47, 48, 49, 50, 51, 53, 54, 55, 56, 57],
  5: [58, 59, 62, 64, 65, 67, 68, 69, 70, 71, 72, 119, 120, 122, 123, 124, 125, 127, 128],
  6: [73, 75, 76, 77, 79, 80, 81, 83, 84, 85, 87, 88, 89, 90, 91, 92, 93, 95, 96, 99],
  7: [98, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 114, 116, 117, 118]
};

const Blocks = (() => {
  const PASS_RATIO = 0.85;

  function byId(id) { return BLOCKS.find(b => b.id === id) || null; }
  function ofQuestion(qid) { return BLOCKS.find(b => b.ids.includes(qid)) || null; }
  function questions(block) { return block.ids.map(id => QUESTIONS.find(q => q.id === id)); }

  /* ≥%85 için gereken doğru sayısı */
  function passNeed(n) { return Math.ceil(n * PASS_RATIO); }
  function passed(correct, n) { return correct >= passNeed(n); }

  function defaultState(blockId) {
    return { blockId, status: blockId === 1 ? "learning" : "locked",
             bestTest: null, bestSeal: null, sealedAt: null };
  }

  /* --- durum erişimi (DB 'blocks' deposu) --- */
  async function getAllStates() {
    const rows = await DB.getAllBlocks();
    const map = new Map(rows.map(r => [r.blockId, r]));
    for (const b of BLOCKS) {
      if (!map.has(b.id)) map.set(b.id, defaultState(b.id));
      if (!TOPIC_LOCK && map.get(b.id).status === "locked") map.set(b.id, { ...map.get(b.id), status: "learning" });
    }
    return map;
  }

  /* Eski 7 blok durumunu yeni 12 gruba çevirir (saf; selfcheck dener).
   * Mühürlü: grubun bütün soruları eskiden mühürlü bloklardaysa.
   * Açık   : ilk mühürsüz grup, mühürlünün ardından gelen ve eskiden açık bir
   *          bloktan soru taşıyanlar. Eski Blok 1 (karışık ★20) her konuya
   *          dağıldığı için tek başına grup açmaz. Kart ilerlemesi soru
   *          numarasıyla tutulduğundan bundan etkilenmez. */
  function convertOldStates(rows) {
    const pick = (...st) => new Set(rows.filter(r => st.includes(r.status)).flatMap(r => OLD_BLOCKS_V7[r.blockId] || []));
    const sealed = pick("sealed"), passedIds = pick("sealed", "test_passed");
    const open = new Set(rows.filter(r => r.blockId > 1 && r.status !== "locked").flatMap(r => OLD_BLOCKS_V7[r.blockId] || []));
    const lastSeal = rows.map(r => r.sealedAt).filter(Boolean).sort().pop() || null;
    let prevSealed = true, firstOpen = true;
    return BLOCKS.map(b => {
      const st = { ...defaultState(b.id), status: "locked" };
      if (b.ids.every(id => sealed.has(id))) { st.status = "sealed"; st.sealedAt = lastSeal; }
      else if (b.ids.every(id => passedIds.has(id))) st.status = "test_passed";
      else if (firstOpen || prevSealed || b.ids.some(id => open.has(id))) st.status = "learning";
      if (st.status !== "sealed") firstOpen = false;
      prevSealed = st.status === "sealed";
      return st;
    });
  }

  /* Bir kez çalışır (açılışta ve eski yedek yüklenince). Eski kayıt kv'de
   * saklanır; yarıda kesilirse sonraki açılış oradan devam eder. */
  async function migrate() {
    if (await DB.getKV("blockScheme") === BLOCK_SCHEME) return false;
    let old = await DB.getKV("blocks_v7");
    if (!old) {
      old = await DB.getAllBlocks();
      if (old.length) await DB.setKV("blocks_v7", old);
    }
    if (old.length) {
      await DB.clearBlocks();
      for (const st of convertOldStates(old)) await DB.putBlock(st);
    }
    await DB.setKV("blockScheme", BLOCK_SCHEME);
    return old.length > 0;
  }

  async function getState(blockId) {
    return (await getAllStates()).get(blockId);
  }

  /* Sınav sonucu işle: mode 'test' (kullanıcı dil modu) | 'seal' (salt EN).
   * Dönen: güncellenmiş durum + ne değişti bilgisi. */
  async function recordResult(blockId, mode, correct, total) {
    const states = await getAllStates();
    const st = { ...states.get(blockId) };
    const ok = passed(correct, total);
    const rec = { score: correct, total, date: new Date().toISOString(), passed: ok };
    let unlockedNext = false, sealedNow = false;

    if (mode === "seal") {
      if (!st.bestSeal || correct > st.bestSeal.score) st.bestSeal = rec;
      if (ok && st.status !== "sealed") {
        st.status = "sealed";
        st.sealedAt = rec.date;
        sealedNow = true;
      }
    } else {
      if (!st.bestTest || correct > st.bestTest.score) st.bestTest = rec;
      if (ok && st.status === "learning") st.status = "test_passed";
    }
    await DB.putBlock(st);

    /* Mühürlenince sonraki blok açılır */
    if (sealedNow) {
      const next = states.get(blockId + 1);
      if (next && next.status === "locked") {
        const n2 = { ...next, status: "learning" };
        await DB.putBlock(n2);
        unlockedNext = true;
      }
    }
    return { state: st, passed: ok, sealedNow, unlockedNext };
  }

  /* EN-only modda blok sınavı geçilirse iki kapı tek seferde kapanır:
   * test kaydı + mühür kaydı birlikte işlenir. */
  async function recordEnModeResult(blockId, correct, total) {
    await recordResult(blockId, "test", correct, total);
    return recordResult(blockId, "seal", correct, total);
  }

  /* Aktif blok: sıradaki mühürlenmemiş, kilidi açık blok */
  async function current() {
    const states = await getAllStates();
    for (const b of BLOCKS) {
      const st = states.get(b.id);
      if (st.status !== "sealed" && st.status !== "locked") return b;
    }
    return null; // hepsi mühürlü
  }

  /* Karma quiz havuzu: mühürlenmiş blokların soruları (zayıflık ağırlıklı örnekleme çağıran yapar) */
  async function sealedQuestionIds() {
    const states = await getAllStates();
    return BLOCKS.filter(b => states.get(b.id).status === "sealed").flatMap(b => b.ids);
  }

  /* Blok içi ustalık özeti (successive relearning: 2 farklı gün EN doğru) */
  function masteryOf(block, cardsMap) {
    let mastered = 0, seen = 0;
    for (const id of block.ids) {
      const c = cardsMap.get(id);
      if (c && c.seen > 0) seen++;
      if (c && SRS.isMastered(c)) mastered++;
    }
    return { mastered, seen, total: block.ids.length };
  }

  return { convertOldStates, migrate, byId, ofQuestion, questions, passNeed, passed, defaultState,
           getAllStates, getState, recordResult, recordEnModeResult,
           current, sealedQuestionIds, masteryOf, PASS_RATIO };
})();
