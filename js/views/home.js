/* =========================================================================
 * views/home.js — Ana sayfa: şimdi ne yapacağın önde, konular altta
 * ========================================================================= */
"use strict";

const HomeView = {
  async render(root) {
    const { h } = UI;
    const [stats, streak, states, cards, recs, { sched, elig }] = await Promise.all([
      App.planStats(), App.streak(), Blocks.getAllStates(), App.cards(), Advisor.recommendations(), App.plan()]);
    const w = App.wizard || {}, evening = Plan.partOfDay(w) === "evening";
    const study = mode => () => { StudyView.mode = mode; StudyView.targetBlock = null; UI.navigate("/study"); };

    /* ---- uyarılar: en çok ikisi ---- */
    const banners = [];
    if (!w.done) banners.push(h("button", { class: "banner banner-info", onclick: () => UI.navigate("/welcome") }, "Sana göre plan kuralım (2–3 dakika) →"));
    if (App.missingNames().length) banners.push(h("button", { class: "banner banner-warn", onclick: () => UI.navigate("/settings") }, `${App.missingNames().length} soru için eyaletin ya da temsilcinin adı eksik. Ayarlar'dan tamamla →`));
    if (Plan.namesDue(App.settings.namesCheckedOn, App.interviewDay())) banners.push(h("button", { class: "banner banner-warn", onclick: () => UI.navigate("/settings") }, "Vali, senatör ve diğer isimler değişmiş olabilir. Kontrol et →"));
    if (await App.backupDue()) banners.push(h("button", { class: "banner banner-info", onclick: async () => { await SettingsView.exportData(); UI.renderRoute(); } }, "İlerlemeni yedekle (haftada bir) →"));

    /* ---- plan satırı ---- */
    const line = sched.mode === "interview" ? `Görüşmeye ${sched.daysLeft} gün`
      : sched.mode === "after" ? "Görüşme günün geçti. Ayarlar'dan yeni durumu yazabilirsin."
      : sched.mode === "later" && !stats.seen ? `Sorulara başlama günün: ${Day.text(sched.startDay)}`
      : sched.mode === "waiting" ? "Başvurun yapıldı. Kısa tekrarlarla bildiklerini koru."
      : elig.earliest && w.filed === "no" && elig.earliest > Day.key() ? `En erken başvuru günün: ${Day.text(elig.earliest)}` : null;

    /* ---- şimdi ne yap ---- */
    const jobs = [];
    const newJob = stats.newToday ? { n: stats.newToday, label: `${stats.newToday} yeni soru öğren`, sub: evening ? "Akşam için en iyi iş. 15–20 dakika" : "Akşam yatmadan önce de yapabilirsin", go: study("new") } : null;
    const dueJob = stats.due ? { n: stats.due, label: `${stats.due} soruyu tekrar et`, sub: "Günü geldi. Önce bunlar unutulmasın", go: study("review") } : null;
    if (sched.mode === "later" && !stats.seen) jobs.push({ label: "İngilizce okuma ve yazma çalış", sub: "Başlama gününe kadar haftada birkaç kez yeter", go: () => UI.navigate("/english") }, newJob && { ...newJob, label: "Beklemeden başla", sub: `${stats.newToday} yeni soru` });
    else (evening ? [newJob, dueJob] : [dueJob, newJob]).forEach(j => j && jobs.push(j));
    const list = jobs.filter(Boolean);

    const jobCards = list.length
      ? list.map((j, i) => h("button", { class: "btn btn-big job " + (i === 0 ? "btn-primary" : "btn-outline"), "data-key": i === 0 ? "enter" : null, onclick: j.go }, j.label, h("div", { class: "btn-sub" }, j.sub)))
      : [h("div", { class: "card center" }, h("b", {}, "Bugünlük tamam ✓"), h("p", { class: "small muted" }, stats.newCount ? "İstersen aşağıdan bir konu seçip devam edebilirsin." : "Bütün soruları gördün. Günü gelince burada çıkar.")),
         stats.seen ? h("button", { class: "btn btn-outline", onclick: study("free") }, "Karışık 20 soru") : null];

    /* ---- konular ---- */
    const LABEL = { learning: ["", ""], test_passed: ["İngilizce sınavı kaldı", "bstat-passed"], sealed: ["Sınavı geçildi ✓", "bstat-sealed"] };
    const current = await Blocks.current();
    const rows = BLOCKS.map(b => {
      const st = states.get(b.id), m = Blocks.masteryOf(b, cards), [label, cls] = LABEL[st.status] || LABEL.learning;
      return h("button", { class: `block-row ${st.status === "sealed" ? "block-sealed" : ""}`, onclick: () => { App.selectedBlock = b.id; UI.navigate("/block"); } },
        h("div", { class: "block-icon" }, b.icon),
        h("div", { class: "block-main" },
          h("div", { class: "block-title" }, `${b.id}. ${b.name}`,
            label ? h("span", { class: `block-status ${cls}` }, label) : current && current.id === b.id ? h("span", { class: "block-status bstat-learning" }, "Sıradaki öneri") : null),
          h("div", { class: "block-bar" }, h("div", { class: "block-bar-fill", style: { width: `${(m.mastered / m.total) * 100}%` } })),
          h("div", { class: "block-sub muted" }, `${m.total} soru · ${m.seen} çalışıldı · ${m.mastered} biliyorsun`)),
        h("div", { class: "block-chev" }, "›"));
    });

    /* ---- onay bekleyen sesli örnek (manifestte sample:true iken görünür) ---- */
    let sample = null;
    if (Media.data.sample) {
      const ids = Object.keys(Media.data.q).map(Number), pic = ids.filter(id => Media.scene(id)), plain = ids.filter(id => !Media.scene(id));
      const open = (list, voice) => () => { StudyView.sampleIds = list; StudyView.sampleVoice = voice; StudyView.targetBlock = null; StudyView.mode = "sample"; UI.navigate("/study"); };
      sample = h("div", { class: "card" }, h("h3", {}, "Yeni sesler: 10 soruluk örnek"),
        h("p", { class: "small muted" }, "Resimlide kadın, resimsizde erkek memur sorar. Hangisi daha çok aklında kaldı?"),
        h("div", { class: "row-btns" },
          h("button", { class: "btn btn-outline", onclick: open(pic, "f") }, `Resimli ${pic.length} soru`),
          h("button", { class: "btn btn-outline", onclick: open(plain, "m") }, `Resimsiz ${plain.length} soru`)));
    }

    const listenN = App.pool().filter(q => cards.get(q.id).seen > 0 && Media.listenable(q)).length;
    root.appendChild(h("div", { class: "page home" },
      h("div", { class: "home-main" },
        h("div", { class: "hero" }, h("h1", {}, "🇺🇸 US Citizenship"), line ? h("p", { class: "sub" }, line) : null),
        banners.slice(0, 2),
        jobCards,
        sample,
        h("div", { class: "row-btns" },
          h("button", { class: "btn btn-outline", onclick: () => UI.navigate("/listen") }, "🎧 Dinle", h("div", { class: "btn-sub" }, listenN ? "Telefon cepte" : "Kulaklıkla")),
          h("button", { class: "btn btn-outline", onclick: () => UI.navigate("/voice") }, "🗣️ Sesle çalış", h("div", { class: "btn-sub" }, "Dokunmadan"))),
        h("div", { class: "card stat-row" },
          h("div", { class: "stat" }, h("div", { class: "stat-num accent" }, `${stats.masteredTotal}/${stats.total}`), h("div", { class: "stat-label" }, "Biliyorsun")),
          h("div", { class: "stat" }, h("div", { class: "stat-num" }, String(stats.seen)), h("div", { class: "stat-label" }, "Çalıştığın")),
          h("div", { class: "stat" }, h("div", { class: "stat-num" }, String(streak)), h("div", { class: "stat-label" }, "Gün üst üste"))),
        recs.length ? h("div", { class: "rec-strip" }, recs.map(r => h("button", { class: "rec-chip", onclick: () => {
          if (r.action.blockId) App.selectedBlock = r.action.blockId;
          if (r.action.mode) App.testMode = r.action.mode;
          UI.navigate(r.action.route);
        } }, h("span", { class: "rec-icon" }, r.icon), h("span", {}, r.text)))) : null),
      h("div", { class: "home-side" },
        h("h3", { class: "section-title" }, "Konular"),
        h("p", { class: "small muted" }, "Sıra bir öneridir; istediğin konudan başlayabilirsin."),
        h("div", { class: "block-map" }, rows),
        h("div", { class: "row-btns" },
          h("button", { class: "btn btn-outline", onclick: () => UI.navigate("/exam") }, "🎓 Deneme sınavı"),
          stats.seen >= 3 ? h("button", { class: "btn btn-outline", onclick: () => { App.testMode = "drill"; UI.navigate("/blocktest"); } }, "En zor 10 sorun") : null))));
  }
};
