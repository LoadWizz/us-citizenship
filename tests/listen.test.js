/* Kulaklık dosyası: gerçek media/ kayıtlarıyla kurulur, süre ve çözülme ffmpeg ile denetlenir. */
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process"), load = require("./load.js");
const root = path.join(__dirname, "..");
const files = ["js/dates.js", "js/states-data.js", "js/data.js", "js/accept.js", "js/best.js", "media/manifest.js", "js/lang-tr.js", "js/srs.js", "js/speech.js", "js/lang.js", "js/media.js", "js/listen-engine.js"];
const c = load(files, ["QUESTIONS", "ListenEngine", "Media", "MEDIA", "SRS", "officialsFor", "effectiveAnswers"], {
  speechSynthesis: { getVoices: () => [], addEventListener() {}, cancel() {} }, addEventListener() {}, Blob,
  fetch: async u => { const b = fs.readFileSync(path.join(root, u)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; } });
const cards = new Map(c.QUESTIONS.map((q, i) => [q.id, { ...c.SRS.newCard(q.id), seen: 1, state: "review" }]));
c.App = { settings: { officials: c.officialsFor("TN"), ttsRate: 1 }, answersOf: q => c.effectiveAnswers(q, c.officialsFor("TN")), pool: () => c.QUESTIONS, cards: async () => cards, shuffle: a => [...a].sort(() => Math.random() - .5) };
let bad = 0; const ok = (n, p, d = "") => { if (!p) { bad++; console.log("HATA", n, d); } };
(async () => {
  const n = c.QUESTIONS.filter(c.Media.listenable).length;
  if (!n) { console.log("ATLANDI: media/ içinde kayıt yok"); return; }
  for (const [name, opt] of [["15 dk", { minutes: 15 }], ["60 dk deneme", { minutes: 60, test: true }]]) {
    const r = await c.ListenEngine.build(opt), count = {};
    r.marks.forEach((m, i) => { count[m.qid] = (count[m.qid] || 0) + 1; if (i && n > 1) ok(name + ": arka arkaya aynı soru", m.qid !== r.marks[i - 1].qid); });
    if (!opt.test) ok(name + ": en çok 3 tekrar", Math.max(...Object.values(count)) <= 3);
    else ok(name + ": 60 dakika doluyor", r.seconds >= 3500 && r.seconds < 4200, r.seconds);
    const f = path.join(os.tmpdir(), "dinle-" + process.pid + ".mp3"); fs.writeFileSync(f, Buffer.from(await r.blob.arrayBuffer()));
    const d = spawnSync("ffmpeg", ["-v", "error", "-i", f, "-f", "s16le", "-ar", "24000", "-ac", "1", "-"], { maxBuffer: 1 << 30 });
    const real = d.stdout.length / 48000; fs.unlinkSync(f);
    ok(name + ": süre tutuyor", Math.abs(real - r.seconds) < 0.5, `${real} / ${r.seconds}`);
    ok(name + ": bozuk çerçeve yok", !d.stderr.toString().trim(), d.stderr.toString().slice(0, 300));
    /* işaretler gerçek sesle örtüşüyor mu: soru başında ses, cevap öncesi sessizlik */
    const loud = (a, b) => { let m = 0; for (let i = Math.floor(a * 24000); i < b * 24000; i++) m = Math.max(m, Math.abs(d.stdout.readInt16LE(i * 2))); return m; };
    let off = 0; for (const m of r.marks) if (loud(m.start, m.start + 0.8) < 500 || loud(m.answer, m.answer + 0.8) < 500 || loud(m.answer - 3, m.answer - 0.3) > 200) off++;
    ok(name + ": soru ve cevap yerinde", off === 0, `${off} kayma`);
    console.log(`${name}: ${r.marks.length} soru sırası, ${(r.seconds / 60).toFixed(1)} dk, ${(r.blob.size / 1e6).toFixed(1)} MB`);
  }
  console.log(bad ? `${bad} HATA` : "TAMAM kulaklık"); process.exitCode = bad ? 1 : 0;
})();
