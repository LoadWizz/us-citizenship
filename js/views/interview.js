/* =========================================================================
 * views/interview.js — Görüşme hazırlığı: memur akışı, small talk,
 * yemin soruları, N-400 hatırlatmaları, sınav günü listesi
 * ========================================================================= */
"use strict";

const InterviewView = {
  async render(root) {
    const { h } = UI;

    const accordion = (title, body, { critical = false, open = false } = {}) => {
      const content = h("div", { class: "acc-body" + (open ? " open" : "") }, body);
      const head = h("button", { class: "acc-head" + (critical ? " acc-critical" : "") },
        h("span", {}, (critical ? "🔴 " : "") + title),
        h("span", { class: "acc-arrow" }, "▾"));
      head.addEventListener("click", () => content.classList.toggle("open"));
      return h("div", { class: "acc" }, head, content);
    };

    root.appendChild(h("div", { class: "page" },
      h("h1", {}, "🗣️ Görüşme hazırlığı"),
      h("p", { class: "muted" }, "Görüşmenin alışılmış sırası. Memur sırayı değiştirebilir. 🔴 olanlara özellikle çalış."),

      h("h3", { class: "section-title" }, "Görüşme akışı"),
      INTERVIEW_FLOW.map(step => accordion(
        `${step.step}. ${step.title}`,
        [
          h("div", { class: "en-quote", lang: "en" }, step.en),
          h("p", {}, step.tr),
          h("ul", { class: "tips" }, step.tips.map(t => h("li", {}, t))),
          Speech.ttsAvailable ? h("button", {
            class: "btn btn-outline small-btn",
            style: { width: "auto" },
            onclick: () => Speech.speak(step.en.replace(/["“”]/g, ""), { rate: App.rateFor("en") })
          }, "İngilizcesini Dinle") : null
        ],
        { critical: step.critical, open: step.step === 1 })),

      h("h3", { class: "section-title" }, "Kısa sohbet"),
      h("div", { class: "card" },
        h("p", { class: "muted small" }, "Memur bunlara benzer sorular sorabilir. Kısa cevap yeter."),
        SMALL_TALK.map(s => h("div", { class: "smalltalk-item" },
          h("div", { class: "row-between" },
            h("b", { lang: "en" }, s.en),
            Speech.ttsAvailable ? h("button", { class: "btn btn-outline small-btn", style: { width: "auto" }, onclick: () => Speech.speak(s.en, { rate: App.rateFor("en") }) }, "Dinle") : null),
          h("div", { class: "small muted" }, s.tr),
          h("div", { class: "small ok", lang: "en" }, "→ " + s.sample)))),

      h("h3", { class: "section-title" }, "Anlamadığında söyle"),
      h("div", { class: "card" },
        h("p", { class: "muted small" }, "Tekrar istemek hata değildir. Memur soruyu tekrarlar ya da başka kelimelerle sorar."),
        REPAIR_LINES.map(([en, tr]) => h("div", { class: "smalltalk-item" },
          h("div", { class: "row-between" }, h("b", { lang: "en" }, en), FormView.listen(en.replace("___", "")) ), h("div", { class: "small muted" }, tr)))),

      h("h3", { class: "section-title" }, "Memurun yönergeleri"),
      h("div", { class: "card" }, OFFICER_COMMANDS.map(([en, tr]) => h("div", { class: "smalltalk-item" },
        h("div", { class: "row-between" }, h("b", { lang: "en" }, en), FormView.listen(en)), h("div", { class: "small muted" }, tr)))),

      h("h3", { class: "section-title" }, "Yemin soruları (N-400 Part 11, 31–37)"),
      h("div", { class: "card" },
        h("p", { class: "muted small" }, "Burada yalnız anlamları var. 33. soru “able” değil “unable” der; her soruyu dikkatle dinle. Emin değilsen bir göçmenlik avukatına sor."),
        OATH_QUESTIONS.map(o => h("div", { class: "smalltalk-item" },
          h("b", { lang: "en" }, `${o.no}. ${o.en}`),
          h("div", { class: "form-easy", lang: "en" }, o.easy),
          h("div", { class: "small muted" }, o.tr), FormView.listen(o.en)))),
      h("button", { class: "btn btn-outline btn-big", onclick: () => UI.navigate("/form") }, "📄 Formdaki bütün sorular"),

      h("div", { class: "card" },
        h("h3", {}, "Yeminde verilen sözler (67. soru)"),
        h("p", { class: "muted small" }, OATH_PROMISES.intro),
        h("ul", {}, OATH_PROMISES.promises.map(p =>
          h("li", {}, h("b", { lang: "en" }, p.en), h("span", { class: "muted small" }, " — " + p.tr))))),

      h("h3", { class: "section-title" }, "Görüşme günü yanında olsun"),
      h("div", { class: "card" },
        CHECKLIST.map(c => h("label", { class: "check-item" },
          h("input", { type: "checkbox" }),
          h("span", {}, (c.critical ? "❗ " : "") + c.item))))
    ));
  }
};
