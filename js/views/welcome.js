/* =========================================================================
 * views/welcome.js — Onboarding: dil modu seçimi
 * İlkeler: tek karar, büyük dokunma alanları, sıfır bilişsel yük.
 * ========================================================================= */
"use strict";

const WelcomeView = {
  async render(root) {
    const { h } = UI;

    const pick = async (mode) => {
      App.settings.langMode = mode;
      await App.saveSettings();
      UI.toast(mode === "bilingual" ? "Türkçe destek açık — hazırsın!" : "Yalnız İngilizce — hazırsın!");
      UI.navigate("/home");
    };

    root.appendChild(h("div", { class: "page" },
      h("div", { class: "hero center", style: { marginTop: "24px" } },
        h("div", { class: "big-emoji" }, "🇺🇸"),
        h("h1", {}, "US Citizenship"),
        h("p", { class: "sub" }, "Kolay öğrenmen için 128 resmî soru 12 konuya ayrıldı. Bir konuyu geçince sıradaki açılır.")),

      h("div", { class: "card" },
        h("h3", {}, "Nasıl çalışmak istersin?"),
        h("button", { class: "btn btn-primary btn-big", onclick: () => pick("bilingual") },
          "🇹🇷 + 🇺🇸 Türkçe destekle öğren", h("div", { class: "btn-sub" }, "Soruyu önce Türkçe, sonra İngilizce görürsün")),
        h("button", { class: "btn btn-outline btn-big", onclick: () => pick("en") },
          "🇺🇸 Yalnız İngilizce", h("div", { class: "btn-sub" }, "Sorular ve cevaplar yalnız İngilizce"))),

      h("p", { class: "small muted center" }, "Sonra Ayarlar'dan değiştirebilirsin.")
    ));
  }
};
