/* =========================================================================
 * views/wizard.js — İlk açılış sihirbazı. Her ekranda tek soru.
 * Cevaplar yalnız bu cihazda durur. "Bilmiyorum" ve "Sonra" her zaman var.
 * Hiçbir ekranda "uygunsun / uygun değilsin" denmez.
 * ========================================================================= */
"use strict";

const WizardView = {
  /* type: choice | date | number | state | time. when: hangi durumda sorulur */
  STEPS: [
    { id: "lang", type: "choice", q: "Nasıl öğrenmek istersin?", opts: [["bilingual", "Türkçe destekli", "Önce Türkçe anlarsın, sonra İngilizce söylersin"], ["en", "Yalnız İngilizce", "Çeviri yalnız soruyu anlamadığında görünür"]], must: true },
    { id: "filed", type: "choice", q: "Vatandaşlık başvurusu (N-400) yaptın mı?", opts: [["no", "Henüz yapmadım"], ["yes", "Yaptım, görüşme günüm belli değil"], ["date", "Yaptım, görüşme günüm belli"]] },
    { id: "interview", type: "date", q: "Görüşme günün hangi tarih?", hint: "USCIS mektubunda yazar.", when: a => a.filed === "date" },
    { id: "before2025", type: "choice", q: "Başvurunu 20 Ekim 2025'ten önce mi yaptın?", opts: [["no", "Hayır, o gün ya da sonra"], ["yes", "Evet, daha önce"]], when: a => a.filed === "yes" || a.filed === "date" },
    { id: "residentSince", type: "date", q: "Green card'ında “Resident Since” yanında hangi tarih var?", hint: "Kartın ön yüzünde yazar. Başvurabileceğin en erken gün buna göre hesaplanır." },
    { id: "married", type: "choice", q: "ABD vatandaşı olan eşinle birlikte mi yaşıyorsun?", hint: "Bu durumda 5 yıl yerine 3 yıl kuralı olabilir.", opts: [["yes", "Evet"], ["no", "Hayır"]], when: a => a.filed === "no" },
    { id: "marriedSince", type: "date", q: "Eşinle evli olarak birlikte yaşamaya ne zaman başladın?", when: a => a.filed === "no" && a.married === "yes" },
    { id: "spouseCitizenSince", type: "date", q: "Eşin ne zaman ABD vatandaşı oldu?", hint: "Doğuştan vatandaşsa doğum gününü yaz.", when: a => a.filed === "no" && a.married === "yes" },
    { id: "birth", type: "date", q: "Doğum tarihin?", hint: "18 yaş şartı ve 50, 55, 65 yaş kolaylıkları için." },
    { id: "trip", type: "choice", q: "Green card aldıktan sonra yurt dışında en uzun ne kadar kaldın?", hint: "Tek bir yolculuğu düşün.", opts: [["none", "6 aydan az"], ["6m", "6 aydan uzun, 1 yıldan kısa"], ["1y", "1 yıl ya da daha uzun"]], when: a => a.filed === "no" },
    { id: "daysAway", type: "number", q: "Son 5 yılda toplam kaç gün yurt dışındaydın?", hint: "Yaklaşık yazman yeter. 3 yıl kuralı sana uyuyorsa son 3 yılı yaz.", when: a => a.filed === "no" },
    { id: "state", type: "state", q: "Hangi eyalette yaşıyorsun?", hint: "Vali, senatör ve başkent soruları buna göre dolar." },
    { id: "state3m", type: "choice", q: "Son 3 aydır bu eyalette misin?", opts: [["yes", "Evet"], ["no", "Hayır"]], when: a => a.filed === "no" && !!a.state },
    { id: "health", type: "choice", q: "Öğrenmeni engelleyen sürekli bir sağlık durumun var mı?", hint: "Cevaplamak zorunda değilsin.", opts: [["no", "Hayır"], ["yes", "Evet"]] },
    { id: "english", type: "choice", q: "İngilizcen nasıl?", opts: [["low", "Az", "Memur başta yavaş konuşur"], ["mid", "Orta"], ["high", "İyi", "Memur doğal hızda konuşur"]] },
    { id: "minutes", type: "choice", q: "Gerçekçi ol: günde kaç dakika ayırabilirsin?", opts: [["15", "15 dakika"], ["30", "30 dakika"], ["60", "60 dakika"], ["90", "Daha fazla"]] },
    { id: "bed", type: "time", q: "Genelde kaçta uyuyorsun?", hint: "Yeni soruları yatmadan önce, tekrarı sabah yaparız.", def: "23:00" },
    { id: "wake", type: "time", q: "Kaçta kalkıyorsun?", def: "07:00" },
    { id: "listen", type: "choice", q: "Gün içinde kulaklıkla dinleyebileceğin zaman var mı?", hint: "Yürürken, yolda, ev işinde.", opts: [["0", "Yok"], ["15", "Yaklaşık 15 dakika"], ["30", "Yaklaşık 30 dakika"], ["60", "1 saat ya da daha fazla"]] }
  ],

  async render(root) {
    this.root = root;
    this.first = !App.settings.langMode;
    this.a = { ...(App.wizard || {}) };
    if (!this.first && !this.a.lang) this.a.lang = App.settings.langMode;
    if (!this.a.state && App.settings.state) this.a.state = App.settings.state;
    this.i = 0;
    this.first && !App.wizard ? this.intro() : this.step();
  },

  page(...els) {
    this.root.innerHTML = "";
    this.root.appendChild(UI.h("div", { class: "page wizard" }, ...els));
    window.scrollTo(0, 0);
  },

  intro() {
    const { h } = UI;
    this.page(
      h("div", { class: "hero center", style: { marginTop: "24px" } },
        h("div", { class: "big-emoji" }, "🇺🇸"), h("h1", {}, "US Citizenship"),
        h("p", { class: "sub" }, "Vatandaşlık sınavındaki 128 soruya Türkçe anlayarak, İngilizce söyleyerek hazırlan.")),
      h("div", { class: "card" },
        h("p", {}, "Birkaç kısa soruyla sana göre bir plan kuracağım. 2–3 dakika sürer."),
        h("p", { class: "small muted" }, "Cevapların yalnız bu cihazda durur. İstemediğin soruyu geçebilirsin.")),
      h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => this.step() }, "Başla"));
  },

  visible() { return this.STEPS.filter(s => !s.when || s.when(this.a)); },

  step() {
    const { h } = UI;
    const list = this.visible();
    if (this.i >= list.length) return this.finish();
    const s = list[this.i], cur = this.a[s.id];
    const go = (v) => { this.a[s.id] = v; this.i++; this.step(); };
    let body;
    if (s.type === "choice") {
      body = s.opts.map(([v, label, sub], k) => h("button", { class: "btn btn-big choice" + (cur === v ? " chosen" : ""), "data-key": String(k + 1), onclick: () => go(v) }, label, sub ? h("div", { class: "btn-sub" }, sub) : null));
    } else if (s.type === "state") {
      const sel = h("select", { class: "input big-input" }, h("option", { value: "" }, "Seç…"),
        [...STATES.map(x => [x[0], x[1]]), ["DC", "Washington, D.C."]].sort((x, y) => x[1] < y[1] ? -1 : 1).map(([v, n]) => h("option", { value: v, selected: cur === v }, n)));
      body = [sel, h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => sel.value ? go(sel.value) : UI.toast("Listeden eyaletini seç") }, "Devam")];
    } else {
      const inp = h("input", { class: "input big-input", type: s.type, value: cur || s.def || "", inputmode: s.type === "number" ? "numeric" : null, min: s.type === "number" ? 0 : null, max: s.type === "number" ? 1826 : null, "aria-label": s.q });
      const ok = () => {
        const v = inp.value;
        if (!v) return UI.toast("Doldur ya da Bilmiyorum'a bas");
        if (s.type === "date") {
          const d = Day.parse(v), today = Day.key();
          if (!d || d.getFullYear() < 1900) return UI.toast("Tarihi kontrol et");
          if (s.id !== "interview" && v > today) return UI.toast("Bu tarih gelecekte görünüyor");
          if (s.id === "interview" && v < today) return UI.toast("Bu tarih geçmişte görünüyor");
        }
        if (s.type === "number" && !(+v >= 0 && +v <= 1826)) return UI.toast("0 ile 1826 arasında bir sayı yaz");
        go(v);
      };
      inp.addEventListener("keydown", e => { if (e.key === "Enter") ok(); });
      body = [inp, h("button", { class: "btn btn-primary btn-big", onclick: ok }, "Devam")];
    }
    this.page(
      h("div", { class: "study-top" },
        this.i ? h("button", { class: "btn btn-ghost small-btn", onclick: () => { this.i--; this.step(); } }, "← Geri") : h("span", {}),
        h("span", { class: "muted small" }, `${this.i + 1} / ${list.length}`),
        !s.must ? h("button", { class: "btn btn-ghost small-btn", onclick: () => this.finish(true) }, "Sonra") : h("span", {})),
      h("div", { class: "progressbar" }, h("div", { class: "progressbar-fill", style: { width: `${(this.i / list.length) * 100}%` } })),
      h("h2", { class: "wizard-q" }, s.q), s.hint ? h("p", { class: "muted" }, s.hint) : null,
      h("div", { class: "wizard-body" }, body),
      s.must ? null : h("button", { class: "btn btn-ghost", onclick: () => go(null) }, s.id === "health" ? "Cevaplamak istemiyorum" : "Bilmiyorum"));
  },

  /* Cevapları ayarlara işler. later: kalanını sonra doldurur. */
  async finish(later = false) {
    const a = this.a, s = App.settings;
    if (!a.lang) { this.i = 0; return this.step(); }
    a.done = !later || !!(App.wizard && App.wizard.done);
    await App.saveWizard(a);
    const elig = Plan.eligibility(a);
    s.langMode = a.lang;
    if (a.english) s.ttsRate = { low: 0.72, mid: 0.85, high: 1 }[a.english];
    if (a.state && a.state !== s.state) await App.setState(a.state);
    if (elig.exempt !== a.appliedExempt) {
      s.examList = elig.exempt === "65/20" ? "65" : "full";
      s.nativeCivics = elig.exempt === "50/20" || elig.exempt === "55/15";
      a.appliedExempt = elig.exempt; await App.saveWizard(a);
    }
    await App.saveSettings();
    const { sched } = await App.plan();
    s.newPerDay = sched.perDay;
    await App.saveSettings();
    App.keepData();
    if (later) { UI.toast("Planını ana sayfadan tamamlayabilirsin"); return UI.navigate("/home"); }
    this.result(elig, sched);
  },

  result(elig, sched) {
    const { h } = UI;
    const a = this.a, tm = Plan.times(a);
    const row = (label, value) => h("div", { class: "plan-row" }, h("span", { class: "muted" }, label), h("b", {}, value));
    const old = a.before2025 === "yes";
    const legal = elig.notes.some(n => n.legal);
    this.page(
      h("h1", {}, "Planın"),
      old ? h("div", { class: "card warn-card" }, h("b", {}, "Senin sınavın farklı olabilir."),
        h("p", {}, "20 Ekim 2025'ten önce başvuranlar eski sınava girer (100 soru). Bu uygulama 128 soruluk 2025 sınavı içindir."),
        h("a", { href: "https://www.uscis.gov/citizenship/find-study-materials-and-resources/study-for-the-test", target: "_blank", rel: "noopener" }, "Resmî sayfadan eski listeye bak")) : null,
      elig.earliest && a.filed === "no" ? h("div", { class: "card" },
        h("p", { class: "muted small" }, "Verdiğin tarihlere göre başvurabileceğin en erken gün"),
        h("div", { class: "plan-big" }, Day.text(elig.earliest)),
        h("p", { class: "small" }, `${elig.basis} yıl ${Day.text(elig.fullDay)} günü doluyor. USCIS başvuruyu bundan en çok 90 gün önce kabul eder; daha erken gönderileni reddeder.`),
        elig.earliest > Day.addDays(elig.fullDay, -90) ? h("p", { class: "small" }, a.birth && Day.addYears(a.birth, 18) === elig.earliest
          ? "Tarih, 18 yaşını dolduracağın güne göre belirlendi: başvuru için en az 18 yaşında olmak gerekir."
          : "Tarih, evliliğinin ve eşinin vatandaşlığının 3 yılı dolduğu güne göre belirlendi.") : null,
        h("p", { class: "small muted" }, "Göndermeden önce günü resmî sayfadan doğrula: ",
          h("a", { href: "https://www.uscis.gov/n-400", target: "_blank", rel: "noopener" }, "uscis.gov/n-400"))) : null,
      elig.notes.length ? h("div", { class: "card warn-card" }, elig.notes.map(n => h("p", { class: "small" }, n.text)),
        legal ? h("p", { class: "small muted" }, "Bu bir hukuki görüş değildir.") : null) : null,
      elig.exempt ? h("div", { class: "card" }, h("b", {}, `${elig.exempt} kuralı`),
        h("p", { class: "small" }, elig.exempt === "65/20"
          ? "Verdiğin tarihlere göre 20 soruluk kısa listeden çalışabilirsin: 10 soru sorulur, 6 doğru yeter. Vatandaşlık sorularını kendi dilinde de cevaplayabilirsin."
          : "Verdiğin tarihlere göre İngilizce okuma, yazma ve konuşma sınavı istenmeyebilir. Vatandaşlık soruları kendi dilinde, tercümanla sorulur. Uygulama soruları Türkçe soracak."),
        h("p", { class: "small muted" }, "Kesin kural için: ", h("a", { href: "https://www.uscis.gov/citizenship/exceptions-and-accommodations", target: "_blank", rel: "noopener" }, "uscis.gov"), ". Seçimi Ayarlar'dan değiştirebilirsin.")) : null,
      h("div", { class: "card" }, h("h3", {}, "Günlük düzen"),
        sched.mode === "later" ? row("Sorulara başlama", Day.text(sched.startDay)) : null,
        row("Akşam", `${tm.evening} · ${sched.perDay} yeni soru, 15–20 dk`),
        row("Sabah", `${tm.morning} · tekrar, 5–10 dk`),
        +a.listen > 0 ? row("Gün içinde", `${a.listen} dk kulaklık, istersen`) : null,
        sched.firstRoundDay ? row("Bütün soruları görmüş olursun", Day.text(sched.firstRoundDay)) : null,
        sched.mode === "interview" ? row("Görüşmeye", `${sched.daysLeft} gün`) : null,
        sched.mode === "later" ? h("p", { class: "small muted" }, "O güne kadar haftada birkaç kez İngilizce bölümü ve form soruları yeter. Hemen başlamak istersen engel yok.") : null,
        !sched.fits ? h("p", { class: "small" }, h("b", {}, "Bütün sorular görüşmeye kadar yetişmiyor. "), "Kolay sorulardan başlayıp en az 90 soruyu hedefleyeceğiz.") : null,
        sched.perDay > 8 && a.minutes === "15" ? h("p", { class: "small" }, "Bu hız için günde 15 dakika az gelir; 30–40 dakika ayırman gerekir.") : null,
        h("p", { class: "small muted" }, "Bir gün kaçırırsan sorun değil, plan yeniden hesaplanır.")),
      h("button", { class: "btn btn-outline btn-big", onclick: () => this.saveCalendar(sched, tm) }, "📅 Telefon takvimine hatırlatma ekle"),
      h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => UI.navigate("/home") }, "Tamam"));
  },

  saveCalendar(sched, tm) {
    const text = Plan.calendar({ startDay: sched.startDay, evening: tm.evening, morning: tm.morning, until: App.interviewDay() });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
    a.download = "calisma-hatirlatma.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    UI.toast("Dosyayı açıp takvime ekle");
  }
};
