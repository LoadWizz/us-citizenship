/* =========================================================================
 * views/exam.js — Deneme Sınavı: 20 soru, 12 doğru = geçer, sözlü akış.
 * Gerçekçi mod: 12 doğruya ulaşınca veya 9 yanlış olunca erken biter
 * (gerçek mülakattaki gibi). Sorular zayıf kartlara ve ★ sorulara ağırlıklı.
 * ========================================================================= */
"use strict";

const ExamView = {
  state: null,

  async render(root) {
    const { h } = UI;
    this.root = root;
    this.state = null;

    const R = App.examRules(), short = App.settings.examList === "65";
    root.appendChild(h("div", { class: "page" },
      h("h1", {}, "🎓 Deneme Sınavı"),
      h("div", { class: "card" },
        h("p", {}, short ? `65/20 kuralı: memur kısa listeden ${R.ask} soru sorar.` : `Memur 128 sorudan ${R.ask} tanesini sözlü sorar.`),
        h("ul", { class: "rules" },
          h("li", {}, h("b", {}, `${R.pass} doğru`), " olunca sınavı geçersin."),
          h("li", {}, h("b", {}, `${R.fail} yanlış`), " olunca sınav biter, geçemezsin."),
          h("li", {}, App.settings.listenOnly ? "Soruyu yalnız duyarsın. Gerçek sınavda da yazı yoktur." : "Soru yazılı da görünür. Gerçek sınavda yalnız duyarsın."),
          h("li", {}, AnswerBox.way() === "stt" ? "Cevabı yüksek sesle söyle; uygulama dinler ve değerlendirir."
            : AnswerBox.way() === "record" ? "Bu tarayıcıda ses tanıma yok. Sesini kaydeder, doğrusuyla karşılaştırıp kendin işaretlersin."
            : "Mikrofon yok. Cevabı kendin işaretlersin."),
          App.settings.realisticExam ? null : h("li", {}, `Erken bitirme kapalı: ${R.ask} sorunun hepsi sorulur.`))),
      h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => this.start() }, "Sınavı başlat"),
      h("button", { class: "btn btn-ghost", onclick: () => UI.navigate("/home") }, "← Geri")
    ));
  },

  leave() { if (this.state) { clearInterval(this.state.timerId); clearTimeout(this.state.wait); } this.state = null; Recorder.cancel(); },

  async start() {
    /* Deneme sınavı sözlü ve İngilizce: gerçek sınav böyle. */
    Media.newSession();
    const questions = await App.pickExamQuestions();
    this.state = {
      questions, idx: 0, correct: 0, wrong: 0, rules: App.examRules(),
      items: [], startedAt: Date.now(), qStart: Date.now(), timerId: null, wait: null, viewIdx: null
    };
    this.renderQuestion();
  },

  finishedEarly() {
    const s = this.state;
    if (!App.settings.realisticExam) return false;
    return s.correct >= s.rules.pass || s.wrong >= s.rules.fail;
  },

  /* Üst gezinti: cevaplanan sorular arasında ileri/geri (cevaplar açık kalır).
   * SÜRE tek yerde ve yalnız CANLI soruda gösterilir — cevaplanmış soruya
   * dönüldüğünde süre kutusu hiç yoktur (iki değerin çakışıp "yanıp
   * sönmesi" bitti, 6 Tem). */
  navBar() {
    const { h } = UI;
    const s = this.state;
    const live = s.viewIdx === null;
    const at = live ? s.idx : s.viewIdx;
    const canBack = at > 0;
    const canFwd = !live;
    return h("div", { class: "study-top" },
      h("button", { class: "btn btn-ghost small-btn", onclick: () => { if (confirm("Sınavı iptal et?")) { clearInterval(s.timerId); UI.navigate("/home"); } } }, "✕"),
      h("div", { class: "exam-nav" },
        h("button", { class: "btn btn-ghost small-btn", disabled: !canBack, onclick: () => this.goto(at - 1) }, "‹"),
        h("span", { class: "muted" }, `Soru ${at + 1} / ${s.questions.length}`),
        h("button", { class: "btn btn-ghost small-btn", disabled: !canFwd, onclick: () => this.goto(at + 1) }, "›")),
      live ? h("span", { class: "timer", id: "exam-timer" }, "0:00") : h("span", { style: { width: "52px" } }));
  },

  goto(i) {
    const s = this.state;
    if (i >= s.items.length) { s.viewIdx = null; this.renderQuestion(); }
    else if (i >= 0) { s.viewIdx = i; this.renderAnswered(i); }
  },

  /* Cevaplanmış soruya dönüş: verdiği cevap AÇIK kalır, tekrar sorulmaz */
  renderAnswered(i) {
    const { h } = UI;
    const s = this.state;
    const root = this.root;
    root.innerHTML = "";
    Speech.stopSpeaking();
    Speech.stopListening();
    const it = s.items[i];
    const q = QUESTIONS.find(x => x.id === it.id);
    const answers = effectiveAnswers(q, App.settings.officials);

    root.appendChild(h("div", { class: "page" },
      this.navBar(),
      h("div", { class: "score-strip" },
        h("span", { class: "ok" }, `✓ ${s.correct}`),
        h("span", { class: "muted" }, `geçmek için ${s.rules.pass}`),
        h("span", { class: "fail" }, `✗ ${s.wrong}`)),
      h("div", { class: "card qcard" },
        h("div", { class: "qtext", lang: "en", html: Lang.qHTMLEn(q) })),
      h("div", { class: `verdict ${it.correct ? "verdict-ok" : "verdict-no"}` },
        it.correct ? "✅ Doğru cevapladın" : "✗ Bilemedin"),
      it.heard ? h("p", { class: "small muted center" }, `Senin cevabın: “${it.heard}”`) : null,
      UI.answerCard(q, { natLang: null }),
      Speech.ttsAvailable ? h("button", {
        class: "btn btn-outline btn-big",
        onclick: () => Voice.answer(q)
      }, "🔊 Cevabı dinle") : null,
      h("button", { class: "btn btn-primary btn-big", onclick: () => this.goto(s.items.length) }, "Kaldığın soruya dön →")
    ));
  },

  renderQuestion() {
    const { h } = UI;
    const s = this.state;
    const root = this.root;
    root.innerHTML = "";
    Speech.stopSpeaking();
    Speech.stopListening();
    clearInterval(s.timerId);
    s.viewIdx = null;

    if (s.idx >= s.questions.length || this.finishedEarly()) {
      return this.renderResult();
    }

    const q = s.questions[s.idx];
    const answers = effectiveAnswers(q, App.settings.officials);
    /* geçmişe bakıp dönünce süre SIFIRLANMAZ — soru başına tek başlangıç */
    if (s.qStartIdx !== s.idx) { s.qStart = Date.now(); s.qStartIdx = s.idx; }
    this.kara = Karaoke.line(q.q, { cue: CUES[q.id], cat: q.cat });

    /* Tek, sabit görünümlü GEÇEN süre — renk değiştirmez, yanıp sönmez */
    s.timerId = setInterval(() => {
      const sec = Math.floor((Date.now() - s.qStart) / 1000);
      const el = document.getElementById("exam-timer");
      if (el) el.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    }, 1000);

    const native = App.settings.nativeCivics;
    const card = (App._cardCache || new Map()).get(q.id);
    const textBox = h("div", { class: "qtext", lang: native ? "tr" : "en" }, native ? StudyView.qText(q) : this.kara.el);
    const showBtn = h("button", { class: "btn btn-ghost small-btn", "data-key": "t", onclick: () => { textBox.style.display = ""; showBtn.remove(); } }, "Yazısını göster");
    const hide = App.settings.listenOnly && Voice.available() && !native;
    if (hide) textBox.style.display = "none";
    const answerArea = h("div", { id: "answer-area" });
    const box = AnswerBox.mount(q, { mode: "exam", giveUpText: "Bilmiyorum",
      onDone: r => this.verdict(q, answerArea, r),
      onGiveUp: () => this.reveal(q, answerArea) });
    answerArea.appendChild(box.el);
    const onend = () => { if (this.state === s) s.wait = setTimeout(() => box.listen(), 350); };
    const ask = () => {
      clearTimeout(s.wait); Speech.stopListening();
      if (native) return Voice.turkish(StudyView.qText(q), { onend });
      Karaoke.play(this.kara, { rate: Math.max(App.settings.ttsRate, App.rateForCard(card)), clip: Media.clip(q.id, "q"), onend });
    };

    root.appendChild(h("div", { class: "page" },
      this.navBar(),
      h("div", { class: "progressbar" }, h("div", { class: "progressbar-fill", style: { width: `${(s.idx / s.questions.length) * 100}%` } })),
      h("div", { class: "score-strip" },
        h("span", { class: "ok" }, `✓ ${s.correct}`),
        h("span", { class: "muted" }, `geçmek için ${s.rules.pass}`),
        h("span", { class: "fail" }, `✗ ${s.wrong}`)),
      h("div", { class: "card qcard" },
        StudyView.officerRow("Memur soruyor"), textBox,
        h("div", { class: "step-btns" },
          Voice.available() ? h("button", { class: "btn btn-outline", "data-key": "r", onclick: ask }, "🔊 Tekrar sor") : null,
          hide ? showBtn : null)),
      answerArea));
    UI.tapGuard(answerArea);
    if (Voice.available()) ask();
  },

  /* Hüküm kısa görünür, sonra sıradaki soru */
  async verdict(q, area, r) {
    const s = this.state;
    if (!s) return;
    await this.record(q, r.ok, r);
    area.innerHTML = "";
    area.appendChild(UI.h("div", { class: "verdict " + (r.ok ? "verdict-ok" : "verdict-no") }, r.ok ? "✅ Doğru" : "✗ Yanlış"));
    s.wait = setTimeout(() => { if (this.state === s) this.renderQuestion(); }, 900);
  },

  async record(q, correct, { heard = null, tier = null, spoken = false } = {}) {
    const s = this.state;
    clearInterval(s.timerId);
    correct ? s.correct++ : s.wrong++;
    s.items.push({ id: q.id, correct, seconds: Math.round((Date.now() - s.qStart) / 1000), heard, tier, bySpeech: !!heard });
    s.idx++;
    await App.gradeCard(q.id, correct, { spoken, exam: true });
  },

  reveal(q, area) {
    const { h } = UI;
    area.innerHTML = "";
    UI.tapGuard(area);
    const go = async (ok) => { await this.record(q, ok); if (this.state) this.renderQuestion(); };
    area.append(UI.answerCard(q, { natLang: App.settings.nativeCivics ? "tr" : null }));
    if (Voice.available()) area.append(h("button", { class: "btn btn-outline btn-big", "data-key": "r", onclick: () => App.settings.nativeCivics ? StudyView.speakNative(q) : Voice.answer(q) }, "🔊 Cevabı dinle"));
    area.append(h("div", { class: "exam-btns" },
      h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => go(false) }, "Bilemedim, devam"),
      h("button", { class: "btn btn-ghost", onclick: () => go(true) }, "Doğru söylemiştim, mikrofon anlamadı")));
  },

  async renderResult() {
    const { h } = UI;
    const s = this.state;
    const root = this.root;
    clearInterval(s.timerId);
    root.innerHTML = "";

    const total = s.items.length;
    const R = s.rules, passed = s.correct >= R.pass;

    // kategori dağılımı
    const perCat = {};
    for (const it of s.items) {
      const q = QUESTIONS.find(x => x.id === it.id);
      const key = q.cat;
      perCat[key] = perCat[key] || { correct: 0, total: 0 };
      perCat[key].total++;
      if (it.correct) perCat[key].correct++;
    }

    const examRecord = {
      date: new Date().toISOString(),
      type: "mock",
      score: s.correct, wrong: s.wrong, total: R.ask, asked: total,
      passed, perCat, items: s.items,
      durationSec: Math.round((Date.now() - s.startedAt) / 1000)
    };
    await DB.addExam(examRecord);
    await DB.markToday();

    const catRows = Object.entries(perCat).map(([cat, v]) =>
      h("div", { class: "cat-row" },
        UI.catBadge(cat),
        h("div", { class: "cat-bar" },
          h("div", { class: "cat-bar-fill", style: { width: `${(v.correct / v.total) * 100}%`, background: CATEGORIES[cat].color } })),
        h("span", { class: "small muted" }, `${v.correct}/${v.total}`)));

    const coachBox = h("div", { id: "coach-box" });

    root.appendChild(h("div", { class: "page" },
      h("div", { class: `result-banner ${passed ? "pass" : "fail-bg"}` },
        h("div", { class: "big-emoji" }, passed ? "🎉" : "💪"),
        h("h1", {}, passed ? "Geçtin" : "Bu sefer olmadı"),
        h("p", { class: "result-score" }, `${s.correct} doğru / ${s.wrong} yanlış`,
          total < R.ask ? ` (${total}. soruda bitti)` : ""),
        h("p", { class: "small" }, passed
          ? "Bu denemeyi geçtin. Yanlışların çalışmada yeniden gelecek."
          : `${R.pass} doğru gerekiyordu. Yanlışların çalışmada yeniden gelecek.`)),

      h("div", { class: "card" },
        h("h3", {}, "Kategori dağılımı"),
        catRows),

      s.items.some(i => !i.correct) ? h("div", { class: "card" },
        h("h3", {}, "Yanlış cevapladıkların"),
        s.items.filter(i => !i.correct).map(i => {
          const q = QUESTIONS.find(x => x.id === i.id);
          return h("div", { class: "wrong-item" },
            h("b", {}, `#${q.id} `), q.q,
            h("div", { class: "small ok" }, "→ " + effectiveAnswers(q, App.settings.officials).slice(0, 2).join(" / ")));
        })) : null,

      coachBox,

      h("button", { class: "btn btn-primary btn-big", onclick: () => this.render(this.root) }, "🔄 Yeni Sınav"),
      h("button", { class: "btn btn-outline btn-big", onclick: () => UI.navigate("/progress") }, "📊 İlerlemeye Bak"),
      h("button", { class: "btn btn-ghost", onclick: () => UI.navigate("/home") }, "← Ana sayfa")
    ));

    // Claude koçu isteğe bağlıdır; anahtar yoksa hiçbir şey görünmez
    if (App.settings.apiKey && Entitlements.has("ai_coach")) this.renderCoach(coachBox, examRecord);
  },

  async renderCoach(box, examRecord) {
    const { h } = UI;
    box.innerHTML = "";
    box.appendChild(h("div", { class: "card coach-card" },
      h("h3", {}, "🤖 Claude Koç"),
      h("div", { class: "muted small", id: "coach-status" }, "Analiz ediliyor...")));
    try {
      const history = await DB.getAllExams();
      const cards = Array.from((await App.cards()).values());
      const blockStates = Array.from((await Blocks.getAllStates()).values());
      const coaching = await Coach.getCoaching({
        apiKey: App.settings.apiKey,
        model: App.settings.coachModel,
        examResult: examRecord, history, cards,
        blockStates, langMode: App.settings.langMode
      });
      box.innerHTML = "";
      box.appendChild(h("div", { class: "card coach-card" },
        h("h3", {}, "🤖 Claude Koç"),
        coaching.zaaflar.length ? h("div", {},
          h("h4", {}, "Zaaflar"),
          h("ul", {}, coaching.zaaflar.map(z => h("li", {}, z)))) : null,
        coaching.oncelikli_konular.length ? h("div", {},
          h("h4", {}, "Öncelikli konular"),
          h("ul", {}, coaching.oncelikli_konular.map(z => h("li", {}, z)))) : null,
        coaching.calisma_plani ? h("div", {},
          h("h4", {}, "Çalışma planı"),
          h("p", {}, coaching.calisma_plani)) : null,
        coaching.motivasyon ? h("p", { class: "coach-motivation" }, "💬 " + coaching.motivasyon) : null
      ));
    } catch (e) {
      const st = document.getElementById("coach-status");
      if (st) st.textContent = "Koçluk alınamadı: " + e.message + " (çevrimdışı olabilirsin — sorun değil)";
    }
  }
};
