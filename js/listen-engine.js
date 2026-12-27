/* =========================================================================
 * listen-engine.js — Kulaklık oturumunu TEK uzun ses dosyası olarak kurar.
 * Neden tek dosya: telefon kilitliyken parçadan parçaya geçiş güvenilir
 * değil (özellikle iPhone). Sessiz boşluklar da dosyanın içindedir.
 * Bütün kayıtlar aynı ayardadır (mp3, 24 kHz, mono, sabit hız); çerçeveler
 * uç uca eklenir, yeniden kodlama yapılmaz.
 * ========================================================================= */
"use strict";

const ListenEngine = (() => {
  const BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];           // MPEG-2 Layer III
  const RATE2 = [22050, 24000, 16000];

  /* Dosyadaki ses çerçevelerini bulur; ID3 ve Xing/Info/LAVC başlık çerçevesini atar */
  function frames(buf) {
    const b = new Uint8Array(buf); let i = 0; const out = []; let ms = 0;
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) i = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127));
    while (i + 4 <= b.length) {
      if (b[i] !== 0xFF || (b[i + 1] & 0xE0) !== 0xE0) { i++; continue; }
      const ver = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3, br = BR2[b[i + 2] >> 4], sr = RATE2[(b[i + 2] >> 2) & 3], pad = (b[i + 2] >> 1) & 1;
      if (ver !== 2 || layer !== 1 || !br || !sr) { i++; continue; }
      const len = Math.floor(72000 * br / sr) + pad;
      if (i + len > b.length) break;
      const head = String.fromCharCode(...b.subarray(i + 4, i + 40));
      if (!(out.length === 0 && /Xing|Info|VBRI/.test(head))) { out.push(b.subarray(i, i + len)); ms += 576000 / sr; }
      i += len;
    }
    return { parts: out, ms };
  }

  const cache = new Map();
  async function load(url) {
    if (!cache.has(url)) cache.set(url, fetch(url).then(r => { if (!r.ok) throw new Error("Ses indirilemedi"); return r.arrayBuffer(); }).then(frames).catch(e => { cache.delete(url); throw e; }));
    return cache.get(url);
  }

  /* Cevabın uzunluğuna göre düşünme boşluğu: 5 / 8 / 15 saniye */
  function gapFor(q) {
    const need = (ACCEPT[q.id] || {}).need || 1;
    if (need >= 5) return 15;
    return need > 1 || Voice.answerText(q).split(" ").length > 4 ? 8 : 5;
  }

  /* Sıra: en çok 3 tekrar, aynı soru arka arkaya gelmez. Öncelikliler başta.
   * Havuz küçükse oturum kısa biter; süre doldurmak için döndürülmez. */
  function order(items, minutes, { maxRepeat = 3, secondsOf = () => 15, loop = false } = {}) {
    const out = []; let sec = 0;
    const gapMin = Math.min(3, items.length - 1);
    for (let round = 0; round < (loop ? 1000 : maxRepeat) && sec < minutes * 60; round++) {
      let list = round === 0 ? items : App.shuffle(items);
      const tail = out.slice(-gapMin).map(q => q.id);
      list = [...list.filter(q => !tail.includes(q.id)), ...list.filter(q => tail.includes(q.id))];
      for (const q of list) { if (sec >= minutes * 60) break; out.push(q); sec += secondsOf(q); }
      if (!items.length) break;
    }
    return out;
  }

  async function pickItems({ test = false } = {}) {
    const cards = await App.cards(), now = Date.now();
    const pool = App.pool().filter(q => Media.listenable(q) && (test || cards.get(q.id).seen > 0));
    const recentFrom = Day.start().getTime() - 36 * 3600e3;
    const score = q => { const c = cards.get(q.id); return (c.introduced >= recentFrom ? 4 : 0) + (c.hard || c.state === "learning" ? 2 : 0) + (SRS.isDue(c, now) ? 1 : 0); };
    return App.shuffle(pool).sort((a, b) => score(b) - score(a));
  }

  async function build({ minutes, turkish = false, test = false, onProgress = () => {} }) {
    const items = await pickItems({ test });
    if (!items.length) return null;
    /* süre tahminle değil, kayıtların gerçek uzunluğuyla hesaplanır */
    const len = new Map();
    for (let i = 0; i < items.length; i += 6) await Promise.all(items.slice(i, i + 6).map(async q => {
      const tr = turkish && (Media.of(q.id) || {}).tr;
      const [a, b, t] = await Promise.all([load(Media.clip(q.id, "q")), load(Media.answerClip(q)), tr ? load(tr) : null]);
      len.set(q.id, (a.ms + 2 * b.ms + (t ? t.ms + 600 : 0)) / 1000 + gapFor(q) + 3.4);
    }));
    const list = order(items, minutes, { loop: test, secondsOf: q => len.get(q.id) });
    const silence = await load(Media.data.silence);
    const silent = silence.parts[Math.floor(silence.parts.length / 2)], silentMs = silence.ms / silence.parts.length;
    const chunks = [], marks = []; let ms = 0;
    const add = f => { for (const p of f.parts) chunks.push(p); ms += f.ms; };
    const quiet = s => { const n = Math.round(s * 1000 / silentMs); for (let i = 0; i < n; i++) chunks.push(silent); ms += n * silentMs; };
    const voices = Media.voiceIds(); let vi = Math.floor(Math.random() * voices.length);
    quiet(1);
    for (let k = 0; k < list.length; k++) {
      const q = list[k], v1 = voices[vi++ % voices.length], v2 = voices[vi % voices.length];
      const mark = { qid: q.id, start: ms / 1000 };
      add(await load(Media.clip(q.id, "q", v1)));
      const tr = (Media.of(q.id) || {}).tr;
      if (turkish && tr) { quiet(0.6); add(await load(tr)); }
      quiet(gapFor(q));
      mark.answer = ms / 1000;
      add(await load(Media.answerClip(q, v1))); quiet(1.2);
      add(await load(Media.answerClip(q, v2))); quiet(2.2);
      mark.end = ms / 1000;
      marks.push(mark);
      onProgress((k + 1) / list.length);
    }
    return { blob: new Blob(chunks, { type: "audio/mpeg" }), marks, seconds: ms / 1000, questions: items.length };
  }

  return { build, order, frames, gapFor, pickItems };
})();
