/* =========================================================================
 * views/listen.js — 🎧 Dinle (telefon cepte) ve 🗣️ Sesle çalış (ekran açık)
 * Dinlemek tekrar gününü ERTELEMEZ ve soruyu "biliyorsun" yapmaz. Yalnız
 * kulaklığın geri düğmesi ("zor") soruyu ertesi güne çeker.
 * ========================================================================= */
"use strict";

const ListenView = {
  s: null,
  minutes: null, turkish: false,

  async render(root) {
    const { h } = UI;
    this.root = root;
    if (this.s) return this.player();            // çalan oturum sayfa değişince de sürer
    const ready = (await ListenEngine.pickItems()).length;
    const all = App.pool().filter(q => Media.listenable(q)).length;
    const seen = (await App.planStats()).seen;
    if (!this.minutes) this.minutes = +((App.wizard || {}).listen || 15) || 15;
    root.innerHTML = "";
    const pick = m => h("button", { class: "btn " + (this.minutes === m ? "btn-primary" : "btn-outline"), onclick: () => { this.minutes = m; this.render(root); } }, `${m} dk`);
    const status = h("div", { class: "speech-status", role: "status" });
    const start = (test) => this.start(status, test);
    root.appendChild(h("div", { class: "page" },
      h("h1", {}, "🎧 Dinle"),
      h("p", { class: "muted" }, "Soruyu duyarsın, içinden ya da sesli cevaplarsın, sonra doğrusunu iki kez duyarsın. Telefon kilitliyken de çalar."),
      ready ? h("div", { class: "card" },
        h("h3", {}, "Ne kadar?"), h("div", { class: "row-btns" }, [15, 30, 60].map(pick)),
        h("label", { class: "field toggle-field" }, h("span", { class: "field-label" }, "Türkçe anlamı da oku"),
          h("input", { type: "checkbox", class: "toggle", checked: this.turkish, onchange: e => { this.turkish = e.target.checked; } })),
        h("p", { class: "small muted" }, `Çalıştığın ${ready} soru sırayla değil, karışık gelir. Aynı soru en çok 3 kez çalar; soru azsa daha kısa sürer.`),
        ready < seen ? h("p", { class: "small muted" }, `${seen - ready} sorunun ses kaydı henüz yok, burada atlanır.`) : null)
        : h("div", { class: "card" }, h("p", {}, all ? "Burada yalnız çalıştığın sorular çalar. Önce birkaç yeni soru öğren." : "Ses kayıtları henüz hazır değil. Hazır olunca burada dinleyebileceksin."),
          h("button", { class: "btn btn-outline", onclick: () => UI.navigate("/study") }, "Yeni soru öğren")),
      ready ? h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => start(false) }, "Hazırla") : null,
      Media.data.sample && all ? h("div", { class: "card" }, h("h3", {}, "Kilitli telefon denemesi"),
        h("p", { class: "small muted" }, `Örnekteki ${all} soruyu 60 dakika döndürür. Başlat, telefonu kilitle, cebine koy. Deneme içindir.`),
        h("button", { class: "btn btn-outline", onclick: () => start(true) }, "60 dakikalık denemeyi hazırla")) : null,
      status,
      h("div", { class: "card" }, h("h3", {}, "Kulaklık düğmeleri"),
        h("p", { class: "small" }, "İleri: sonraki soru."), h("p", { class: "small" }, "Geri: baştan dinle ve “zor” diye işaretle. O soru yarın yeniden sorulur."),
        h("p", { class: "small muted" }, "Araç kullanacaksan yola çıkmadan başlat ve telefona dokunma."))));
  },

  async start(status, test) {
    if (this.building) return;
    this.building = true;
    try {
      status.textContent = "Hazırlanıyor…";
      const built = await ListenEngine.build({ minutes: test ? 60 : this.minutes, turkish: this.turkish, test, onProgress: p => { status.textContent = `Hazırlanıyor… %${Math.round(p * 100)}`; } });
      if (!built) { status.textContent = "Dinlenecek soru yok."; return; }
      const url = URL.createObjectURL(built.blob), audio = new Audio(url);
      audio.preload = "auto";
      this.s = { ...built, url, audio, i: 0, test, heardFrom: null, hard: new Set() };
      audio.addEventListener("timeupdate", () => this.tick());
      audio.addEventListener("pause", () => this.paint()); audio.addEventListener("play", () => this.paint());
      audio.addEventListener("ended", () => this.finish());
      this.session();
      if (location.hash === "#/listen") this.player();
    } catch (e) { status.textContent = navigator.onLine === false ? "Sesler bu cihaza henüz inmemiş. İnternete bağlanınca dene." : "Sesler hazırlanamadı: " + e.message; }
    finally { this.building = false; }
  },

  play() { const s = this.s; if (!s) return; Speech.stopSpeaking(); s.audio.play().catch(() => UI.toast("Çal düğmesine bir kez daha bas")); },
  at() { const s = this.s, t = s.audio.currentTime; let i = s.marks.findIndex(m => t < m.end); return i < 0 ? s.marks.length - 1 : i; },
  tick() { const s = this.s; if (!s) return; const i = this.at(); if (i !== s.i) { s.i = i; this.meta(); } this.paint(); },
  next() { const s = this.s, m = s.marks[this.at() + 1]; if (m) s.audio.currentTime = m.start; else this.finish(); },
  async again() {
    const s = this.s, m = s.marks[this.at()];
    s.audio.currentTime = m.start; this.play();
    if (!s.hard.has(m.qid)) { s.hard.add(m.qid); if (!s.test) await App.markHard(m.qid); }
    this.paint();
  },
  session() {
    if (!("mediaSession" in navigator)) return;
    const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (_) {} };
    set("play", () => this.play()); set("pause", () => this.s && this.s.audio.pause());
    set("nexttrack", () => this.s && this.next()); set("previoustrack", () => this.s && this.again());
    set("stop", () => this.finish());
    this.meta();
  },
  meta() {
    const s = this.s; if (!s || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    const q = QUESTIONS.find(x => x.id === s.marks[s.i].qid);
    navigator.mediaSession.metadata = new MediaMetadata({ title: q.q, artist: `${s.i + 1} / ${s.marks.length}`, album: "US Citizenship", artwork: [{ src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }] });
  },

  player() {
    const { h } = UI;
    this.root.innerHTML = "";
    this.ui = { q: h("div", { class: "qtext", lang: "en" }), a: h("div", { class: "listen-answer", lang: "en" }), pos: h("span", { class: "muted small" }), fill: h("div", { class: "progressbar-fill" }), btn: h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => this.s.audio.paused ? this.play() : this.s.audio.pause() }), hard: h("p", { class: "small muted center" }) };
    const u = this.ui;
    this.root.appendChild(h("div", { class: "page" },
      h("div", { class: "study-top" }, h("button", { class: "btn btn-ghost small-btn", onclick: () => this.finish() }, "Bitir"), u.pos, h("span", { style: { width: "52px" } })),
      h("div", { class: "progressbar" }, u.fill),
      h("div", { class: "card qcard listen-card" }, u.q, u.a), u.btn,
      h("div", { class: "row-btns" }, h("button", { class: "btn btn-outline", "data-key": "r", onclick: () => this.again() }, "↺ Baştan · zor"), h("button", { class: "btn btn-outline", "data-key": "n", onclick: () => this.next() }, "Sonraki →")),
      u.hard,
      h("p", { class: "small muted center" }, "Çal'a basınca telefonu kilitleyebilirsin.")));
    this.paint();
  },
  paint() {
    const s = this.s, u = this.ui; if (!s || !u || !u.q.isConnected) return;
    const m = s.marks[this.at()], q = QUESTIONS.find(x => x.id === m.qid), t = s.audio.currentTime, f = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
    u.q.textContent = q.q; u.a.textContent = t >= m.answer ? Voice.answerText(q) : "";
    u.pos.textContent = `${f(t)} / ${f(s.seconds)}`; u.fill.style.width = `${(t / s.seconds) * 100}%`;
    u.btn.textContent = s.audio.paused ? "▶ Çal" : "⏸ Duraklat";
    u.hard.textContent = s.hard.size ? `${s.hard.size} soru zor diye işaretlendi${s.test ? " (denemede takvim değişmez)" : ""}.` : "";
  },
  async finish() {
    const s = this.s; if (!s) return;
    const min = Math.round(s.audio.currentTime / 60);
    this.s = null; s.audio.pause(); s.audio.removeAttribute("src"); URL.revokeObjectURL(s.url);
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
    if (min && !s.test) { await DB.setKV("listenMinutes", (await DB.getKV("listenMinutes", 0)) + min); await DB.markToday(); }
    UI.toast(`${min} dakika dinledin`);
    if (location.hash === "#/listen") this.render(this.root);
  }
};

