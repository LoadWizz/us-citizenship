/* Uygulamanın gerçek dosyalarını Node içinde yükler (tarayıcı gerekmez). */
const fs = require("fs"), path = require("path"), vm = require("vm");
module.exports = function load(files, names, extra = {}) {
  const ctx = { console, setTimeout, clearTimeout, navigator: {}, ...extra };
  ctx.window = ctx; vm.createContext(ctx);
  const src = files.map(f => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("\n;\n");
  vm.runInContext(src + "\n;" + names.map(n => `this.${n}=${n};`).join(""), ctx);
  return ctx;
};
