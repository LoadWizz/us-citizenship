/* =========================================================================
 * views/settings.js — Ayarlar: eyalet ve güncel isimler,
 * çalışma tercihleri, API anahtarı, veri yönetimi, kendini-doğrulama
 * ========================================================================= */
"use strict";

const SettingsView = {
  async render(root) {
    const { h } = UI;
    const s = App.settings;

    const officialField = (key, label) => h("label", { class: "field" }, h("span", { class: "field-label" }, label),
      h("input", { type: "text", class: "input", value: s.officials[key] || "", placeholder: "İsmi yaz",
        onchange: async (e) => { await App.setOfficial(key, e.target.value); e.target.value = s.officials[key] || ""; UI.toast("Kaydedildi"); } }));
    const pick = (key, label, opts, desc) => h("label", { class: "field" }, h("span", { class: "field-label" }, label),
      h("select", { class: "input", onchange: async e => { s[key] = e.target.value; await App.saveSettings(); UI.toast("Kaydedildi"); } },
        opts.map(([v, t]) => h("option", { value: v, selected: s[key] === v }, t))), desc ? h("div", { class: "small muted" }, desc) : null);
    const states = [...STATES.map(x => [x[0], x[1]]), ["DC", "Washington, D.C."]].sort((a, b) => a[1] < b[1] ? -1 : 1);

    const numField = (key, label, min, max) => h("label", { class: "field" },
      h("span", { class: "field-label" }, label),
      h("input", {
        type: "number", class: "input", value: s[key], min, max,
        onchange: async (e) => { s[key] = Math.max(min, Math.min(max, +e.target.value || min)); await App.saveSettings(); UI.toast("Kaydedildi"); }
      }));

    const toggleField = (key, label, desc) => h("label", { class: "field toggle-field" },
      h("div", {},
        h("span", { class: "field-label" }, label),
        desc ? h("div", { class: "small muted" }, desc) : null),
      h("input", {
        type: "checkbox", class: "toggle", checked: !!s[key],
        onchange: async (e) => { s[key] = e.target.checked; await App.saveSettings(); UI.toast("Kaydedildi"); }
      }));

    const sc = App.selfCheck;

    /* Geliştirici bölümü: başlığa 7 kez dokununca görünür (yalnız test) */
    let titleTaps = 0;
    const devCard = h("div", { class: "card", id: "dev-card", style: { display: App._devVisible ? "" : "none" } },
      h("h3", {}, "🛠️ Geliştirici (yalnız test)"),
      h("label", { class: "field" },
        h("span", { class: "field-label" }, "Backend URL"),
        h("input", {
          type: "text", class: "input", value: s.backendUrl || PRICING.defaultBackendUrl,
          onchange: async (e) => { s.backendUrl = e.target.value.trim(); await App.saveSettings(); UI.toast("Backend güncellendi"); }
        })),
      h("p", { class: "small muted" }, "Bu bölüm üretim kullanıcısına kapalıdır; başlığa 7 dokunuşla açılır ve yalnız test içindir."));

    /* Kendini-test listesi: yalnız geliştirici modunda ya da hata varsa */
    const checkCard = h("div", { class: "card", style: { display: (App._devVisible || !sc.allPass) ? "" : "none" } },
      h("h3", {}, "🔍 Veri Doğrulama (kendini-test)"),
      h("p", { class: sc.allPass ? "ok" : "fail" },
        sc.allPass ? `✅ ${sc.passed}/${sc.total} kontrol geçti` : `❌ ${sc.passed}/${sc.total} kontrol geçti`),
      sc.results.map(r => h("div", { class: "small " + (r.pass ? "muted" : "fail") },
        `${r.pass ? "✓" : "✗"} ${r.name}${r.detail ? " — " + r.detail : ""}`)),
      h("p", { class: "small muted" }, `Yıldızlı 20 soru: ${STAR_IDS.join(", ")}`));

    root.appendChild(h("div", { class: "page" },
      h("h1", {
        onclick: () => {
          titleTaps++;
          if (titleTaps >= 7) { App._devVisible = true; devCard.style.display = ""; checkCard.style.display = ""; UI.toast("🛠️ Geliştirici modu görünür"); }
        }
      }, "⚙️ Ayarlar"),

      h("div", { class: "card" },
        h("h3", {}, "Planım"),
        h("p", { class: "small muted" }, "Başvuru durumu, görüşme günü, uyku saati ve günlük süre."),
        h("button", { class: "btn btn-outline", onclick: () => UI.navigate("/welcome") }, App.wizard && App.wizard.done ? "Cevaplarımı değiştir" : "Planımı kur")),

      h("div", { class: "card" },
        h("h3", {}, "🏛️ Eyaletin ve güncel isimler"),
        h("label", { class: "field" }, h("span", { class: "field-label" }, "Eyaletin"),
          h("select", { class: "input", onchange: async e => { await App.setState(e.target.value); UI.toast("Kaydedildi"); UI.renderRoute(); } },
            h("option", { value: "" }, "Seç…"), states.map(([v, n]) => h("option", { value: v, selected: s.state === v }, n)))),
        h("p", { class: "small muted" }, `Liste ${Day.text(STATES_CHECKED)} günü kontrol edildi. İsimler seçim ve atamayla değişir; görüşme haftanda bir daha bak.`),
        officialField("representative", "Temsilcin (29. soru)"),
        h("p", { class: "small" }, h("a", { href: "https://www.house.gov/representatives/find-your-representative", target: "_blank", rel: "noopener" }, "Posta kodunla temsilcini bul (house.gov)")),
        h("hr", { class: "sep" }),
        officialField("president", "Başkan (38)"),
        officialField("vicepresident", "Başkan Yardımcısı (39)"),
        officialField("speaker", "Temsilciler Meclisi Başkanı (30)"),
        officialField("chiefjustice", "Yüksek Mahkeme Başkanı (57)"),
        officialField("governor", "Eyalet valisi (61)"),
        officialField("senator1", "Senatör 1 (23)"),
        officialField("senator2", "Senatör 2 (23)"),
        officialField("capital", "Eyalet başkenti (62)"),
        h("p", { class: "small" }, h("a", { href: "https://www.uscis.gov/citizenship/testupdates", target: "_blank", rel: "noopener" }, "Resmî güncel cevaplar (uscis.gov)")),
        h("button", { class: "btn btn-outline", onclick: async () => { s.namesCheckedOn = Day.key(); await App.saveSettings(); UI.toast("Bugün kontrol edildi olarak kaydedildi"); } }, "Hepsini kontrol ettim")),

      h("div", { class: "card" },
        h("h3", {}, "📖 Çalışma"),
        pick("langMode", "Dil", [["bilingual", "Türkçe destekli"], ["en", "Yalnız İngilizce"]], "Deneme sınavı her zaman İngilizcedir."),
        Media.officers().length > 1 ? pick("officer", "Memurun sesi", [["surprise", "Sürpriz (her seferinde değişir)"], ["f", "Kadın memur"], ["m", "Erkek memur"]]) : null,
        pick("examList", "Soru listesi", [["full", "128 sorunun hepsi"], ["65", "65/20 kısa liste (20 soru)"]], "Kısa liste yalnız 65 yaşını doldurmuş ve en az 20 yıldır green card sahibi olanlar içindir."),
        toggleField("nativeCivics", "Vatandaşlık sorularını Türkçe çalış", "Yalnız 50/20, 55/15 ya da 65/20 kuralına girenler için."),
        numField("newPerDay", "Günde kaç yeni soru", 1, 20),
        toggleField("autoTTS", "Soruyu kendiliğinden sesli sor"),
        h("label", { class: "field" },
          h("span", { class: "field-label" }, `İngilizce başlangıç hızı: ${s.ttsRate.toFixed(2)}`),
          h("input", {
            type: "range", min: 0.5, max: 1.1, step: 0.02, value: s.ttsRate,
            oninput: (e) => { s.ttsRate = +e.target.value; e.target.previousSibling.textContent = `İngilizce başlangıç hızı: ${s.ttsRate.toFixed(2)}`; },
            onchange: async () => { await App.saveSettings(); Speech.speak("What is the supreme law of the land?", { rate: s.ttsRate }); }
          }),
          h("div", { class: "small muted" }, "Yeni soruda bu hızla başlar, soru öğrenildikçe doğal hıza çıkar.")),
        toggleField("listenOnly", "Denemede soruyu yalnız duy", "Gerçek sınavda da yazı yoktur. İstersen yazıyı tek dokunuşla açarsın."),
        toggleField("realisticExam", "Sonuç belli olunca denemeyi bitir", "Gerçek sınavda da 12 doğru ya da 9 yanlışta biter."),
        h("label", { class: "field" },
          h("span", { class: "field-label" }, "Tema"),
          h("select", {
            class: "input",
            onchange: async (e) => { s.theme = e.target.value; await App.saveSettings(); }
          },
            h("option", { value: "auto", selected: s.theme === "auto" }, "Otomatik (sistem)"),
            h("option", { value: "light", selected: s.theme === "light" }, "Açık"),
            h("option", { value: "dark", selected: s.theme === "dark" }, "Koyu")))),

      h("div", { class: "card" },
        h("h3", {}, "🤖 Claude Koç (isteğe bağlı)"),
        h("p", { class: "small muted" }, "Anthropic API anahtarı eklersen her deneme sınavından sonra kişisel Türkçe koçluk alırsın. Anahtar yalnız bu cihazda saklanır ve yalnız Anthropic'e gönderilir. Uygulama anahtarsız da çalışır."),
        h("label", { class: "field" },
          h("span", { class: "field-label" }, "API Anahtarı"),
          h("input", {
            type: "password", class: "input", value: s.apiKey, placeholder: "sk-ant-...",
            onchange: async (e) => { s.apiKey = e.target.value.trim(); await App.saveSettings(); UI.toast(s.apiKey ? "Anahtar kaydedildi" : "Anahtar silindi"); }
          })),
        h("label", { class: "field" },
          h("span", { class: "field-label" }, "Model"),
          h("input", {
            type: "text", class: "input", value: s.coachModel, placeholder: Coach.DEFAULT_MODEL,
            onchange: async (e) => { s.coachModel = e.target.value.trim() || Coach.DEFAULT_MODEL; await App.saveSettings(); UI.toast("Kaydedildi"); }
          }))),

      h("div", { class: "card" },
        h("h3", {}, "💾 Veri"),
        h("p", { class: "small muted" }, "İlerlemen yalnız bu cihazda durur. Telefon değişirse ya da tarayıcı verisi silinirse yedekten dönersin."),
        h("button", { class: "btn btn-outline", onclick: () => this.exportData() }, "⬇️ Yedek indir"),
        h("button", { class: "btn btn-outline", onclick: () => this.exportData(true) }, "⬇️ Tarihlerim ve notlarımla birlikte indir"),
        h("p", { class: "small muted" }, "İkinci yedek kişisel bilgi içerir; kimseyle paylaşma."),
        h("button", { class: "btn btn-outline", onclick: () => this.importData() }, "⬆️ Yedekten geri yükle"),
        h("button", {
          class: "btn btn-danger",
          onclick: async () => {
            if (!confirm("Bütün ilerlemen silinecek ve geri gelmeyecek. Ayarların kalır. Emin misin?")) return;
            await DB.resetAll();
            App.invalidateCards();
            UI.toast("İlerleme sıfırlandı");
            UI.navigate("/home");
          }
        }, "🗑️ İlerlemeyi sıfırla")),

      checkCard,

      devCard,

      h("div", { class: "card small muted" },
        h("p", {}, "Kaynak: USCIS M-1778 (09/25) — 128 Civics Questions and Answers, 2025 version."),
        h("p", {}, "Bu uygulama resmi bir USCIS ürünü değildir; çalışma yardımcısıdır."),
        h("p", {}, "© Ardaluna Holding LLC · ",
          h("a", { href: "legal/terms.html", target: "_blank" }, "Şartlar"), " · ",
          h("a", { href: "legal/privacy.html", target: "_blank" }, "Gizlilik"), "",
          PAYMENTS_ON ? h("a", { href: "legal/refund.html", target: "_blank" }, " · İade") : null))
    ));
  },

  async exportData(withPersonal = false) {
    const data = await DB.exportAll({ withPersonal });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    a.download = `us-citizenship-yedek-${withPersonal ? "kisisel-" : ""}${Day.key()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    await DB.setKV("lastBackup", Day.key());
    UI.toast("Yedek indirildi");
  },

  importData() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
    input.onchange = async () => {
      try {
        const text = await input.files[0].text();
        if (!confirm("Bu cihazdaki ilerlemenin yerine yedekteki geçecek. Devam edelim mi?")) return;
        await DB.importAll(JSON.parse(text));
        await Blocks.migrate();
        App.invalidateCards();
        await App.loadSettings();
        UI.toast("Yedek geri yüklendi");
        UI.navigate("/home");
      } catch (e) {
        UI.toast("Geri yükleme başarısız: " + e.message);
      }
    };
    input.click();
  }
};
