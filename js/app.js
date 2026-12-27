/* =========================================================================
 * app.js — Uygulama çekirdeği: ayarlar, kart durumu, plan hesapları, önyükleme
 * ========================================================================= */
"use strict";

const App = {
  settings: null,
  wizard: null,          // sihirbaz cevapları (yalnız bu cihazda; yedeğe ancak istenirse girer)
  selfCheck: null,
  _cardCache: null,

  DEFAULT_SETTINGS: {
    state: null,           // "TN" gibi; vali, senatör ve başkent buradan gelir
    officialsEdited: {},   // kullanıcının elle yazdığı isimler
    namesCheckedOn: null,
    langMode: null,        // null = ilk açılış | "bilingual" | "en"
    newPerDay: 5,
    autoTTS: true,
    ttsRate: 0.72,     // İngilizce BAŞLANGIÇ hızı; soru öğrenildikçe doğal hıza çıkar
    ttsRateTr: 0.95,
    officer: "surprise",   // surprise | f | m
    listenOnly: true,      // sınavda soru yalnız duyulur, yazısı istenirse açılır
    realisticExam: true,   // 12 doğru / 9 yanlışta erken bitir
    examList: "full",      // full = 128 soru | "65" = 65/20 kısa liste
    nativeCivics: false,   // 50/20 ve 55/15: vatandaşlık soruları Türkçe
    theme: "auto",         // auto | light | dark
    apiKey: "",
    coachModel: "claude-sonnet-4-6"
  },

  isBilingual() { return !!this.settings.langMode && this.settings.langMode !== "en"; },
  nativeLang()  { return this.isBilingual() ? "tr" : null; },

  async loadSettings() {
    const saved = await DB.getKV("settings");
    const s = this.settings = { ...this.DEFAULT_SETTINGS, ...(saved || {}) };
    let changed = false;
    if (saved && !saved.rateV2) { s.ttsRate = Math.min(s.ttsRate, 0.72); s.rateV2 = true; changed = true; }
    if (saved && !saved.v18) { this.upgradeSettingsV18(s, saved); changed = true; }
    if (!saved) { s.rateV2 = s.v18 = true; }
    this.refreshOfficials();
    if (changed) await DB.setKV("settings", s);
    this.wizard = await DB.getKV("wizard");
    SRS.setInterview(this.interviewDay());
    return s;
  },

  /* v17 → v18, bir kez. Eski varsayılan (günde 12) 5 olur; kullanıcı kendi
   * sayısını seçmişse dokunulmaz. Kayıtlı isimlerden bugünkü listeyle aynı
   * olanlar listeye bağlanır (liste yenilenince onlar da yenilenir), farklı
   * olanlar "elle yazılmış" sayılır ve korunur. */
  upgradeSettingsV18(s, saved) {
    if (saved.newPerDay === 12) s.newPerDay = 5;
    const old = saved.officials || {};
    const row = STATES.find(x => old.capital && x[2].toLowerCase() === old.capital.trim().toLowerCase());
    s.state = saved.state || (row ? row[0] : null);
    const base = officialsFor(s.state), edited = {};
    for (const k of OFFICIAL_KEYS) if (old[k] && old[k] !== base[k]) edited[k] = old[k];
    s.officialsEdited = edited;
    s.v18 = true;
  },

  refreshOfficials() {
    const s = this.settings, out = officialsFor(s.state);
    for (const k of OFFICIAL_KEYS) if (s.officialsEdited && s.officialsEdited[k]) out[k] = s.officialsEdited[k];
    s.officials = out;
  },
  async setState(code) {
    const s = this.settings;
    if (s.state !== code) for (const k of ["governor", "senator1", "senator2", "capital"]) delete s.officialsEdited[k];
    s.state = code || null;
    this.refreshOfficials();
    await this.saveSettings();
  },
  async setOfficial(key, value) {
    const s = this.settings, v = value.trim();
    if (!v || v === officialsFor(s.state)[key]) delete s.officialsEdited[key]; else s.officialsEdited[key] = v;
    this.refreshOfficials();
    await this.saveSettings();
  },

  interviewDay() { const w = this.wizard; return (w && w.filed === "date" && Day.parse(w.interview)) ? w.interview : null; },
  async saveWizard(answers) {
    this.wizard = answers;
    await DB.setKV("wizard", answers);
    SRS.setInterview(this.interviewDay());
  },
  async plan() {
    const w = this.wizard || {}, cards = await this.cards();
    const left = this.pool().filter(q => cards.get(q.id).state === "new").length;
    const elig = Plan.eligibility(w);
    return { elig, sched: Plan.schedule(w, elig, left), left };
  },

  /* Dile göre okuma hızı */
  rateFor(lang) { return lang === "tr" ? this.settings.ttsRateTr : this.settings.ttsRate; },
  /* Soru öğrenildikçe memur doğal hıza yaklaşır (stage 0 → ayar, 4+ → 1.0) */
  rateForCard(card) {
    const base = this.settings.ttsRate, st = card && card.state === "review" ? card.stage : 0;
    return base >= 1 ? base : Math.min(1, base + (1 - base) * Math.min(1, st / 4));
  },

  async saveSettings() {
    await DB.setKV("settings", this.settings);
    this.applyTheme();
  },

  applyTheme() {
    const t = this.settings.theme;
    const root = document.documentElement;
    if (t === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", t);
  },

  /* ---------- soru havuzu ---------- */
  answersOf(q) { return effectiveAnswers(q, this.settings.officials); },
  hasAnswer(q) { return this.answersOf(q).length > 0; },   // eyalet/temsilci girilmemişse false
  inList(q) { return this.settings.examList === "65" ? q.star : true; },
  pool() { return QUESTIONS.filter(q => this.inList(q) && this.hasAnswer(q)); },
  missingNames() { return QUESTIONS.filter(q => this.inList(q) && !this.hasAnswer(q)); },
  examRules() { return this.settings.examList === "65" ? { ask: 10, pass: 6, fail: 5 } : { ask: 20, pass: 12, fail: 9 }; },

  /* ---------- kartlar ---------- */
  async cards() {
    if (this._cardCache) return this._cardCache;
    const rows = await DB.getAllCards();
    const old = rows.filter(c => c.stage === undefined).map(c => SRS.convertOld(c));
    if (old.length) await DB.putCards(old);             // eski düzenin kartları bir kez çevrilir
    const fixed = new Map(old.map(c => [c.id, c]));
    const map = new Map(rows.map(c => [c.id, fixed.get(c.id) || c]));
    for (const q of QUESTIONS) if (!map.has(q.id)) map.set(q.id, SRS.newCard(q.id));
    this._cardCache = map;
    return map;
  },

  /* ok: doğru mu. spoken: sesle ve sınav dilinde mi söylendi
   * ("biliyorsun" yalnız bununla sayılır). */
  /* exam: hiç öğretilmemiş soru denemede çıktıysa günlük yeni hakkını yemez;
   * yanlışsa "yeni" kalır ve ilk öğretilecekler arasına girer. */
  async gradeCard(id, ok, { spoken = false, exam = false } = {}) {
    const map = await this.cards(), card = map.get(id) || SRS.newCard(id);
    const untaught = exam && card.state === "new";
    const updated = untaught && !ok ? { ...card, missed: true }
      : { ...SRS.grade(card, ok, { spoken }), ...(untaught ? { viaExam: true } : {}) };
    map.set(id, updated);
    await DB.putCard(updated);
    await DB.markToday();
    return updated;
  },
  /* Kulaklıktaki "zor" düğmesi */
  async markHard(id) {
    const map = await this.cards(), c = SRS.markHard(map.get(id));
    map.set(id, c); await DB.putCard(c);
    await this.logAttempt({ qid: id, mode: "listen", verdict: "zor" });
  },

  /* Cevap denemesi kaydı, cihazda kalır */
  async logAttempt({ qid, mode, heard = null, expected = null, verdict, ms = null, why = null }) {
    try {
      await DB.addAttempt({ qid, mode, heard, expected, verdict, ms, why, lang: this.settings.langMode || "?", ts: Date.now() });
    } catch (_) { /* günlük tutulamazsa akış bozulmaz */ }
  },

  invalidateCards() { this._cardCache = null; },

  /* ---------- günün durumu ---------- */
  async planStats() {
    const map = await this.cards();
    const now = Date.now(), todayStart = Day.start().getTime();
    let due = 0, learning = 0, newCount = 0, seen = 0, masteredTotal = 0, introducedToday = 0;
    const pool = this.pool();
    for (const q of pool) {
      const c = map.get(q.id);
      if (SRS.isMastered(c)) masteredTotal++;
      if (c.state === "new") { newCount++; continue; }
      seen++;
      if (c.introduced >= todayStart && !c.viaExam) introducedToday++;
      if (SRS.isDue(c, now)) due++;
      if (c.state === "learning") learning++;
    }
    const newToday = Math.max(0, Math.min(this.settings.newPerDay - introducedToday, newCount));
    return { due, learning, newCount, newToday, introducedToday, seen, masteredTotal, total: QUESTIONS.filter(q => this.inList(q)).length };
  },

  async streak() {
    const set = new Set((await DB.getAllDays()).map(d => d.date));
    let k = Day.key(), n = 0;
    if (!set.has(k)) k = Day.addDays(k, -1);      // bugün çalışılmadıysa dünden saymaya başla
    while (set.has(k)) { n++; k = Day.addDays(k, -1); }
    return n;
  },

  shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },

  /* ---------- çalışma kuyrukları ----------
   *   teach : bugün öğretilecek yeni sorular (önerilen konu sırasıyla)
   *   review: günü gelenler; dün akşam öğrenilenler başta, gerisi karışık
   * extra: günlük sayı dolsa da kullanıcı isterse bir tur daha. */
  async buildStudyQueues({ blockId = null, extra = false } = {}) {
    const map = await this.cards(), now = Date.now();
    const pool = this.pool();
    const { newToday } = await this.planStats();
    const { sched } = await this.plan();
    const block = blockId ? Blocks.byId(blockId) : null;
    const order = (block ? [block] : BLOCKS).flatMap(b => b.ids);
    let fresh = pool.filter(q => order.includes(q.id) && map.get(q.id).state === "new")
      .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    if (sched.easyFirst && !block) fresh = FREQ.orderNew(fresh);
    const missed = q => map.get(q.id).missed;                       // denemede bilinemeyenler önce
    fresh = [...fresh.filter(missed), ...fresh.filter(q => !missed(q))];
    const teach = fresh.slice(0, extra ? this.settings.newPerDay : newToday);

    const yesterday = Day.start().getTime() - 36 * 3600e3;
    const due = this.shuffle(pool.filter(q => SRS.isDue(map.get(q.id), now)));
    const recent = q => map.get(q.id).introduced >= yesterday;
    return { teach, review: [...due.filter(recent), ...due.filter(q => !recent(q))] };
  },

  /* ---------- sınav soru seçimi (zayıflık + yıldız ağırlıklı; Erkan'ın kararı) ---------- */
  async pickExamQuestions(n = this.examRules().ask) {
    const map = await this.cards();
    const weighted = this.pool().map(q => {
      let w = 1 + SRS.weaknessScore(map.get(q.id));
      if (q.star) w += 1;               // ★ = resmî 65/20 listesi; gerçek sınavda daha sık çıktığına dair kanıt YOK
      return { q, w };
    });
    const picked = [];
    for (let k = 0; k < n && weighted.length; k++) {
      const total = weighted.reduce((s, x) => s + x.w, 0);
      let r = Math.random() * total;
      let idx = 0;
      for (; idx < weighted.length; idx++) { r -= weighted[idx].w; if (r <= 0) break; }
      idx = Math.min(idx, weighted.length - 1);
      picked.push(weighted[idx].q);
      weighted.splice(idx, 1);
    }
    return picked;
  },

  /* Tarayıcıdan "bu kaydı kendiliğinden silme" izni ister */
  async keepData() {
    try {
      if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
    } catch (_) { /* desteklenmiyorsa haftalık yedek hatırlatması kalır */ }
  },
  async backupDue() {
    const { seen } = await this.planStats();
    if (!seen) return false;
    const last = await DB.getKV("lastBackup");
    if (last) return Day.diff(last, Day.key()) >= 7;
    const days = (await DB.getAllDays()).map(d => d.date).sort();
    return days.length > 0 && Day.diff(days[0], Day.key()) >= 7;
  },

  /* ---------- önyükleme ---------- */
  async boot() {
    await this.loadSettings();
    await Blocks.migrate(); // 7 blok → 12 konu grubu (bir kez)
    this.applyTheme();

    /* Yetkilendirme: son bilineni yükle → checkout dönüşü varsa işle →
     * arka planda backend doğrulaması (çevrimdışıysa grace penceresi korur) */
    if (PAYMENTS_ON) {
      await Entitlements.load();
      if (typeof Payments !== "undefined") {
        try { await Payments.handleReturn(); } catch (_) {}
      }
      Entitlements.verifyWithBackend(); // beklemeden — sonuç state'i günceller
    }

    this.selfCheck = SelfCheck.run();
    if (!this.selfCheck.allPass) {
      UI.toast("⚠️ Veri doğrulama uyarısı — Ayarlar'a bak");
    }

    UI.register("/home", HomeView);
    UI.register("/welcome", WizardView);
    UI.register("/listen", ListenView);
    UI.register("/voice", VoiceView);
    UI.register("/form", FormView);
    UI.register("/study", StudyView);
    UI.register("/block", BlockView);
    UI.register("/blocktest", BlockTestView);
    UI.register("/exam", ExamView);
    UI.register("/english", EnglishView);
    UI.register("/interview", InterviewView);
    UI.register("/progress", ProgressView);
    UI.register("/settings", SettingsView);
    if (PAYMENTS_ON) { UI.register("/paywall", PaywallView); UI.register("/billing", BillingView); }
    else document.querySelectorAll('[data-route="/billing"]').forEach(x => x.remove());

    /* İlk açılış: sihirbaz. Eski kullanıcı zorlanmaz; ana sayfada kart görür. */
    if (!this.settings.langMode && location.hash !== "#/welcome") {
      location.hash = "#/welcome";
    }

    document.querySelectorAll(".navbtn").forEach(btn => {
      btn.addEventListener("click", () => {
        const r = btn.getAttribute("data-route");
        if (r === "more") UI.openSheet();
        else UI.navigate(r);
      });
    });
    document.getElementById("sheet-backdrop").addEventListener("click", UI.closeSheet);
    document.querySelectorAll(".sheet-item").forEach(item => {
      item.addEventListener("click", () => { UI.closeSheet(); UI.navigate(item.getAttribute("data-route")); });
    });

    UI.installKeys();
    this.keepData();
    window.addEventListener("hashchange", UI.renderRoute);
    await UI.renderRoute();

    /* Yeni sürüm yayınlandığında kullanıcı ESKİDE KALMAZ (6 Tem):
     * yeni SW devreye girer girmez sayfa BİR KEZ kendini yeniler —
     * kullanıcı uygulamayı açtığında hep son sürümü görür. */
    if ("serviceWorker" in navigator) {
      try {
        /* İlk kurulumda yenileme yok (sihirbaz yarım kalırdı). Güncellemede yalnız
         * ana sayfadayken yenilenir; çalışma ya da sınav ortasında beklenir. */
        const hadOld = !!navigator.serviceWorker.controller;
        let waiting = false;
        const refresh = () => {
          if (!waiting || !/^#?\/?(home)?$/.test(location.hash)) return;
          waiting = false;
          location.reload();
        };
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (!hadOld || waiting) return;
          waiting = true;
          refresh();
        });
        window.addEventListener("hashchange", refresh);
        const reg = await navigator.serviceWorker.register("sw.js");
        reg.update().catch(() => {});
        navigator.serviceWorker.ready.then(() => setTimeout(() => Media.fetchAll(), 4000));
      } catch (e) { console.warn("SW kaydı başarısız (http üzerinden normaldir):", e.message); }
    }
  }
};

window.addEventListener("DOMContentLoaded", () => App.boot());
