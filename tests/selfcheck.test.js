/* Uygulamanın kendi doğrulamasını Node içinde çalıştırır; dosya listesi index.html'den gelir. */
const fs = require("fs"), path = require("path"), load = require("./load.js");
const root = path.join(__dirname, ".."), html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const files = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
let bad = 0;
for (const f of files) { if (!fs.existsSync(path.join(root, f))) { console.log("dosya yok:", f); bad++; } if (!sw.includes(`"./${f}"`)) { console.log("sw.js listesinde yok:", f); bad++; } }
for (const a of [...sw.matchAll(/^  "\.\/(.+?)"/gm)].map(m => m[1])) if (!fs.existsSync(path.join(root, a))) { console.log("sw.js'teki dosya yok:", a); bad++; }
const quiet = { log() {}, group() {}, groupEnd() {}, warn() {}, error() {} };
const el = { addEventListener() {} };
const c = load(files, ["SelfCheck"], { console: quiet, document: { ...el, querySelectorAll: () => [] }, addEventListener() {}, location: { hash: "", hostname: "" }, localStorage: { getItem: () => null, setItem() {} }, indexedDB: {} });
const r = c.SelfCheck.run();
for (const x of r.results) if (!x.pass) { console.log("HATA", x.name, x.detail); bad++; }
console.log(bad ? `${bad} HATA` : `TAMAM ${r.total} kontrol, ${files.length} dosya`);
process.exit(bad ? 1 : 0);
