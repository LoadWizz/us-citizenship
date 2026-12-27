/* =========================================================================
 * media.js — Kayıtlı ses ve resimler + hangi sesin konuşacağı
 *
 * media/manifest.js (betikle üretilir) hangi dosyaların var olduğunu söyler:
 *   MEDIA = { voices:{id:{name,sex,officer}}, q:{ "5":{ q:{ses:yol}, a:{ses:yol}, tr:yol, img:yol, scene:{...} } }, ... }
 * Dosya yoksa telefonun kendi sesi okur; uygulama yarım görünmez.
 * ========================================================================= */
"use strict";

const Media = (() => {
  const data = (typeof MEDIA !== "undefined") ? MEDIA : { voices: {}, q: {} };
  let sessionVoice = null;

  function officers() { return Object.entries(data.voices).filter(([, v]) => v.officer).map(([id, v]) => ({ id, ...v })); }
  /* Memur: seçilen ya da her oturumda sürpriz */
  function officer() {
    const all = officers();
    if (!all.length) return null;
    const want = App.settings.officer;
    if (want === "f" || want === "m") return all.find(v => v.sex === want) || all[0];
    if (!sessionVoice) sessionVoice = all[Math.floor(Math.random() * all.length)].id;
    return all.find(v => v.id === sessionVoice) || all[0];
  }
  function newSession(voiceId = null) { sessionVoice = voiceId; }

  function of(qid) { return data.q[qid] || null; }
  /* kind: "q" soru | "a" cevap. İstenen ses yoksa var olan başka ses. */
  function clip(qid, kind, voiceId = null) {
    const e = of(qid); if (!e || !e[kind]) return null;
    const set = e[kind], id = voiceId || (officer() || {}).id;
    return set[id] || Object.values(set)[0] || null;
  }
  /* Kişiye bağlı cevapların kaydı yalnız isim aynıysa geçerlidir */
  function answerClip(q, voiceId = null) {
    const e = of(q.id);
    if (!e) return null;
    if (q.pers) { const names = App.answersOf(q); if (!e.name || !names.includes(e.name)) return null; }
    return clip(q.id, "a", voiceId);
  }
  function scene(qid) { const e = of(qid); return e ? e.scene || null : null; }
  function image(qid) { const e = of(qid); return e ? e.img || null : null; }
  function voiceIds() { return Object.keys(data.voices); }
  /* Kulaklıkta kullanılabilecek sorular: hem soru hem cevap kaydı var */
  function listenable(q) { return !!clip(q.id, "q") && !!answerClip(q); }

  /* Sesler ve resimler boş zamanda telefona iner; sonra internetsiz de çalışır */
  function files() {
    const out = [];
    (function walk(x) { if (typeof x === "string") { if (x.startsWith("media/")) out.push(x); } else if (x && typeof x === "object") Object.values(x).forEach(walk); })(data);
    return [...new Set(out)];
  }
  async function fetchAll() {
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller || !self.caches) return;
    if (navigator.connection && navigator.connection.saveData) return;
    const have = new Set((await (await caches.open("us-citizenship-media")).keys()).map(r => new URL(r.url).pathname.split("/").pop()));
    for (const f of files()) {
      if (have.has(f.split("/").pop())) continue;
      try { const r = await fetch(f); if (!r.ok) return; await r.blob(); } catch (_) { return; }   /* internet yoksa sonraki açılışta sürer */
    }
  }
  function sceneClip(qid) { const e = of(qid); return e ? e.sceneClip || null : null; }

  return { files, fetchAll, sceneClip, data, officers, officer, newSession, of, clip, answerClip, scene, image, voiceIds, listenable };
})();

/* Tek konuşma kapısı: kayıt varsa kaydı çalar, yoksa telefonun sesi okur */
const Voice = (() => {
  let audio = null, token = 0;
  function stop() { token++; if (audio) { audio.onended = audio.onerror = null; audio.pause(); audio = null; } }
  Speech.onStop(stop);

  function say(text, { lang = "en", rate = 1, clip = null, onend = null, onboundary = null } = {}) {
    if (!clip) { stop(); return Speech.speak(text, { lang, rate, onend, onboundary }); }
    Speech.stopSpeaking();
    const my = ++token, a = audio = new Audio(clip);
    const done = () => { if (my === token) { audio = null; if (onend) onend(); } };
    const fallback = () => { if (my === token) { audio = null; Speech.speak(text, { lang, rate, onend, onboundary }); } };
    a.preservesPitch = true;
    /* kayıt zaten sakin tempoda; telefon sesindeki 0.72 burada 0.86'ya denk */
    a.playbackRate = lang === "tr" ? 1 : Math.min(1, 0.5 + rate / 2);
    a.onended = done; a.onerror = fallback;
    a.play().catch(fallback);
    return true;
  }
  function question(q, opts = {}) { return say(q.q, { rate: App.settings.ttsRate, clip: Media.clip(q.id, "q"), ...opts }); }
  function answerText(q) { return Lang.speakableAnswers(q, App.settings.officials).map(Speech.speakable).join(". "); }
  function answer(q, opts = {}) { return say(answerText(q), { rate: App.settings.ttsRate, clip: Media.answerClip(q), ...opts }); }
  function turkish(text, opts = {}) { return say(text, { lang: "tr", rate: App.rateFor("tr"), ...opts }); }
  const available = () => Speech.ttsAvailable || Media.voiceIds().length > 0;
  return { say, stop, question, answer, answerText, turkish, available };
})();

/* Ses kaydı: ses tanıma olmayan yerde kendi sesini dinle. Kayıt telefondan çıkmaz. */
const Recorder = (() => {
  let rec = null, stream = null, url = null;
  const available = () => typeof MediaRecorder !== "undefined" && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  function release() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; rec = null; }
  async function start() {
    cancel(); Speech.stopSpeaking();
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    rec = new MediaRecorder(stream);
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.chunks = chunks;
    rec.start();
  }
  function stop() {
    return new Promise(resolve => {
      if (!rec) return resolve(null);
      const r = rec;
      r.onstop = () => { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(new Blob(r.chunks, { type: r.mimeType })); release(); resolve(url); };
      r.stop();
    });
  }
  function cancel() { if (rec) { try { rec.onstop = null; rec.stop(); } catch (_) {} } release(); }
  return { available, start, stop, cancel, active: () => !!rec };
})();
