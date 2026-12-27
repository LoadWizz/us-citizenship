/* =========================================================================
 * srs.js — Tekrar düzeni: günler SABİT, isteğe göre değil sonuca göre
 *
 *   Doğru  → 1, 3, 7, 14, 30 gün; sonra ayda bir
 *   Yanlış → başa döner, ertesi gün yine sorulur
 *   Görüşme yakınsa ara kısalır: 5 haftadan az kala en çok 10, 1 haftadan az
 *   kala en çok 2 gün. Dayanak: PLAN 3. bölüm (Cepeda 2008); tam sayılar bizim.
 *
 * "Biliyorsun" ölçüsü: 3 AYRI günde, SESLE, İngilizce doğru ve sayılan son iki
 * gün arası en az 7 gün (görüşme yakınsa o günkü en uzun ara kadar).
 * Yanlış cevap bu sayımı sıfırlar.
 *
 * Kart: { id, state:'new'|'learning'|'review', stage 0-5, interval (gün),
 *         due (ms, yerel gün başlangıcı), seen, correct, wrong, lapses,
 *         introduced (ms), enCorrectDays:[gün], hard }
 * ========================================================================= */
"use strict";

const SRS = (() => {
  const GAPS = [1, 3, 7, 14, 30, 30];
  const MATURE_DAYS = 14;
  let interviewDay = null;           // "YYYY-MM-DD" | null

  function setInterview(day) { interviewDay = (day && Day.parse(day)) ? day : null; }
  function maxGap(now = Date.now()) {
    if (!interviewDay) return 30;
    const left = Day.diff(Day.key(now), interviewDay);
    if (left < 0) return 30;
    return left <= 7 ? 2 : left <= 35 ? 10 : 30;
  }

  function newCard(id) {
    return { id, state: "new", stage: 0, interval: 0, due: 0, seen: 0, correct: 0, wrong: 0, lapses: 0, introduced: 0, enCorrectDays: [],
             step: 0, ease: 2.5 };   // son ikisi yalnız v17'ye geri dönülürse gerekir
  }

  function schedule(c, now) {
    const today = Day.key(now);
    let gap = Math.min(GAPS[Math.min(c.stage, GAPS.length - 1)], maxGap(now));
    if (interviewDay) {
      const left = Day.diff(today, interviewDay);
      if (left > 1) gap = Math.min(gap, left - 1);   // görüşmeden önce en az bir kez daha
    }
    c.interval = gap;
    c.due = Day.startMs(Day.addDays(today, gap));
  }

  /* ok: doğru mu. spoken: sesle ve İngilizce mi söylendi. */
  function grade(card, ok, { spoken = false, now = Date.now() } = {}) {
    const c = { ...newCard(card.id), ...card, enCorrectDays: [...(card.enCorrectDays || [])] };
    const wasDue = c.state !== "review" || c.due <= now;
    const today = Day.key(now);
    c.seen++;
    if (!c.introduced) c.introduced = now;
    if (!ok) {
      c.wrong++; c.lapses++; c.stage = 0; c.state = "learning"; c.enCorrectDays = [];
      c.due = Day.startMs(Day.addDays(today, 1)); c.interval = 1; c.lastWrong = today;
      return c;
    }
    c.correct++;
    if (spoken && c.lastWrong !== today && !c.enCorrectDays.includes(today)) c.enCorrectDays.push(today);
    /* günü gelmeden bilinen soru ileri atlamaz: aynı gün 5 kez bilmek 1 aya taşımaz */
    if (!wasDue) return c;
    if (c.lastWrong === today) { c.state = "learning"; return c; }   // aynı gün düzeltildi: yarın yine
    if (c.state === "review") c.stage = Math.min(c.stage + 1, GAPS.length - 1);
    else c.stage = 0;
    c.state = "review";
    schedule(c, now);
    return c;
  }

  /* Kulaklıktaki "zor" düğmesi: yalnız günü yarına çeker */
  function markHard(card, now = Date.now()) {
    const c = { ...card, hard: true };
    const tomorrow = Day.startMs(Day.addDays(Day.key(now), 1));
    if (c.state !== "new" && c.due > tomorrow) { c.due = tomorrow; c.interval = 1; }
    return c;
  }

  /* v17 ve öncesinin SM-2 kartını çevirir. Kaybolan bilgi yok:
   *  - tekrar günü korunur, ama 30 günden uzağa atılmışsa 30 güne çekilir
   *  - "öğrendim" işaretli sorular tekrara döner (en geç 7 gün içinde)
   *  - İngilizce doğru günleri korunur; "biliyorsun" yeni ölçüyle hesaplanır */
  function convertOld(card, now = Date.now()) {
    if (card.stage !== undefined) return card;
    const iv = card.interval || 0;
    const c = { ...newCard(card.id), ...card, enCorrectDays: [...(card.enCorrectDays || [])], learned: false };
    c.stage = iv < 3 ? 0 : iv < 7 ? 1 : iv < 14 ? 2 : iv < 30 ? 3 : 4;
    c.interval = GAPS[c.stage];
    if (c.state !== "new") {
      const limit = Day.startMs(Day.addDays(Day.key(now), card.learned ? 7 : 30));
      c.due = Math.min(Day.start(card.due || now).getTime(), limit);
    }
    return c;
  }

  function isDue(card, now = Date.now()) { return card.state !== "new" && card.due <= now; }

  function isMastered(card, now = Date.now()) {
    const d = (card && card.enCorrectDays) || [];
    if (d.length < 3) return false;
    const need = Math.min(7, maxGap(now));
    const s = [...d].sort();
    for (let i = 2; i < s.length; i++) if (Day.diff(s[i - 1], s[i]) >= need) return true;
    return false;
  }

  /* harita rengi: 0 yeni · 1 zorlanıyor · 2 öğreniliyor · 3 iyi gidiyor · 4 biliyorsun */
  function masteryLevel(card) {
    if (!card || card.state === "new" || !card.seen) return 0;
    if (isMastered(card)) return 4;
    if (card.state === "learning") return 1;
    return card.stage >= 2 ? 3 : 2;
  }

  function weaknessScore(card) {
    if (!card || !card.seen) return 1.0;
    return (card.wrong / card.seen) * 2 + Math.min(1, (card.lapses || 0) * 0.25);
  }

  return { GAPS, MATURE_DAYS, setInterview, maxGap, newCard, grade, markHard, convertOld, isDue, isMastered, masteryLevel, weaknessScore };
})();
