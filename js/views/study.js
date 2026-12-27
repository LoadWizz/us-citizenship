/* =========================================================================
 * views/study.js — Çalışma: öğret, sonra sor
 *
 * ÖĞRET (yeni soru, PLAN 4A):
 *   1) Memur sorar, yazı yok. "Sence ne?" 4 saniye tahmin
 *   2) Türkçe anlam, anahtar kelime renkli
 *   3) Bağ (resim ya da kısa ipucu) + cevap iki kez sesli
 *   4) Her şey kapanır, sen söylersin
 *   Buradaki "Devam" düğmeleri hiçbir şeyi DOĞRU SAYMAZ.
 *
 * SOR: yeni sorular 3 kez, tekrarlar 1 kez doğru söylenene kadar sorulur;
 *   aynı soru araya başka soru girmeden gelmez. Günün ilk sonucu tekrar
 *   gününü belirler. Bilinemeyince "Ne oldu?" sorulur, her sebebe ayrı çalışma.
 * ========================================================================= */
"use strict";

const StudyView = {
  mode: "auto",            // auto | new | review | extra | free | sample
  targetBlock: null,
  sampleIds: [],           // yalnız "sample": onay bekleyen sesli örnek
  MAX_TRIES: 6,

  leave() { clearTimeout(this.timer); this.timer = null; if (this.kara) Karaoke.stop(this.kara); this.kara = null; Recorder.cancel(); this.alive = false; },
  stopAll() { clearTimeout(this.timer); this.timer = null; if (this.kara) Karaoke.stop(this.kara); Speech.stopSpeaking(); Speech.stopListening(); },

  qText(q) { const n = Lang.native(q, "tr"); return App.settings.nativeCivics && n ? n.q : q.q; },
  ask(q, card, onend) {
    if (App.settings.nativeCivics) return Voice.turkish(this.qText(q), { onend });
    return Karaoke.play(this.kara, { rate: App.rateForCard(card), clip: Media.clip(q.id, "q"), onend });
  },

  async render(root) {
    const { h } = UI;
    this.root = root; this.alive = true; this.transitioned = false;
    const mode = this.mode; this.mode = "auto";
    this.free = mode === "free";
    this.stats = { asked: 0, right: 0, taught: 0 };
    this.queue = []; this.tIdx = 0;
    Media.newSession(mode === "sample" ? this.sampleVoice : null);

    if (this.free) {
      const cards = await App.cards();
      const seen = App.pool().filter(q => cards.get(q.id).seen > 0);
      this.teach = [];
      this.queue = App.shuffle(seen).slice(0, 20).map(q => ({ q, left: 1, tries: 0 }));
    } else if (mode === "sample") {
      this.teach = this.sampleIds.map(id => QUESTIONS.find(q => q.id === id)).filter(q => q && App.hasAnswer(q));
    } else {
      const { teach, review } = await App.buildStudyQueues({ blockId: this.targetBlock, extra: mode === "extra" || !!this.targetBlock });
      this.teach = mode === "review" ? [] : teach;
      this.queue = mode === "new" || mode === "extra" ? [] : review.map(q => ({ q, left: 1, tries: 0 }));
    }
    this.total = this.teach.length;
    if (!this.teach.length && !this.queue.length) return this.renderEmpty();
    this.renderNext();
  },

  async renderEmpty() {
    const { h } = UI;
    const st = await App.planStats();
    this.targetBlock = null;
    this.root.appendChild(h("div", { class: "page center-page" },
      h("div", { class: "big-emoji" }, "✅"),
      h("h2", {}, "Bugünlük bitti"),
      h("p", { class: "muted" }, st.newCount ? "Bugünün yeni soruları ve tekrarları tamam. Yarın devam." : "Bütün soruları gördün. Günü gelen soru yok."),
      st.newCount ? h("button", { class: "btn btn-outline btn-big", onclick: () => this.again("extra") }, `${Math.min(App.settings.newPerDay, st.newCount)} yeni soru daha öğren`) : null,
      st.seen ? h("button", { class: "btn btn-outline btn-big", onclick: () => this.again("free") }, "Karışık 20 soru tekrar et") : null,
      h("button", { class: "btn btn-ghost", onclick: () => UI.navigate("/home") }, "← Ana sayfa")));
  },
  again(mode) { this.mode = mode; this.root.innerHTML = ""; this.render(this.root); },

  renderNext() {
    this.stopAll();
    if (!this.alive) return;
    if (this.tIdx < this.teach.length) return this.renderTeach(this.teach[this.tIdx]);
    if (this.stats.taught && !this.transitioned) { this.transitioned = true; return this.renderTransition(); }
    if (this.queue.length) return this.renderRecall(this.queue.shift());
    this.transitioned = false;
    return this.renderSummary();
  },

  topBar(label, frac) {
    const { h } = UI;
    return [
      h("div", { class: "study-top" },
        h("button", { class: "btn btn-ghost small-btn", onclick: () => { this.targetBlock = null; UI.navigate("/home"); } }, "← Çık"),
        h("span", { class: "muted" }, label),
        h("span", { style: { width: "52px" } })),
      h("div", { class: "progressbar" }, h("div", { class: "progressbar-fill", style: { width: `${Math.round(frac * 100)}%` } }))
    ];
  },

  officerRow(text) {
    const { h } = UI;
    const o = Media.officer();
    return h("div", { class: "officer-row" },
      o && o.img ? h("img", { class: "officer-img", src: o.img, alt: "" }) : h("span", { class: "officer-img officer-none", "aria-hidden": "true" }, "👤"),
      h("span", { class: "muted small" }, text,
        o && o.img ? h("span", { class: "ai-note" }, "Yapay zekâ ile yapıldı, resmî değildir") : null));
  },

  /* ================= ÖĞRET ================= */
  renderTeach(q) {
    const { h } = UI;
    const root = this.root;
    root.innerHTML = "";
    const nat = Lang.native(q, "tr");
    const showTr = App.isBilingual() || App.settings.nativeCivics;
    const stage = h("div", { class: "teach-stage" });
    root.appendChild(h("div", { class: "page" }, ...this.topBar(`Yeni soru ${this.tIdx + 1} / ${this.teach.length}`, this.tIdx / this.teach.length), stage));
    const put = (...els) => { this.stopAll(); stage.innerHTML = ""; els.flat().filter(Boolean).forEach(e => stage.appendChild(e)); UI.tapGuard(stage, 350); };
    const next = (label, fn) => h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: fn }, label);
    const replay = fn => Voice.available() ? h("button", { class: "btn btn-outline btn-big", "data-key": "r", onclick: fn }, "🔊 Tekrar dinle") : null;
    this.kara = Karaoke.line(this.qText(q), App.settings.nativeCivics ? {} : { cue: CUES[q.id], cat: q.cat });

    /* 1) yalnız ses + tahmin */
    const step1 = () => {
      const guess = h("div", { class: "guess" });
      const startGuess = () => {
        if (!this.alive || guess.firstChild) return;
        guess.appendChild(h("h2", {}, "Sence cevap ne?"));
        guess.appendChild(h("div", { class: "guess-bar" }, h("div", { class: "guess-fill" })));
        this.timer = setTimeout(step2, 4000);
      };
      const speak = () => { clearTimeout(this.timer); guess.innerHTML = ""; this.ask(q, null, startGuess); };
      put(h("div", { class: "card qcard center" }, this.officerRow("Memur soruyor. Yalnız dinle."), guess),
        replay(speak), next("Anlamını göster →", step2));
      speak();
    };

    /* 2) anlam */
    const step2 = () => {
      const kara = Karaoke.line(this.qText(q), App.settings.nativeCivics ? {} : { cue: CUES[q.id], cat: q.cat });
      const speakTr = () => { if (nat && showTr) Voice.turkish(nat.q, { clip: (Media.of(q.id) || {}).tr }); };
      put(h("div", { class: "card qcard" },
          h("div", { class: "qtext", lang: App.settings.nativeCivics ? "tr" : "en" }, kara.el),
          nat && showTr && !App.settings.nativeCivics ? h("div", { class: "qtext qtext-native", lang: "tr", html: Lang.qHTMLNative(q, "tr") }) : null,
          !App.settings.nativeCivics ? h("p", { class: "small muted" }, "Renkli kelimeleri duyunca bu soru olduğunu anla.") : null),
        h("div", { class: "step-btns" },
          h("button", { class: "btn btn-outline", "data-key": "r", onclick: () => { this.kara = kara; this.ask(q, null); } }, "🔊 Soruyu dinle")),
        next("Cevabı öğren →", step3));
      speakTr();
    };

    /* 3) bağ + cevap iki kez */
    const step3 = () => {
      const twice = () => Voice.answer(q, { onend: () => { this.timer = setTimeout(() => this.alive && Voice.answer(q), 700); } });
      const speak = () => { clearTimeout(this.timer); App.settings.nativeCivics ? this.speakNative(q) : twice(); };
      put(this.linkCard(q), UI.answerCard(q, { natLang: showTr ? "tr" : null }),
        FREQ.noteOf(q.id) ? h("div", { class: "leverage-line" }, "💡 " + FREQ.noteOf(q.id)) : null,
        replay(speak), next("Şimdi ben söyleyeyim →", step4));
      speak();
    };

    /* 4) her şey kapanır, sen söylersin */
    const step4 = () => {
      const after = (ok) => {
        this.stats.taught++;
        this.queue.push({ q, left: ok ? 2 : 3, tries: 0, isNew: true });
        this.tIdx++;
        this.renderNext();
      };
      const box = AnswerBox.mount(q, { mode: "teach",
        onDone: r => r.ok ? put(h("div", { class: "verdict verdict-ok" }, "✅ Oldu"), UI.answerCard(q, { natLang: showTr ? "tr" : null }), next("Devam →", () => after(true)))
                          : step3(),
        onGiveUp: () => put(UI.answerCard(q, { natLang: showTr ? "tr" : null }), h("p", { class: "small muted center" }, "Sorun değil. Birazdan yine soracağım."),
          h("button", { class: "btn btn-outline btn-big", onclick: step4 }, "Bir daha deneyeyim"), next("Devam →", () => after(false))) });
      put(h("div", { class: "card qcard" }, h("div", { class: "qtext", lang: App.settings.nativeCivics ? "tr" : "en" }, this.qText(q)), h("p", { class: "muted" }, "Cevabı şimdi sen söyle.")), box.el);
      this.timer = setTimeout(() => box.listen(), 400);
    };
    step1();
  },

  speakNative(q) {
    const n = Lang.native(q, "tr"), pairs = Lang.answerPairs(q, App.settings.officials, "tr");
    const list = (pairs.some(p => p.best) ? pairs.filter(p => p.best) : pairs);
    if (n) Voice.turkish(list.map(p => p.nat || p.en).join(". "));
  },

  /* Tek araç: üretilmiş sahne/resim > çizim > kısa ipucu */
  linkCard(q) {
    const { h } = UI;
    const sc = Media.scene(q.id), img = Media.image(q.id), mn = MNEMO.of(q.id);
    const text = sc && sc.text ? sc.text : q.hook;
    const pic = img ? h("img", { class: "scene-img", src: img, alt: (sc && sc.alt) || "" })
      : mn ? h("div", { class: "mnemo-card", html: mn.svg }) : null;
    const clip = Media.sceneClip(q.id);
    return h("div", { class: "card link-card" }, pic, h("div", { class: "link-text" }, text),
      clip ? h("button", { class: "btn btn-outline btn-small", onclick: () => Voice.turkish(text, { clip }) }, "🔊 Dinle") : null);
  },

  /* ================= GEÇİŞ ================= */
  renderTransition() {
    const { h } = UI;
    this.root.innerHTML = "";
    this.queue = this.spread(this.queue);
    const nw = this.queue.filter(x => x.isNew).length, old = this.queue.length - nw;
    this.root.appendChild(h("div", { class: "page center-page" },
      h("h2", {}, "Şimdi sen söyle"),
      h("p", { class: "muted" }, `${nw} yeni soru${old ? ` ve ${old} tekrar` : ""}. ${App.settings.nativeCivics ? "" : "Bundan sonrası yalnız İngilizce. "}Yeni soruları araya başka sorular girerek birkaç kez soracağım.`),
      h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => this.renderNext() }, "Başla"),
      h("button", { class: "btn btn-ghost", onclick: () => UI.navigate("/home") }, "Sonra")));
  },
  /* Yeni soruları tekrarların arasına dağıt */
  spread(list) {
    const nw = App.shuffle(list.filter(x => x.isNew)), old = list.filter(x => !x.isNew), out = [];
    while (nw.length || old.length) { if (nw.length) out.push(nw.shift()); if (old.length) out.push(old.shift()); }
    return out;
  },

  /* ================= SOR ================= */
  async renderRecall(item) {
    const { h } = UI;
    const { q } = item;
    const root = this.root;
    root.innerHTML = "";
    const card = (await App.cards()).get(q.id);
    if (!this.alive) return;
    item.tries++;
    this.stats.asked++;
    this.kara = Karaoke.line(this.qText(q), App.settings.nativeCivics ? {} : { cue: CUES[q.id], cat: q.cat });
    const textBox = h("div", { class: "qtext", lang: App.settings.nativeCivics ? "tr" : "en" }, this.kara.el);
    const hideText = card.state === "review" && card.stage >= 2 && Voice.available() && !App.settings.nativeCivics;
    const showBtn = h("button", { class: "btn btn-ghost small-btn", "data-key": "t", onclick: () => { textBox.style.display = ""; showBtn.remove(); } }, "Yazısını göster");
    if (hideText) textBox.style.display = "none";
    const area = h("div", { id: "answer-area" });
    const box = AnswerBox.mount(q, { mode: this.free ? "free" : "study",
      onDone: r => this.result(item, area, r),
      onGiveUp: st => this.result(item, area, { ok: false, spoken: false, gaveUp: true, heard: st.lastHeard, confusedWith: st.confusedWith }) });
    area.appendChild(box.el);
    const speak = () => { Speech.stopListening(); this.ask(q, card, () => { this.timer = setTimeout(() => box.listen(), 350); }); };
    const left = this.queue.length + 1;
    root.appendChild(h("div", { class: "page" },
      ...this.topBar(`Kalan ${left}`, this.stats.asked / (this.stats.asked + left)),
      h("div", { class: "card qcard" },
        this.officerRow(hideText ? "Bu soruyu iyi biliyorsun. Yalnız dinle." : "Memur soruyor"),
        textBox, hideText ? showBtn : null,
        Voice.available() ? h("button", { class: "btn btn-outline small-btn", "data-key": "r", onclick: speak }, "🔊 Tekrar dinle") : null),
      area));
    UI.tapGuard(area);
    if (App.settings.autoTTS && Voice.available()) speak();
  },

  async result(item, area, r) {
    const { h } = UI;
    const { q } = item;
    this.stopAll();
    /* günün ilk sonucu tekrar gününü belirler; aynı gün doğrular ileri atlatmaz (srs.js) */
    await App.gradeCard(q.id, r.ok, { spoken: r.spoken });
    if (!this.alive) return;
    if (r.ok) { this.stats.right++; item.left--; } else item.left = Math.max(item.left, 1);
    if (r.gaveUp) await App.logAttempt({ qid: q.id, mode: "study", verdict: "gösterildi" });
    if (item.left > 0 && item.tries < this.MAX_TRIES) this.queue.splice(Math.min(this.queue.length, 3 + Math.floor(Math.random() * 2)), 0, item);

    area.innerHTML = "";
    const go = h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => this.renderNext() }, "Devam →");
    const nat = App.settings.nativeCivics ? "tr" : null;
    if (r.ok) {
      const more = item.left > 0 && !this.free ? h("p", { class: "small muted center" }, `Bugün ${item.left} kez daha soracağım.`) : null;
      area.append(...[h("div", { class: "verdict verdict-ok" }, "✅ Doğru"), r.tier === "yakın" ? this.pronCard(q, r.matched, r.heard) : null,
        r.self ? null : UI.answerCard(q, { natLang: nat }), more, go].filter(Boolean));
      UI.tapGuard(area, 250);
      return;
    }
    const fix = h("div", {});
    const why = (key, label, fn) => h("button", { class: "btn btn-outline", onclick: async (e) => {
      e.target.parentNode.querySelectorAll(".btn").forEach(b => b.classList.toggle("chosen", b === e.target));
      await App.logAttempt({ qid: q.id, mode: "study", verdict: "sebep", why: key });
      this.stopAll(); fix.innerHTML = ""; fn().filter(Boolean).forEach(x => fix.appendChild(x));
    } }, label);
    area.append(
      h("div", { class: "verdict verdict-no" }, "Cevap bu:"),
      UI.answerCard(q, { natLang: nat }),
      Voice.available() ? h("button", { class: "btn btn-outline btn-big", "data-key": "r", onclick: () => App.settings.nativeCivics ? this.speakNative(q) : Voice.answer(q) }, "🔊 Cevabı dinle") : "",
      h("div", { class: "card" }, h("h3", {}, "Ne oldu?"),
        h("div", { class: "why-grid" },
          why("soru", "Soruyu anlamadım", () => this.fixQuestion(q)),
          why("hatırlama", "Aklıma gelmedi", () => [this.linkCard(q)]),
          why("karışma", "Karıştırdım", () => this.fixConfusion(q, r.confusedWith)),
          why("söyleyiş", "Söyleyemedim", () => [this.pronCard(q, Lang.speakableAnswers(q, App.settings.officials)[0], null)])), fix),
      h("p", { class: "small muted center" }, this.free ? "" : "Bu soruyu birazdan ve yarın yine soracağım."), go);
    UI.tapGuard(area);
  },

  fixQuestion(q) {
    const { h } = UI;
    const nat = Lang.native(q, "tr"), k = Karaoke.line(q.q, { cue: CUES[q.id], cat: q.cat });
    return [h("div", { class: "fix-card" },
      h("div", { class: "qtext", lang: "en" }, k.el),
      nat ? h("div", { class: "qtext-native", lang: "tr", html: Lang.qHTMLNative(q, "tr") }) : null,
      h("p", { class: "small muted" }, "Renkli kelimeler soruyu tanıtır."),
      h("button", { class: "btn btn-outline", onclick: () => Karaoke.play(k, { rate: Math.min(0.65, App.settings.ttsRate), clip: Media.clip(q.id, "q") }) }, "🐢 Yavaş dinle"))];
  },
  fixConfusion(q, otherId) {
    const { h } = UI;
    const other = otherId ? QUESTIONS.find(x => x.id === otherId) : null;
    const row = (x, mark) => h("div", { class: "pair " + (mark ? "pair-on" : "") },
      h("div", { lang: "en", html: Lang.qHTMLEn(x) }), h("b", { lang: "en" }, Lang.speakableAnswers(x, App.settings.officials).slice(0, 2).join(" / ")));
    if (other) return [h("div", { class: "fix-card" }, h("p", { class: "small muted" }, "Söylediğin, ikinci sorunun cevabı. Renkli kelimelere bak:"), row(q, true), row(other, false))];
    const note = FREQ.noteOf(q.id);
    return [h("div", { class: "fix-card" }, row(q, true), h("p", { class: "small" }, note ? "💡 " + note : q.hook))];
  },
  pronCard(q, target, heard) {
    const { h } = UI;
    const text = Speech.speakable(target);
    const hard = text.replace(/[^A-Za-z' ]/g, " ").split(/\s+/).sort((a, b) => b.length - a.length)[0] || text;
    const status = h("div", { class: "speech-status" });
    const tryIt = () => {
      status.textContent = "🎙️ Şimdi söyle…";
      Speech.listen({
        onResult: alts => { const r = Speech.matchLoose(alts, [text]); status.textContent = r.match && r.tier === "tam" ? "Çok iyi." : r.match ? "İyi. Bir kez daha dene." : `Duyulan: “${alts[0]}”. Yavaş dinleyip tekrar söyle.`; },
        onError: err => { status.textContent = Speech.sttErrorMessage(err); }
      });
    };
    return h("div", { class: "card pron-card" },
      h("b", {}, "Söyleyiş"), heard ? h("span", { class: "small muted" }, ` Duyulan: “${heard}”`) : null,
      h("div", { class: "pron-word", lang: "en" }, text),
      h("div", { class: "pron-syll", lang: "en" }, Speech.syllabify(hard)),
      h("div", { class: "step-btns" },
        Voice.available() ? h("button", { class: "btn btn-outline small-btn", onclick: () => Voice.say(text, { rate: 0.55, clip: Lang.speakableAnswers(q, App.settings.officials).length === 1 ? Media.answerClip(q) : null }) }, "🐢 Yavaş dinle") : null,
        Speech.micUsable() ? h("button", { class: "btn btn-outline small-btn", onclick: tryIt }, "🎤 Dene") : null),
      status);
  },

  /* ================= ÖZET ================= */
  async renderSummary() {
    const { h } = UI;
    this.root.innerHTML = "";
    const s = this.stats, st = await App.planStats();
    const block = this.targetBlock ? Blocks.byId(this.targetBlock) : null;
    this.targetBlock = null;
    this.root.appendChild(h("div", { class: "page center-page" },
      h("div", { class: "big-emoji" }, "🏁"),
      h("h2", {}, "Bu çalışma bitti"),
      h("p", { class: "muted" }, `${s.taught ? `${s.taught} yeni soru öğrendin. ` : ""}${s.asked} kez sordum, ${s.right} kez doğru söyledin.`),
      s.taught ? h("p", { class: "muted" }, "Bu soruları yarın yine soracağım. Sabah birkaç dakika yeter.") : null,
      st.due ? h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => this.again("review") }, `Günü gelen ${st.due} soru daha var`) : null,
      block ? h("button", { class: "btn btn-outline btn-big", onclick: () => { App.selectedBlock = block.id; UI.navigate("/block"); } }, `${block.name} konusuna dön`) : null,
      h("button", { class: st.due ? "btn btn-ghost" : "btn btn-primary btn-big", onclick: () => UI.navigate("/home") }, "Ana sayfa")));
  }
};
