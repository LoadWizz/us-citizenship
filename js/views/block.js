/* =========================================================================
 * views/block.js — Konu ekranı (BlockView) + konu sınavı (BlockTestView)
 *
 * İki aşamalı konu akışı:
 *   Bilingual kullanıcı: Blok Sınavı (TR+EN, %85) → İngilizce Mührü (salt EN, %85)
 *   EN-only kullanıcı  : Blok Sınavı zaten İngilizce → geçince iki kapı birden kapanır.
 * Sınav soruları HER SEFERİNDE karışık sırada (sıra ezberini önler).
 * ========================================================================= */
"use strict";

const BlockView = {
  async render(root) {
    const { h } = UI;
    const block = Blocks.byId(App.selectedBlock || 1);
    if (!block) { UI.navigate("/home"); return; }
    const st = await Blocks.getState(block.id);
    const cards = await App.cards();
    const m = Blocks.masteryOf(block, cards);
    const bilingual = App.isBilingual();
    const need = Blocks.passNeed(Blocks.questions(block).filter(q => App.hasAnswer(q)).length);

    /* soru noktaları: gri=görülmedi, sarı=çalışılıyor, yeşil=ustalaşıldı */
    const dots = block.ids.map(id => {
      const q = QUESTIONS.find(x => x.id === id);
      const c = cards.get(id);
      const cls = SRS.isMastered(c) ? "qdot-mastered" : (c && c.seen > 0 ? "qdot-seen" : "qdot-new");
      return h("button", { class: `qdot ${cls}`, title: q.q, onclick: () => ProgressView.showDetail(q, c) }, String(id));
    });

    const steps = [
      { done: m.seen === m.total, label: "Soruları çalış", sub: `${m.seen}/${m.total} görüldü` },
      { done: st.status === "test_passed" || st.status === "sealed",
        label: bilingual ? "Konu sınavı (Türkçe destekli)" : "Konu sınavı",
        sub: st.bestTest ? `en iyi sonuç: ${st.bestTest.score}/${st.bestTest.total} · geçmek için ${need}` : `geçmek için ${need} doğru` },
      { done: st.status === "sealed",
        label: "İngilizce sınav",
        sub: st.bestSeal ? `en iyi sonuç: ${st.bestSeal.score}/${st.bestSeal.total}` : `geçmek için ${need} doğru` }
    ];
    const visibleSteps = bilingual ? steps : [steps[0], { ...steps[2], label: "Konu sınavı", sub: steps[1].sub }];

    root.appendChild(h("div", { class: "page" },
      h("div", { class: "study-top" },
        h("button", { class: "btn btn-ghost small-btn", onclick: () => UI.navigate("/home") }, "← Konular"),
        h("span", { class: "muted" }, `Konu ${block.id}/${BLOCKS.length}`),
        h("span", { style: { width: "52px" } })),

      h("div", { class: "card" },
        h("div", { class: "block-head" },
          h("span", { class: "block-icon-big" }, st.status === "sealed" ? "🏅" : block.icon),
          h("div", {},
            h("h2", { style: { margin: 0 } }, block.name),
            h("p", { class: "muted small", style: { margin: "2px 0 0" } }, block.desc))),
        h("div", { class: "seal-steps" },
          visibleSteps.map((s, i) => h("div", { class: `seal-step ${s.done ? "step-done" : ""}` },
            h("span", { class: "step-mark" }, s.done ? "✓" : String(i + 1)),
            h("div", {},
              h("div", { class: "step-label" }, s.label),
              h("div", { class: "small muted" }, s.sub)))))),

      h("button", { class: "btn btn-primary btn-big", onclick: () => { StudyView.targetBlock = block.id; UI.navigate("/study"); } },
        `▶ Bu konuyu çalış`),

      st.status !== "sealed" ? h("button", {
        class: "btn btn-outline btn-big",
        onclick: () => { App.selectedBlock = block.id; App.testMode = "test"; UI.navigate("/blocktest"); }
      }, "📝 Konu sınavına gir") : null,

      (bilingual && (st.status === "test_passed")) ? h("button", {
        class: "btn btn-seal btn-big",
        onclick: () => { App.selectedBlock = block.id; App.testMode = "seal"; UI.navigate("/blocktest"); }
      }, "🇺🇸 İngilizce sınava gir") : null,

      st.status === "sealed" ? h("div", { class: "card sealed-banner" },
        "🏅 Bu konu tamamlandı", h("div", { class: "small muted" }, `${UI.fmtDate(st.sealedAt)} · İngilizce testte ${st.bestSeal ? st.bestSeal.score + "/" + st.bestSeal.total : ""}`)) : null,

      h("div", { class: "card" },
        h("h3", {}, "Sorular"),
        h("p", { class: "small muted" }, "Yeşil: biliyorsun (3 ayrı gün sesle doğru). Sarı: çalışıyorsun. Gri: yeni."),
        h("div", { class: "qdot-grid" }, dots))
    ));
  }
};