/* ================= Sesle çalış: ekran açık, dokunmadan ================= */
const VoiceView = {
  run: null,
  leave() { this.stop(); },
  async stop() { const r = this.run; this.run = null; Speech.stopSpeaking(); Speech.stopListening(); if (r && r.lock) { try { await r.lock.release(); } catch (_) {} } },

  async render(root) {
    const { h } = UI;
    this.root = root;
    root.innerHTML = "";
    const cards = await App.cards(), now = Date.now();
    const seen = App.pool().filter(q => cards.get(q.id).seen > 0);
    const can = Speech.micUsable() && Voice.available() && !App.settings.nativeCivics;
    root.appendChild(h("div", { class: "page" },
      h("h1", {}, "🗣️ Sesle çalış"),
      h("p", { class: "muted" }, "Telefonu karşına koy. Soruyu sorar, seni dinler, doğru mu söyler. Dokunman gerekmez."),
      h("div", { class: "card" }, h("p", {}, "Söyleyebileceklerin:"),
        [["Repeat", "soruyu tekrar sorar"], ["I don't know", "cevabı söyler"], ["Next", "geçer"], ["Stop", "bitirir"]].map(([e, t]) => h("div", { class: "plan-row" }, h("b", { lang: "en" }, e), h("span", { class: "muted" }, t))),
        h("p", { class: "small muted" }, "İnternet ister. Ekran açık kalır; telefon kilitliyken mikrofon çalışmaz.")),
      !can ? h("div", { class: "card warn-card" }, "Bu tarayıcıda ses tanıma çalışmıyor. Android ve bilgisayarda Chrome, iPhone'da Safari sekmesi önerilir.")
        : !seen.length ? h("div", { class: "card" }, "Burada çalıştığın sorular sorulur. Önce birkaç yeni soru öğren.")
        : h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => this.begin(seen, cards, now) }, "Başla"),
      h("button", { class: "btn btn-ghost", onclick: () => UI.navigate("/home") }, "← Ana sayfa")));
  },

  async begin(seen, cards, now) {
    const { h } = UI;
    const due = App.shuffle(seen.filter(q => SRS.isDue(cards.get(q.id), now))), rest = App.shuffle(seen.filter(q => !SRS.isDue(cards.get(q.id), now)));
    const r = this.run = { list: [...due, ...rest], i: 0, asked: 0, right: 0, silent: 0, lock: null };
    const lock = async () => { try { if (navigator.wakeLock && this.run === r) r.lock = await navigator.wakeLock.request("screen"); } catch (_) {} };
    await lock();
    r.onVis = () => { if (document.visibilityState === "visible") lock(); };
    document.addEventListener("visibilitychange", r.onVis);
    this.root.innerHTML = "";
    this.ui = { q: h("div", { class: "qtext", lang: "en" }), st: h("div", { class: "voice-state", role: "status" }), a: h("div", { class: "listen-answer", lang: "en" }), n: h("span", { class: "muted small" }) };
    this.root.appendChild(h("div", { class: "page voice-page" },
      h("div", { class: "study-top" }, h("button", { class: "btn btn-ghost small-btn", onclick: () => this.end() }, "Bitir"), this.ui.n, h("span", { style: { width: "52px" } })),
      h("div", { class: "card qcard listen-card" }, this.ui.q, this.ui.st, this.ui.a),
      h("div", { class: "row-btns" }, h("button", { class: "btn btn-outline", "data-key": "r", onclick: () => this.askNow() }, "Tekrar sor"), h("button", { class: "btn btn-outline", "data-key": "n", onclick: () => { r.i++; this.askNow(); } }, "Geç"))));
    this.askNow();
  },
  say(text, q = null) { return new Promise(res => q ? Voice.answer(q, { onend: res }) : Voice.say(text, { rate: 0.95, onend: res })); },
  hear() { return new Promise(res => { let done = false; const end = v => { if (!done) { done = true; res(v); } }; Speech.listen({ onResult: a => end({ alts: a }), onError: e => end({ error: e }), onEnd: () => end({ error: "no-speech" }) }); }); },

  async askNow() {
    const r = this.run; if (!r) return;
    const turn = r.turn = (r.turn || 0) + 1, live = () => this.run === r && r.turn === turn;
    Speech.stopListening(); Speech.stopSpeaking();
    if (r.i >= r.list.length) return this.end();
    const q = r.list[r.i], card = (await App.cards()).get(q.id), u = this.ui;
    let said = [];
    u.q.textContent = q.q; u.a.textContent = ""; u.n.textContent = `${r.right} doğru / ${r.asked}`; u.st.textContent = "Soruyor…";
    await new Promise(res => Voice.question(q, { rate: App.rateForCard(card), onend: res }));
    for (let tries = 0; live();) {
      u.st.textContent = said.length ? "🎙️ Kalanını söyle" : "🎙️ Dinliyor";
      await new Promise(res => setTimeout(res, 300)); if (!live()) return;
      const got = await this.hear(); if (!live()) return;
      if (got.error) {
        if (!Speech.micUsable()) { u.st.textContent = Speech.sttErrorMessage(got.error); return; }
        if (++r.silent >= 3) { u.st.textContent = "Seni duyamadım, bekliyorum. Devam için Tekrar sor'a dokun."; return; }
        return this.askNow();
      }
      r.silent = 0;
      const t = Speech.normalize(got.alts[0]);
      if (/^(please )?(stop|finish|exit)$/.test(t)) return this.end();
      if (/^(next|skip|next question)$/.test(t)) { r.i++; return this.askNow(); }
      if (/\b(repeat|say (it|that) again)\b/.test(t) || t === "again") return this.askNow();
      const answers = App.answersOf(q), dont = /\b(dont know|do not know|no idea|not sure)\b/.test(t);
      let res = Speech.matchAnswer(got.alts, answers, q);
      if (!res.match && said.length) { const r2 = Speech.matchAnswer(got.alts.map(a => [...said, a].join(" and ")), answers, q); if (r2.match || r2.have > res.have) res = r2; }
      if (!dont && !res.match && !res.opposite && res.have > 0) { said.push(got.alts[0]); await this.say(`${res.need - res.have} more.`); continue; }
      if (!dont && !res.match && tries++ < 1) { u.st.textContent = `Duyulan: “${got.alts[0]}”`; await this.say("Try again."); continue; }
      r.asked++; if (res.match) r.right++;
      await App.gradeCard(q.id, res.match, { spoken: res.match });
      await App.logAttempt({ qid: q.id, mode: "voice", heard: got.alts[0], expected: answers[0], verdict: res.match ? res.tier : dont ? "bilmiyorum" : "eşleşmedi" });
      if (!live()) return;
      u.st.textContent = res.match ? "✅ Doğru" : "Cevap:"; u.a.textContent = Voice.answerText(q);
      await this.say(res.match ? "Correct." : "The answer is"); if (!live()) return;
      if (!res.match) { await this.say(null, q); if (!live()) return; r.list.splice(Math.min(r.list.length, r.i + 4), 0, q); }
      await new Promise(x => setTimeout(x, 900)); if (!live()) return;
      r.i++; return this.askNow();
    }
  },
  async end() {
    const r = this.run; if (!r) return;
    document.removeEventListener("visibilitychange", r.onVis);
    await this.stop();
    UI.toast(`${r.asked} soruda ${r.right} doğru`);
    this.render(this.root);
  }
};
