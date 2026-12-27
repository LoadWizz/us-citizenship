/* =========================================================================
 * speech.js — Web Speech API: TTS (memur sesi) + STT (sesli cevap)
 * + göçmen-dostu esnek cevap eşleştirme (v2).
 *
 * EŞLEŞTİRME v2 İLKELERİ (5 Tem 2026 — Erkan geri bildirimi):
 *  - Kullanıcılar göçmen: aksan STT çıktısını bozar. Birebir kelime
 *    eşitliği yerine katmanlı tolerans: kök eşitliği (states=state) →
 *    harf hata payı (Levenshtein; constetution≈constitution).
 *  - Sayılar TEK biçime katlanır: "twenty-seven" = "twenty seven" = "27";
 *    "fourteenth" = "14th". (Eski sürümde S7 sesli cevabı HİÇ kabul
 *    edilmiyordu — kök neden buydu.)
 *  - Alt küme kabulü: "first president" ⊂ "First president of the United
 *    States" → kabul (USCIS memuru da kabul eder). Tek kelimelik cılız
 *    cevaplar ("president") çok-kelimeli hedefte kabul EDİLMEZ.
 *  - Hüküm kademeli: "tam" (temiz eşleşme) / "yakın" (hata payıyla kabul —
 *    UI telaffuz parlatma önerir) / eşleşme yok.
 *  - Yankı koruması eşleşme DENEMESİNDEN SONRA çalışır: cevap sorunun
 *    kelimelerini içeriyorsa (Supreme Court gibi) asla yankı sanılmaz.
 *  - Her hüküm App.logAttempt ile cihazda kaydedilir (zorluk analizi).
 * ========================================================================= */
"use strict";