const BlockTestView = {
  s: null,
  leave() { this.s = null; Recorder.cancel(); },

  async render(root) {
    const { h } = UI;
    this.root = root;
    const mode = App.testMode || "test";           // test | seal | mixed
    const block = mode === "mixed" ? null : Blocks.byId(App.selectedBlock || 1);

    /* Soru havuzu */
    let pool;
    if (mode === "drill") {
      /* 🎯 En zor 10 sorun (Pro): en zayıf 10 soru — hedefli tekrar */
      const cards = await App.cards();
      pool = QUESTIONS
        .map(q => ({ q, w: SRS.weaknessScore(cards.get(q.id)), seen: (cards.get(q.id) || {}).seen || 0 }))
        .filter(x => x.seen > 0 && App.inList(x.q) && App.hasAnswer(x.q))
        .sort((a, b) => b.w - a.w)
        .slice(0, 10)
        .map(x => x.q);
      if (pool.length < 3) { UI.toast("Bunun için önce biraz çalış — yeterli veri yok"); UI.navigate("/home"); return; }
    } else if (mode === "mixed") {
      const ids = (await Blocks.sealedQuestionIds()).filter(id => App.pool().some(q => q.id === id));
      if (!ids.length) { UI.navigate("/home"); return; }
      const cards = await App.cards();
      /* zayıflık ağırlıklı 10 soru */
      const weighted = ids.map(id => ({ id, w: 1 + SRS.weaknessScore(cards.get(id)) }));
      pool = [];
      for (let k = 0; k < Math.min(10, weighted.length); k++) {
        const total = weighted.reduce((s, x) => s + x.w, 0);
        let r = Math.random() * total, idx = 0;
        for (; idx < weighted.length; idx++) { r -= weighted[idx].w; if (r <= 0) break; }
        idx = Math.min(idx, weighted.length - 1);
        pool.push(QUESTIONS.find(q => q.id === weighted[idx].id));
        weighted.splice(idx, 1);
      }
    } else {
      pool = Blocks.questions(block).filter(q => App.hasAnswer(q));
      /* her seferinde karışık sıra */
      pool = [...pool];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }

    /* Mühür testi + EN-only mod = salt İngilizce sunum */
    const enOnly = mode === "seal" || !App.isBilingual();
    this.s = { mode, block, pool, idx: 0, correct: 0, wrong: 0, items: [], enOnly, startedAt: Date.now() };
    this.isPractice = mode === "mixed" || mode === "drill"; // blok durumu değiştirmez
    this.renderQuestion();
  },

  renderQuestion() {
    const { h } = UI;
    const s = this.s;
    const root = this.root;
    root.innerHTML = "";
    Speech.stopSpeaking();
    Speech.stopListening();

    if (s.idx >= s.pool.length) return this.renderResult();

    const q = s.pool[s.idx];
    const natHTML = s.enOnly ? null : Lang.qHTMLNative(q, "tr");

    const title = s.mode === "mixed" ? "🔀 Karma Tekrar"
      : s.mode === "drill" ? "🎯 En zor 10 sorun"
      : s.mode === "seal" ? `🇺🇸 ${s.block.name}: İngilizce sınav`
      : `📝 ${s.block.name}: Konu sınavı`;

    const answerArea = h("div", { id: "answer-area" });
    const box = AnswerBox.mount(q, { mode: s.mode || "topic",
      onDone: r => this.mark(q, r.ok, r),
      onGiveUp: () => this.reveal(q, answerArea) });
    answerArea.appendChild(box.el);

    root.appendChild(h("div", { class: "page" },
      h("div", { class: "study-top" },
        h("button", { class: "btn btn-ghost small-btn", onclick: () => { if (confirm("Sınavı iptal et?")) UI.navigate(s.block ? "/block" : "/home"); } }, "✕"),
        h("span", { class: "muted small" }, title),
        h("span", { class: "muted" }, `${s.idx + 1}/${s.pool.length}`)),
      h("div", { class: "progressbar" }, h("div", { class: "progressbar-fill", style: { width: `${(s.idx / s.pool.length) * 100}%` } })),
      !this.isPractice ? h("div", { class: "score-strip" },
        h("span", { class: "ok" }, `✓ ${s.correct}`),
        h("span", { class: "muted" }, `geçmek için ${Blocks.passNeed(s.pool.length)}`),
        h("span", { class: "fail" }, `✗ ${s.wrong}`)) : null,
      h("div", { class: "card qcard" },
        natHTML ? h("div", { class: "qtext qtext-native", lang: "tr", html: natHTML }) : null,
        h("div", { class: `qtext ${natHTML ? "qtext-en-second" : ""}`, lang: "en", html: Lang.qHTMLEn(q) }),
        h("div", { class: "step-btns" },
          Speech.ttsAvailable ? h("button", { class: "btn btn-outline", "data-key": "r", onclick: () => { Speech.stopListening(); this.speakQ(q); } }, "🔊 Soruyu dinle") : null)),
      answerArea
    ));
    UI.tapGuard(answerArea);

    if (App.settings.autoTTS && Speech.ttsAvailable) this.speakQ(q);
  },

  speakQ(q) {
    const parts = [];
    if (!this.s.enOnly) {
      const n = Lang.native(q, "tr");
      if (n) parts.push({ text: n.q, lang: "tr", rate: App.rateFor("tr") });
    }
    parts.push({ text: q.q, lang: "en", rate: App.rateFor("en") });
    Speech.speakSequence(parts);
  },

  async mark(q, correct, r = {}) {
    const s = this.s;
    if (!s) return;
    correct ? s.correct++ : s.wrong++;
    s.items.push({ id: q.id, correct, bySpeech: !!r.heard });
    s.idx++;
    /* "biliyorsun" sayımı yalnız İngilizce sunumda ve sesle */
    await App.gradeCard(q.id, correct, { spoken: !!r.spoken && s.enOnly, exam: true });
    if (this.s !== s) return;
    if (r.heard || r.self) UI.toast(correct ? "✅ Doğru" : "✗ Yanlış", 900);
    this.renderQuestion();
  },

  reveal(q, area) {
    const { h } = UI;
    area.innerHTML = "";
    UI.tapGuard(area);
    area.append(UI.answerCard(q, { natLang: this.s.enOnly ? null : App.nativeLang() }),
      h("div", { class: "exam-btns" },
        h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => this.mark(q, false) }, "Bilemedim, devam"),
        h("button", { class: "btn btn-ghost", onclick: () => this.mark(q, true) }, "Doğru söylemiştim, mikrofon anlamadı")));
  },

  async renderResult() {
    const { h } = UI;
    const s = this.s;
    const root = this.root;
    root.innerHTML = "";
    Speech.stopSpeaking();

    const total = s.pool.length;
    const need = Blocks.passNeed(total);
    const ok = Blocks.passed(s.correct, total);

    /* blok durumunu işle */
    let outcome = null;
    if (s.mode === "test") {
      outcome = App.isBilingual()
        ? await Blocks.recordResult(s.block.id, "test", s.correct, total)
        : await Blocks.recordEnModeResult(s.block.id, s.correct, total);
    } else if (s.mode === "seal") {
      outcome = await Blocks.recordResult(s.block.id, "seal", s.correct, total);
    }

    await DB.addExam({
      date: new Date().toISOString(),
      type: this.isPractice ? s.mode : (s.mode === "seal" || !App.isBilingual() ? "seal" : "block"),
      blockId: s.block ? s.block.id : null,
      blockName: s.block ? s.block.name : null,
      score: s.correct, wrong: s.wrong, total, asked: total,
      passed: this.isPractice ? null : ok,
      items: s.items,
      durationSec: Math.round((Date.now() - s.startedAt) / 1000)
    });
    await DB.markToday();

    const sealedNow = outcome && outcome.sealedNow;
    const unlockedNext = outcome && outcome.unlockedNext;
    const nextBlock = s.block ? Blocks.byId(s.block.id + 1) : null;
    const wrongItems = s.items.filter(i => !i.correct);

    root.appendChild(h("div", { class: "page" },
      h("div", { class: `result-banner ${this.isPractice ? "" : (ok ? "pass" : "fail-bg")}` },
        h("div", { class: "big-emoji" }, s.mode === "mixed" ? "🔀" : s.mode === "drill" ? "🎯" : (sealedNow ? "🏅" : ok ? "🎉" : "💪")),
        h("h1", {}, s.mode === "mixed" ? "Karma tekrar bitti"
          : s.mode === "drill" ? "Tekrar bitti"
          : sealedNow ? "Konu tamamlandı"
          : ok ? (s.mode === "seal" ? "Konu tamamlandı" : "Geçtin") : "Bu sefer olmadı"),
        h("p", { class: "result-score" }, `${s.correct}/${total} doğru`,
          !this.isPractice ? ` · geçmek için ${need}` : ""),
        !this.isPractice && !ok ? h("p", { class: "small" },
          `${need - s.correct} doğru daha gerekiyordu. Yanlışların çalışmada yeniden gelecek.`) : null,
        unlockedNext && nextBlock ? h("p", { class: "unlock-note" }, `Sıradaki konu: ${nextBlock.icon} ${nextBlock.name}`) : null,
        (ok && s.mode === "test" && App.isBilingual() && !sealedNow) ? h("p", { class: "small" },
          "Şimdi aynı soruları yalnız İngilizce cevapla. Bunu da geçince konu tamamlanır.") : null),

      wrongItems.length ? h("div", { class: "card" },
        h("h3", {}, "Yanlışların"),
        wrongItems.map(i => {
          const q = QUESTIONS.find(x => x.id === i.id);
          return h("div", { class: "wrong-item" },
            h("b", {}, `#${q.id} `), q.q,
            h("div", { class: "small ok" }, "→ " + effectiveAnswers(q, App.settings.officials).slice(0, 2).join(" / ")));
        })) : null,

      (ok && s.mode === "test" && App.isBilingual() && !sealedNow)
        ? h("button", { class: "btn btn-seal btn-big", onclick: () => { App.testMode = "seal"; this.render(this.root); } }, "🇺🇸 İngilizce sınava geç")
        : null,
      (!ok && !this.isPractice)
        ? h("button", { class: "btn btn-primary btn-big", onclick: () => this.render(this.root) }, "🔄 Tekrar Dene (karışık sıra)")
        : null,
      (sealedNow && nextBlock)
        ? h("button", { class: "btn btn-primary btn-big", onclick: () => { App.selectedBlock = nextBlock.id; UI.navigate("/block"); } }, `→ Sıradaki konu: ${nextBlock.name}`)
        : null,
      h("button", { class: "btn btn-ghost", onclick: () => UI.navigate("/home") }, "← Ana sayfa")
    ));
  }
};
