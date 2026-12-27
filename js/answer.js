/* =========================================================================
 * answer.js — Cevap verme kutusu (çalışma, deneme sınavı, konu sınavı ortak)
 *
 * Üç yol, sırayla:
 *   1) Ses tanıma: uygulama dinler ve kurala göre değerlendirir
 *   2) Ses kaydı : söylersin, doğrusuyla yan yana dinlersin, sen işaretlersin
 *   3) Hiçbiri yoksa: cevabı görür, sen işaretlersin ("biliyorsun" sayılmaz)
 * onDone({ ok, spoken, self, heard, tier, matched, confusedWith })
 * ========================================================================= */
"use strict";

const AnswerBox = {
  way() {
    if (App.settings.nativeCivics) return Recorder.available() ? "record" : "self";
    if (Speech.micUsable()) return "stt";
    return Recorder.available() ? "record" : "self";
  },

  /* opts: {mode, onDone, onGiveUp, giveUpText} */
  mount(q, opts) {
    const { h } = UI;
    const box = h("div", { class: "answer-box" });
    const st = { said: [], startedAt: Date.now(), closed: false };
    const finish = r => { if (st.closed) return; st.closed = true; Speech.stopListening(); Recorder.cancel(); opts.onDone(r); };
    const giveUp = () => { if (st.closed) return; st.closed = true; Speech.stopListening(); Recorder.cancel(); opts.onGiveUp(st); };
    const api = { el: box, listen: () => {}, close: () => { st.closed = true; } };

    const giveBtn = () => h("button", { class: "btn btn-ghost", "data-key": "g", onclick: giveUp }, opts.giveUpText || "Cevabı göster");
    const draw = (msg, buttons, cls = "") => {
      if (st.closed) return;
      box.innerHTML = "";
      box.appendChild(h("div", { class: "speech-status " + cls, role: "status" }, msg));
      box.appendChild(h("div", { class: "step-btns" }, buttons));
    };

    /* ---------- 1) ses tanıma ---------- */
    const mic = (label = "🎤 Cevabı söyle") => h("button", { class: "btn btn-primary btn-big", "data-key": "m", onclick: () => listen() }, label);
    const listen = () => {
      if (st.closed) return;
      draw([h("span", {}, "🎙️ "), h("b", {}, st.said.length ? "Kalanını söyle…" : "Cevabını söyle…")], [giveBtn()], "listening");
      let got = false;
      Speech.listen({
        onResult: async (alts) => {
          got = true;
          if (st.closed) return;
          const answers = App.answersOf(q);
          /* çok cevaplı soruda önceki söylediklerin de sayılır */
          const joined = st.said.length ? alts.map(a => [...st.said, a].join(" and ")) : [];
          let res = Speech.matchAnswer(alts, answers, q);
          if (!res.match && joined.length) { const r2 = Speech.matchAnswer(joined, answers, q); if (r2.match || r2.have > res.have) res = r2; }
          const ms = Date.now() - st.startedAt;
          const log = verdict => App.logAttempt({ qid: q.id, mode: opts.mode, heard: alts[0], expected: answers[0] || null, verdict, ms });
          if (res.match) { await log(res.tier); return finish({ ok: true, spoken: true, heard: res.heard, tier: res.tier, matched: res.best.answer }); }
          if (Speech.looksLikeEcho(q.q, alts[0], answers))
            return draw("🔁 Sorunun sesi duyuldu. Okuma bitince cevabı söyle.", [mic("🎤 Tekrar dene"), giveBtn()]);
          st.lastHeard = alts[0];
          st.confusedWith = AnswerBox.findConfusion(q, alts);
          const heard = h("div", { class: "small muted" }, `Duyulan: “${alts[0]}”`);
          if (res.opposite) { await log("ters"); return draw([h("b", {}, "Bu, tersi anlama geliyor."), heard], [mic("🎤 Tekrar dene"), giveBtn()], "warn"); }
          if (res.need > 1 && res.have > 0) {
            st.said.push(alts[0]); await log("eksik");
            return draw([h("b", {}, `${res.have} tane söyledin, ${res.need} tane gerekiyor.`), heard], [mic(`🎤 ${res.need - res.have} tane daha söyle`), giveBtn()], "warn");
          }
          await log("eşleşmedi");
          draw([h("span", {}, "Eşleşmedi."), heard], [mic("🎤 Tekrar dene"), giveBtn()]);
        },
        onError: (err) => {
          got = true;
          if (st.closed) return;
          if (!Speech.micUsable()) return start(Speech.sttErrorMessage(err));
          draw(Speech.sttErrorMessage(err), [mic("🎤 Tekrar dene"), giveBtn()]);
        },
        onEnd: () => { if (!got && !st.closed) draw("Ses duyulmadı.", [mic("🎤 Tekrar dene"), giveBtn()]); }
      });
    };

    /* ---------- 2) ses kaydı ---------- */
    const recordStart = async () => {
      try { await Recorder.start(); }
      catch (_) { return self("Mikrofon açılamadı. Cevabı yüksek sesle söyle, sonra kontrol et."); }
      if (st.closed) return Recorder.cancel();
      draw([h("b", {}, "🔴 Kaydediyor… cevabını söyle")], [h("button", { class: "btn btn-primary btn-big", "data-key": "m", onclick: async () => compare(await Recorder.stop()) }, "⏹ Bitti")], "listening");
    };
    const compare = (url) => {
      if (st.closed) return;
      box.innerHTML = "";
      box.appendChild(UI.answerCard(q, { natLang: App.settings.nativeCivics ? "tr" : null }));
      box.appendChild(h("div", { class: "card" },
        h("p", { class: "small muted" }, "Kendi sesini doğru cevapla karşılaştır. Kayıt cihazından çıkmaz."),
        h("div", { class: "step-btns" },
          url ? h("button", { class: "btn btn-outline", onclick: () => { Speech.stopSpeaking(); new Audio(url).play(); } }, "▶ Benim sesim") : null,
          Voice.available() ? h("button", { class: "btn btn-outline", "data-key": "r", onclick: () => Voice.answer(q) }, "▶ Doğrusu") : null)));
      box.appendChild(selfMarks(!!url));
    };
    const selfMarks = (spoken) => {
      const need = (ACCEPT[q.id] || {}).need || 1;
      const mark = async ok => {
        await App.logAttempt({ qid: q.id, mode: opts.mode, verdict: ok ? "kendi: doğru" : "kendi: yanlış", ms: Date.now() - st.startedAt });
        finish({ ok, spoken: ok && spoken, self: true });
      };
      return h("div", {},
        need > 1 ? h("p", { class: "small muted center" }, `Bu soru ${need} cevap ister.`) : null,
        h("div", { class: "grade-row two" },
          h("button", { class: "btn grade-btn grade-good btn-big", "data-key": "1", onclick: () => mark(true) }, "✓ Doğru söyledim"),
          h("button", { class: "btn grade-btn grade-again btn-big", "data-key": "2", onclick: () => mark(false) }, "✗ Olmadı")));
    };

    /* ---------- 3) kendin işaretle ---------- */
    const self = (msg) => draw(msg, [h("button", { class: "btn btn-primary btn-big", "data-key": "enter", onclick: () => compare(null) }, "Söyledim, kontrol et")]);

    const start = (note = "") => {
      const way = AnswerBox.way();
      if (way === "stt") draw(note, [mic(), giveBtn()]);
      else if (way === "record") draw(note || "Bu tarayıcı cevabı kendisi değerlendiremiyor. Sesini kaydet, doğrusuyla karşılaştır.",
        [h("button", { class: "btn btn-primary btn-big", "data-key": "m", onclick: recordStart }, "🎤 Cevabı söyle"), giveBtn()]);
      else self(note || "Cevabı yüksek sesle söyle, sonra kontrol et.");
    };
    start();
    api.listen = () => { if (!st.closed && AnswerBox.way() === "stt") listen(); };
    return api;
  },

  /* Söylenen cevap başka bir sorununsa: "karıştırdın" diyebilmek için */
  findConfusion(q, alts) {
    for (const o of QUESTIONS) {
      if (o.id === q.id || o.pers || (ACCEPT[o.id] || {}).num !== undefined) continue;
      const near = o.cat === q.cat || (Blocks.ofQuestion(o.id) || {}).id === (Blocks.ofQuestion(q.id) || {}).id;
      if (near && Speech.matchAnswer([alts[0]], o.a, o).match) return o.id;
    }
    return null;
  }
};
