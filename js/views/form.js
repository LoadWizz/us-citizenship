/* =========================================================================
 * views/form.js — N-400 soruları: resmî metin, sade İngilizce, Türkçe anlam
 * Hiçbir soruya cevap önerilmez. Kişisel notlar yalnız bu cihazda durur.
 * Burada ses tanıma HİÇ kullanılmaz (bazı tarayıcılar sesi dışarı yollar).
 * ========================================================================= */
"use strict";

const FormView = {
  tab: "form",
  async render(root) {
    const { h } = UI;
    root.innerHTML = "";
    const tab = (id, label) => h("button", { class: "int-btn" + (this.tab === id ? " int-active" : ""), onclick: () => { this.tab = id; this.render(root); } }, label);
    root.appendChild(h("div", { class: "page" },
      h("h1", {}, "📄 Form soruları"),
      h("div", { class: "interval-toggle" }, tab("form", "Evet / Hayır"), tab("mine", "Kişisel"), tab("words", "Kelimeler")),
      h("div", { class: "card warn-card small" }, "Burada yalnız sorunun anlamı var, ne cevap vereceğin yok. Cevabın kendi gerçeğindir ve formda yazdığınla aynı olmalıdır. Emin değilsen bir göçmenlik avukatına sor."),
      this.tab === "form" ? this.form() : this.tab === "mine" ? await this.mine() : this.words()));
  },
  acc(title, body, sub) {
    const { h } = UI;
    const c = h("div", { class: "acc-body" });
    let filled = false;
    const head = h("button", { class: "acc-head", "aria-expanded": "false", onclick: () => {
      if (!filled) { body().forEach(x => c.appendChild(x)); filled = true; }
      head.setAttribute("aria-expanded", String(c.classList.toggle("open")));
    } }, h("span", {}, title, sub ? h("span", { class: "muted small" }, "  " + sub) : null), h("span", { class: "acc-arrow" }, "▾"));
    return h("div", { class: "acc" }, head, c);
  },
  listen(text) { return Voice.available() ? UI.h("button", { class: "btn btn-outline small-btn", onclick: () => Voice.say(text, { rate: App.rateFor("en") }) }, "🔊 Dinle") : null; },

  form() {
    const { h } = UI;
    const groups = [];
    for (const q of N400_QUESTIONS) { let g = groups.find(x => x.sec === q.sec); if (!g) groups.push(g = { sec: q.sec, list: [] }); g.list.push(q); }
    return h("div", { class: "stack" },
      h("p", { class: "small muted" }, `Formun ${N400_EDITION} baskısındaki ${N400_QUESTIONS.length} Evet/Hayır sorusu. İngilizce metin formdan alınmıştır; sade anlatım ve Türkçe resmî çeviri değildir. Memur aynı soruyu başka kelimelerle sorabilir.`),
      h("p", { class: "small muted" }, "“EVER”: başka bir şey yazmıyorsa hayatın boyunca, dünyanın her yerinde demektir."),
      groups.map(g => this.acc(g.sec, () => g.list.map(q => h("div", { class: "form-q" },
        h("div", { class: "small muted" }, q.no),
        h("div", { lang: "en" }, q.intro ? h("span", { class: "muted" }, q.intro + " ") : null, h("b", {}, q.en)),
        h("div", { class: "form-easy", lang: "en" }, q.easy),
        h("div", { class: "muted" }, q.tr),
        q.note ? h("div", { class: "small muted" }, "ℹ️ " + q.note) : null,
        this.listen(q.easy))), `${g.list.length}`)));
  },
  async mine() {
    const { h } = UI;
    const saved = await DB.getKV("myAnswers", {}) || {};
    return h("div", { class: "stack" },
      h("p", { class: "small muted" }, "Memur kendi formundan bunlara benzer sorular sorabilir. İstersen kendi cevabını yaz ve sesli çalış. Yazdıkların yalnız bu cihazda durur; yedeğe ancak sen istersen girer."),
      PERSONAL_QUESTIONS.map(g => this.acc(g.sec, () => g.q.map(([en, tr]) => h("div", { class: "form-q" },
        h("b", { lang: "en" }, en), h("div", { class: "muted" }, tr),
        h("textarea", { class: "input", rows: 1, lang: "en", placeholder: "Cevabım (İngilizce)", "aria-label": "Cevabım: " + en, onchange: async e => { const v = e.target.value.trim(); if (v) saved[en] = v; else delete saved[en]; await DB.setKV("myAnswers", saved); UI.toast("Bu cihaza kaydedildi"); } }, saved[en] || ""),
        this.listen(en))), `${g.q.length}`)));
  },
  words() {
    const { h } = UI;
    const table = list => list.map(([w, easy, tr]) => h("div", { class: "form-q" }, h("b", { lang: "en" }, w), h("div", { class: "form-easy", lang: "en" }, easy), h("div", { class: "muted" }, tr), this.listen(w)));
    return h("div", { class: "stack" },
      h("p", { class: "small muted" }, "Memur bir kelimenin anlamını sorabilir. Hangisini soracağı belli değildir."),
      this.acc("Formdaki zor kelimeler", () => table(N400_WORDS), `${N400_WORDS.length}`),
      this.acc("Yemin metnindeki kelimeler", () => table(OATH_WORDS), `${OATH_WORDS.length}`));
  }
};