const Speech = (() => {
  /* ---------- TTS ----------
   * Ses katmanı SOYUTLAMASI: speak() ileride kayıtlı insan sesi dosyalarıyla
   * (ElevenLabs + zaman damgası) değiştirilecek tek giriş noktasıdır.
   * onboundary: kelime sınırı olayı (karaoke); desteklenmeyen cihazlarda
   * hiç ateşlenmez — Karaoke modülü tahmini zamanlamaya düşer. */
  const ttsAvailable = "speechSynthesis" in window;
  const voiceByLang = { en: null, tr: null };

  function pickVoices() {
    if (!ttsAvailable) return;
    const voices = speechSynthesis.getVoices();
    voiceByLang.en =
      voices.find(v => v.lang === "en-US" && /Samantha|Google US|Alex|Aaron/i.test(v.name)) ||
      voices.find(v => v.lang === "en-US") ||
      voices.find(v => v.lang && v.lang.startsWith("en")) || null;
    voiceByLang.tr =
      voices.find(v => v.lang === "tr-TR" && /Yelda|Google/i.test(v.name)) ||
      voices.find(v => v.lang === "tr-TR") ||
      voices.find(v => v.lang && v.lang.startsWith("tr")) || null;
  }
  if (ttsAvailable) {
    pickVoices();
    speechSynthesis.onvoiceschanged = pickVoices;
  }

  function hasVoice(lang) { return !!voiceByLang[lang]; }

  /* Ses için metin: parantez İÇERİĞİ atılır — "Four (4) years" iki kez
   * okunmasın; "(U.S.) Constitution" sadece "Constitution" okunur. */
  function speakable(text) {
    return String(text || "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  }

  function speak(text, { lang = "en", rate = 0.92, onend = null, onboundary = null, raw = false } = {}) {
    if (!ttsAvailable) { if (onend) onend(); return false; }
    /* Anadil sesi yoksa sessizce atla — görsel metin ekranda; zincir bozulmasın */
    if (lang !== "en" && !voiceByLang[lang]) { if (onend) onend(); return false; }
    const spoken = raw ? String(text) : speakable(text);
    if (!spoken) { if (onend) onend(); return false; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(spoken);
    u.lang = lang === "tr" ? "tr-TR" : "en-US";
    if (voiceByLang[lang]) u.voice = voiceByLang[lang];
    u.rate = rate;
    if (onend) u.onend = onend;
    if (onboundary) u.onboundary = onboundary;
    speechSynthesis.speak(u);
    return true;
  }

  /* Sıralı okuma. KURAL: her parçanın text'i KENDİ dilinde olmalı —
   * TR sesiyle İngilizce metin okutmak yasak (çağıran taraf filtreler).
   * Parça kendi rate'ini taşıyabilir (TR normal, EN yavaş). */
  function speakSequence(parts, opts = {}) {
    const list = parts.filter(p => p && p.text);
    const next = (i) => {
      if (i >= list.length) return;
      speak(list[i].text, { lang: list[i].lang, rate: list[i].rate || opts.rate, onend: () => next(i + 1) });
    };
    next(0);
  }

  let stopHook = null;            // kayıtlı ses çalar da birlikte sussun (media.js)
  function onStop(fn) { stopHook = fn; }
  function stopSpeaking() { if (stopHook) stopHook(); if (ttsAvailable) speechSynthesis.cancel(); }
  function isSpeaking() { return ttsAvailable && (speechSynthesis.speaking || speechSynthesis.pending); }

  /* ---------- STT ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const sttAvailable = !!SR;
  let activeRec = null;
  let micBlocked = false;
  let sttFailCount = 0;

  /* iPhone'da ana ekrana eklenen uygulamada ses tanıma çalışmıyor
   * (bugs.webkit.org/show_bug.cgi?id=225298); orada ses kaydı yolu kullanılır. */
  const iosHomeScreen = window.navigator && window.navigator.standalone === true;
  function micUsable() { return sttAvailable && !iosHomeScreen && !micBlocked && sttFailCount < 3; }

  function sttErrorMessage(err) {
    switch (err) {
      case "not-allowed":
      case "service-not-allowed":
        return "🎤 Mikrofon izni reddedilmiş. Tarayıcı Ayarları > Site izinleri > Mikrofon'dan izin ver, sonra sayfayı yenile.";
      case "network":
        return "Ses tanıma servisi ağa ulaşamadı — internet bağlantını kontrol et. (Samsung Internet kullanıyorsan: ses tanıma orada yok, uygulamayı Chrome ile aç.)";
      case "no-speech":
        return "Ses algılanamadı — cevabı yüksek sesle söyle.";
      case "audio-capture":
        return "Mikrofon bulunamadı — başka bir uygulama kullanıyor olabilir.";
      case "unsupported":
        return "Bu tarayıcı ses tanımayı desteklemiyor. En iyi deneyim: Android'de Chrome, iPhone'da Safari.";
      default:
        return "Ses tanıma çalışmadı — cevabı gösterip kendin işaretleyebilirsin.";
    }
  }

  function listen({ onResult, onError, onEnd }) {
    if (!sttAvailable) { if (onError) onError("unsupported"); return null; }
    stopSpeaking();   // mikrofon uygulamanın kendi sesini duymasın
    stopListening();
    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 5;
    rec.onresult = (e) => {
      const alts = [];
      for (let i = 0; i < e.results[0].length; i++) alts.push(e.results[0][i].transcript);
      sttFailCount = 0;
      if (onResult) onResult(alts);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") micBlocked = true;
      else if (e.error !== "no-speech" && e.error !== "aborted") sttFailCount++;
      if (onError) onError(e.error);
    };
    rec.onend = () => { activeRec = null; if (onEnd) onEnd(); };
    activeRec = rec;
    rec.start();
    return rec;
  }

  function stopListening() {
    if (activeRec) { try { activeRec.stop(); } catch (_) {} activeRec = null; }
  }

  /* ================== Eşleştirme v2 ================== */

  const STOPWORDS = new Set([
    "the","a","an","of","to","in","on","for","and","or","is","are","was","were","be",
    "it","its","their","they","by","at","that","this","with","from","we","our","us",
    "he","she","his","her","because","there","so","have","has","had","can","will",
    "would","you","your","i","my","me","do","does","did"
  ]);

  const ONES  = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9 };
  const TEENS = { ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15,
                  sixteen:16, seventeen:17, eighteen:18, nineteen:19 };
  const TENS  = { twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };
  const ORD_ONES  = { first:1, second:2, third:3, fourth:4, fifth:5, sixth:6, seventh:7, eighth:8, ninth:9 };
  const ORD_TEENS = { tenth:10, eleventh:11, twelfth:12, thirteenth:13, fourteenth:14, fifteenth:15,
                      sixteenth:16, seventeenth:17, eighteenth:18, nineteenth:19 };
  const ORD_TENS  = { twentieth:20, thirtieth:30, fortieth:40, fiftieth:50 };

  function ordinal(n) {
    const m10 = n % 10, m100 = n % 100;
    const suf = (m100 >= 11 && m100 <= 13) ? "th" : m10 === 1 ? "st" : m10 === 2 ? "nd" : m10 === 3 ? "rd" : "th";
    return n + suf;
  }

  /* Sayı kelimelerini rakama katla: "twenty seven"→27, "four hundred thirty
   * five"→435, "one hundred"→100, "twenty second"→22nd, "fourteenth"→14th,
   * "ii"→2 (World War II). Rakam olanlar aynen geçer. */
  function foldNumbers(words) {
    const out = [];
    let i = 0;
    while (i < words.length) {
      const w = words[i];
      if (w === "ii") { out.push("2"); i++; continue; }
      if (w === "iii") { out.push("3"); i++; continue; }
      if (w === "hundred") { out.push("100"); i++; continue; }
      if (ORD_TEENS[w] !== undefined) { out.push(ordinal(ORD_TEENS[w])); i++; continue; }
      if (ORD_TENS[w] !== undefined) { out.push(ordinal(ORD_TENS[w])); i++; continue; }
      if (ORD_ONES[w] !== undefined) { out.push(ordinal(ORD_ONES[w])); i++; continue; }

      const isCard = ONES[w] !== undefined || TEENS[w] !== undefined || TENS[w] !== undefined;
      if (isCard) {
        let val = 0, j = i, ord = null;
        if (ONES[words[j]] !== undefined && words[j + 1] === "hundred") {
          val = ONES[words[j]] * 100; j += 2;
          if (words[j] === "and" && (TENS[words[j + 1]] || TEENS[words[j + 1]] || ONES[words[j + 1]])) j++;
          if (TENS[words[j]] !== undefined) {
            val += TENS[words[j]]; j++;
            if (ONES[words[j]] !== undefined) { val += ONES[words[j]]; j++; }
            else if (ORD_ONES[words[j]] !== undefined) { val += ORD_ONES[words[j]]; ord = true; j++; }
          } else if (TEENS[words[j]] !== undefined) { val += TEENS[words[j]]; j++; }
          else if (ONES[words[j]] !== undefined) { val += ONES[words[j]]; j++; }
        } else if (TENS[w] !== undefined) {
          val = TENS[w]; j++;
          if (ONES[words[j]] !== undefined) { val += ONES[words[j]]; j++; }
          else if (ORD_ONES[words[j]] !== undefined) { val += ORD_ONES[words[j]]; ord = true; j++; }
        } else if (TEENS[w] !== undefined) {
          val = TEENS[w]; j++;
          /* yıl okunuşu: "eighteen seventy" = 1870, "seventeen seventy six" = 1776 */
          if (TENS[words[j]] !== undefined) {
            val = val * 100 + TENS[words[j]]; j++;
            if (ONES[words[j]] !== undefined) { val += ONES[words[j]]; j++; }
          } else if (TEENS[words[j]] !== undefined) { val = val * 100 + TEENS[words[j]]; j++; }
        }
        else { val = ONES[w]; j++; }
        out.push(ord ? ordinal(val) : String(val));
        i = j;
        continue;
      }
      out.push(w);
      i++;
    }
    return out;
  }

  /* Genel normalizasyon: küçük harf, noktalama/tire → boşluk, eş anlamlı
   * ("america" → "united states"), sayı katlaması. */
  function normalize(text) {
    let t = (text || "").toLowerCase()
      .replace(/[’']/g, "")
      .replace(/[.,!?;:"“”()\[\]\-–—\/]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\bu s s r\b/g, "ussr")
      .replace(/\bamerica\b/g, "united states")
      .replace(/\busa\b/g, "united states")
      .replace(/\bu s\b/g, "united states")
      .replace(/\bthe us\b/g, "the united states")
      .replace(/\bwar i\b/g, "war one")
      .replace(/\bd c\b/g, "dc");
    return foldNumbers(t.split(" ").filter(Boolean)).join(" ");
  }

  /* Hafif gövdeleme: sondaki iyelik/çoğul eki atılır (states→state).
   * İki taraf da aynı işlemden geçtiği için tutarlıdır. */
  function stem(w) {
    let s = w;
    if (/(x|ch|sh|ss)es$/.test(s)) return s.slice(0, -2);   // taxes → tax
    if (s.endsWith("s") && s.length > 3 && !s.endsWith("ss") && !s.endsWith("us") && !s.endsWith("is")) s = s.slice(0, -1);
    return s;
  }

  function contentTokens(text) {
    return normalize(text).split(" ").filter(w => w && !STOPWORDS.has(w)).map(stem);
  }

  /* Damerau'suz Levenshtein — kısa kelimeler için yeterli, erken çıkışlı */
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const dp = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) dp[j] = j;
    for (let i = 1; i <= a.length; i++) {
      let prev = dp[0]; dp[0] = i;
      let rowMin = dp[0];
      for (let j = 1; j <= b.length; j++) {
        const tmp = dp[j];
        dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = tmp;
        if (dp[j] < rowMin) rowMin = dp[j];
      }
      if (rowMin > max) return max + 1;
    }
    return dp[b.length];
  }

  /* Kelime eşitliği: 0 = eşleşmedi, 1 = tam (kök dahil), 2 = yakın (hata payı) */
  function tokenMatch(a, b) {
    if (a === b) return 1;
    const maxErr = a.length >= 8 ? 2 : a.length >= 5 ? 1 : 0;
    if (maxErr && lev(a, b, maxErr) <= maxErr) return 2;
    return 0;
  }

  /* ---------- soru kurallı eşleştirme (v3) ---------- */
  const NEG = new Set(["not","no","never","none","nobody","nothing","without","cannot","cant","dont","doesnt","didnt",
    "isnt","arent","wasnt","werent","wont","shouldnt","couldnt","wouldnt","neither","nor","non"]);
  /* Zıt anlamlı ya da başka anlama gelen, harfçe yakın kelimeler: hata payı işlemez */
  const KNOWN_EXTRA = ["dependent","dependence","republican","constitutional","unconstitutional","unequal","inequality","unfair",
    "opposed","legislator","federation","communion","communist","immigration","information","colon","austria","australia"];
  let _vocab = null;
  function vocab() {
    if (_vocab) return _vocab;
    _vocab = new Set(KNOWN_EXTRA.map(stem));
    if (typeof QUESTIONS !== "undefined")
      for (const q of QUESTIONS) for (const t of [q.q, ...q.a]) for (const w of ruleTokens(t)) _vocab.add(w);
    if (typeof ACCEPT !== "undefined")
      for (const r of Object.values(ACCEPT)) for (const w of ((r.items || []).join(" ").match(/[a-z]+/g) || [])) _vocab.add(stem(w));
    return _vocab;
  }
  /* "united states" tek kelime olur ki "state" sanılmasın */
  function ruleTokens(text) {
    return normalize(text)
      .replace(/\bnorth and south carolina\b/g, "north carolina south carolina")
      .replace(/\bsouth and north carolina\b/g, "south carolina north carolina")
      .replace(/\bwest virginia\b/g, "westvirginia")
      .replace(/\bunited states\b/g, "unitedstates")
      .split(" ").filter(Boolean).map(stem);
  }
  function softEq(want, heard) {
    if (want === heard) return 1;
    if (vocab().has(heard)) return 0;            // gerçek ama başka bir kelime
    return tokenMatch(want, heard);
  }

  const _compiled = new Map();
  function compileItem(src) {
    if (_compiled.has(src)) return _compiled.get(src);
    const alts = src.split(";").map(p => {
      const groups = p.trim().split(/\s+/).map(g => ({
        key: g.includes("*"),
        neg: g.split("|").includes("!"),
        words: g.replace(/\*/g, "").split("|").filter(w => w !== "!").map(w => ruleTokens(w.replace(/_/g, " ")))
      }));
      if (!groups.some(g => g.key)) groups[groups.length - 1].key = true;
      return groups;
    });
    _compiled.set(src, alts);
    return alts;
  }
  /* Grubun metinde geçtiği yerler: [{at, fuzzy}] */
  function groupHits(g, T) {
    const hits = [];
    if (g.neg) T.forEach((w, i) => { if (NEG.has(w)) hits.push({ at: i, fuzzy: false }); });
    for (const phrase of g.words) {
      for (let i = 0; i + phrase.length <= T.length; i++) {
        let fz = false, ok = true;
        for (let k = 0; k < phrase.length; k++) {
          const m = softEq(phrase[k], T[i + k]);
          if (!m) { ok = false; break; }
          if (m === 2) fz = true;
        }
        if (ok) hits.push({ at: i, fuzzy: fz });
      }
      /* bölünmüş duyulan kelime: "york town" = yorktown */
      if (phrase.length === 1 && phrase[0].length >= 7)
        for (let i = 0; i + 1 < T.length; i++) if (T[i] + T[i + 1] === phrase[0]) hits.push({ at: i, fuzzy: false });
    }
    return hits.sort((a, b) => a.fuzzy - b.fuzzy);
  }
  function itemHit(src, T, hasNeg, used) {
    for (const groups of compileItem(src)) {
      if (hasNeg && !groups.some(g => g.neg || g.words.some(ph => ph.some(w => NEG.has(w))))) continue;
      let fuzzy = false, keyAt = null, ok = true;
      for (const g of groups) {
        let hits = groupHits(g, T);
        if (g.key) hits = hits.filter(x => !used.has(x.at));
        if (!hits.length) { ok = false; break; }
        if (g.key) keyAt = hits[0].at;
        fuzzy = fuzzy || hits[0].fuzzy;
      }
      if (ok) return { fuzzy, keyAt };
    }
    return null;
  }

  function numberVerdict(rule, t) {
    const n = normalize(t);
    let nums = (n.match(/\b\d+\b/g) || []).map(Number);
    /* tek başına söylenince sayı, bağlaç gibi yazılıyor */
    if (!nums.length) {
      const bare = n.replace(/\b(its|it is|is|about)\b/g, "").trim();
      if (/^(to|too)( year(s)?)?$/.test(bare)) nums = [2];
      if (/^(for|fore)( year(s)?)?$/.test(bare)) nums = [4];
    }
    if (rule.num === 435 && /\b(4|for) 35\b/.test(n)) nums = [435];
    if (!nums.length || nums.some(x => x !== rule.num)) return false;
    if (n.split(" ").some(w => NEG.has(w))) return false;
    if (rule.unit === "year" && /\b(month|week|day|hour|decade)s?\b/.test(n)) return false;
    return true;
  }

  /* Tek metin için hüküm: {count, need, fuzzy, opposite} */
  function judge(rule, t) {
    const need = rule.need || 1;
    if (rule.num !== undefined) return { count: numberVerdict(rule, t) ? 1 : 0, need: 1, fuzzy: false };
    const T = ruleTokens(t);
    const norm = normalize(t);
    const banned = (rule.no || "").split(" ").filter(Boolean).map(stem);
    const blocked = T.some(w => banned.includes(w)) || (rule.rej && rule.rej.test(norm));
    const hasNeg = T.some(w => NEG.has(w));
    const used = new Set();
    let count = 0, fuzzy = false, opposite = false;
    for (const src of rule.items) {
      const r = itemHit(src, T, hasNeg, used);
      if (r) { count++; used.add(r.keyAt); fuzzy = fuzzy || r.fuzzy; }
      else if (hasNeg && itemHit(src, T, false, used)) opposite = true;
    }
    if (blocked) return { count: 0, need, fuzzy: false, opposite: count > 0 };
    return { count, need, fuzzy, opposite: opposite && count < need };
  }

  /* Kişiye göre değişen isimler: soyadı yeter; başkent ve uzun metin tam söylenir */
  function nameRule(q, answers) {
    return { items: answers.map(a => {
      const w = normalize(a.replace(/\([^)]*\)/g, " ").replace(/,?\s+(jr|sr|ii|iii|iv)\.?$/i, "")).split(" ").filter(Boolean);
      if (!w.length) return null;
      if (q.pers === "capital" && w.length <= 5) return w.join("_");
      if (w.length > 5) return w.filter(x => !STOPWORDS.has(x)).map(x => NEG.has(x) ? "!" : x).join(" ");
      return w[w.length - 1];
    }).filter(Boolean) };
  }

  /**
   * transcripts: tarayıcının duyduğu seçenekler; answers: gösterilen cevaplar;
   * q: soru (verilirse soru kuralı kullanılır, verilmezse telaffuz hedefi).
   * Dönen: { match, tier: "tam"|"yakın"|null, best, heard, have, need, opposite }
   */
  function matchAnswer(transcripts, answers, q = null) {
    if (!q) return matchLoose(transcripts, answers);
    const list = (Array.isArray(transcripts) ? transcripts : [transcripts]).filter(Boolean);
    const heard = list[0] || "";
    const rule = q.pers ? nameRule(q, answers) : ACCEPT[q.id];
    const need = (rule && rule.need) || 1;
    const none = { match: false, tier: null, best: null, heard, have: 0, need, opposite: false };
    if (!rule || !list.length || (rule.items && !rule.items.length)) return none;
    let have = 0;
    for (let i = 0; i < list.length; i++) {
      const v = judge(rule, list[i]);
      /* en güçlü duyum tersini söylüyorsa zayıf seçenekler onu kurtarmaz */
      if (i === 0 && v.opposite) return { ...none, opposite: true };
      if (v.count >= v.need)
        return { match: true, tier: v.fuzzy ? "yakın" : "tam", best: { answer: closest(list[i], answers), score: 1 }, heard: list[i], have: v.count, need, opposite: false };
      have = Math.max(have, v.count);
    }
    return { ...none, have };
  }
  /* Ekranda gösterilecek en yakın resmî cevap */
  function closest(t, answers) {
    const T = contentTokens(t);
    let best = answers[0] || t, top = -1;
    for (const a of answers) {
      const A = contentTokens(a);
      const s = A.length ? A.filter(w => T.includes(w)).length / A.length : 0;
      if (s > top) { top = s; best = a; }
    }
    return best;
  }

  /**
   * Tek hedefe benzerlik (telaffuz tekrarı; soru cevabı için KULLANILMAZ).
   * transcripts: STT alternatifleri (veya tek metin)
   * answers    : kabul edilen cevap metinleri
   * Dönen: { match, tier: "tam"|"yakın"|null, best: {answer, score}|null, heard }
   * Kabul kuralı (cevap başına):
   *  - normalize edilmiş cevap öbeği transkriptin içinde → tam
   *  - çekirdek kelime kapsaması ≥ %60  → kabul
   *  - VEYA kullanıcının söylediklerinin ≥ %80'i cevaba ait ve en az
   *    min(2, |cevap|) kelime eşleşti (alt küme kabulü) → kabul
   *  - herhangi bir eşleşme hata payıyla geldiyse hüküm "yakın"dır.
   */
  function matchLoose(transcripts, answers) {
    const list = (Array.isArray(transcripts) ? transcripts : [transcripts]);
    const heard = list[0] || "";
    let best = null;

    for (const t of list) {
      const normT = normalize(t);
      const T = contentTokens(t);
      for (const ans of answers) {
        const core = ans.replace(/\([^)]*\)/g, " ");
        const normA = normalize(core);
        const A = contentTokens(core);
        if (!A.length) continue;

        /* kelime sınırlı öbek eşleşmesi ("constitution" ⊄ "constitutional") */
        if (normA && (" " + normT + " ").includes(" " + normA + " ")) {
          return { match: true, tier: "tam", best: { answer: ans, score: 1 }, heard };
        }
        if (!T.length) continue;

        let matched = 0, fuzzyUsed = false;
        for (const aw of A) {
          let hit = 0;
          for (const tw of T) {
            const m = tokenMatch(aw, tw);
            if (m > hit) hit = m;
            if (hit === 1) break;
          }
          if (hit) { matched++; if (hit === 2) fuzzyUsed = true; }
        }
        const coverage = matched / A.length;

        let tMatched = 0;
        for (const tw of T) {
          if (A.some(aw => tokenMatch(aw, tw) > 0)) tMatched++;
        }
        const precision = tMatched / T.length;

        const score = Math.max(coverage, precision * 0.9);
        if (!best || score > best.score) best = { answer: ans, score };

        const ok = coverage >= 0.6 || (precision >= 0.8 && matched >= Math.min(2, A.length));
        if (ok) {
          return { match: true, tier: fuzzyUsed ? "yakın" : "tam", best: { answer: ans, score }, heard };
        }
      }
    }
    return { match: false, tier: null, best, heard };
  }

  /* Yankı tespiti — YALNIZ eşleşme başarısız olduysa çağrılır.
   * Transkript ağırlıkla SORUYA özgü kelimelerden oluşuyorsa (cevaplarda
   * geçmeyen), mikrofon büyük ihtimalle sorunun sesini duymuştur. */
  function looksLikeEcho(questionText, transcript, answers) {
    const T = contentTokens(transcript);
    if (T.length < 3) return false;
    const Q = new Set(contentTokens(questionText));
    const Aall = new Set(answers.flatMap(a => contentTokens(a.replace(/\([^)]*\)/g, " "))));
    const qOnly = T.filter(w => Q.has(w) && !Aall.has(w));
    return qOnly.length / T.length >= 0.7;
  }

  /* ---------- okuma / yazma karşılaştırması ----------
   * Dayanak: USCIS Scoring Guidelines (20 Ekim 2025). Küçük imla hatası ve
   * anlamı bozmayan kısa kelime eksikliği sayılmaz; başka kelime ya da
   * kısaltma sayılır. "Washington, D.C." resmî kelime listesindedir. */
  const SHORT_WORDS = new Set(["the","a","an","of","to","in","on","for","and","we","is","are","do","does"]);
  function plainWords(text) {
    return foldNumbers(String(text || "").toLowerCase()
      .replace(/[’']/g, "").replace(/\bd\.?\s?c\b\.?/g, "dc")
      .replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean));
  }
  function findAbbreviation(typed) {
    const m = String(typed || "").match(/\b(U\.\s?S\.?(\s?A\.?)?|USA?|u\.s\.?a?\.?|usa|N\.?Y\.?C?|NYC|Feb|Sept?|Oct|Nov|Pres|Wash|govt?|&)(?![a-z])/);
    return m ? m[0].trim() : (/&/.test(typed || "") ? "&" : null);
  }
  function compareDictation(expected, typed, { spoken = false } = {}) {
    const norm = spoken ? (x) => plainWords(x.replace(/\bU\.S\.?(?=\W|$)/g, "United States")) : plainWords;
    const e = norm(expected), t = norm(typed);
    /* sırayı koruyan en uzun ortak dizi: bir kelime eksik diye gerisi yanlış sayılmaz */
    const same = (a, b) => a === b || (a.length >= 5 && lev(a, b, 1) <= 1 && !(/^\d/.test(a)));
    const L = Array.from({ length: e.length + 1 }, () => new Array(t.length + 1).fill(0));
    for (let i = e.length - 1; i >= 0; i--) for (let j = t.length - 1; j >= 0; j--)
      L[i][j] = same(e[i], t[j]) ? 1 + L[i + 1][j + 1] : Math.max(L[i + 1][j], L[i][j + 1]);
    const okAt = new Set(); let i = 0, j = 0;
    while (i < e.length && j < t.length) {
      if (same(e[i], t[j])) { okAt.add(i); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
    }
    const words = e.map((w, k) => ({ word: w, ok: okAt.has(k) }));
    const correct = okAt.size;
    const abbreviation = spoken ? null : findAbbreviation(typed);
    const missingKey = words.some(w => !w.ok && !SHORT_WORDS.has(w.word));
    const extraKey = t.length - correct - words.filter(w => !w.ok).length;
    return { words, extra: t.length - e.length, ratio: e.length ? correct / e.length : 0, abbreviation,
             pass: !!e.length && !missingKey && !abbreviation && extraKey <= 1 && correct / e.length >= 0.7 };
  }

  /* Telaffuz çalışması için heceleme yaklaşımı: kelimeyi sesli okunuşa
   * yardım edecek parçalara böl (kaba sessiz-sesli sınırları). */
  const ONSET = /(?:th|sh|ch|ph|wh|st|sp|tr|pr|br|cr|dr|fr|gr|pl|bl|cl|fl|gl|sl|qu)$/;
  function syllabify(word) {
    const w = word.toLowerCase(), runs = w.match(/[aeiouy]+|[^aeiouy]+/g) || [w];
    const out = []; let cur = "";
    runs.forEach((r, i) => {
      const vowel = /[aeiouy]/.test(r), more = i < runs.length - 1;
      if (vowel || !cur || !more) { cur += r; return; }
      const keep = r.length < 2 ? 0 : ONSET.test(r) ? r.length - 2 : r.length - 1;   // sonraki heceye geçen kısım
      out.push(cur + r.slice(0, keep)); cur = r.slice(keep);
    });
    out.push(cur);
    /* sondaki sessiz e ayrı hece değildir: inde-pen-dence */
    const last = out[out.length - 1];
    if (out.length > 1 && /^[^aeiouy]+(e|es|ed)$/.test(last) && !/(le|[scgxz]es|[sc]hes|[td]ed)$/.test(last)) { out.pop(); out[out.length - 1] += last; }
    return out.join("·").toUpperCase();
  }

  return { ttsAvailable, sttAvailable, micUsable, sttErrorMessage, hasVoice,
           speak, speakSequence, stopSpeaking, onStop, isSpeaking, speakable,
           listen, stopListening,
           normalize, contentTokens, matchAnswer, matchLoose, looksLikeEcho, compareDictation, syllabify };
})();
