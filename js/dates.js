/* =========================================================================
 * dates.js — Gün hesabı. Her şey TELEFONUN kendi gününe göredir.
 * Kural: gün anahtarı "YYYY-MM-DD" yerel parçalardan kurulur; toISOString ya
 * da new Date("YYYY-MM-DD") kullanılmaz (ikisi de Londra saatine göredir).
 * ========================================================================= */
"use strict";

const Day = (() => {
  const p2 = n => String(n).padStart(2, "0");
  function key(d = new Date()) { d = new Date(d); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
  function parse(k) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || "");
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getMonth() === +m[2] - 1 ? d : null;          // 31 Şubat gibi tarihler geçersiz
  }
  function start(d = new Date()) { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(k, n) { const d = parse(k); return key(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); }
  /* Yıl ekleme: 29 Şubat artık olmayan yılda 1 Mart olur */
  function addYears(k, n) { const d = parse(k); return key(new Date(d.getFullYear() + n, d.getMonth(), d.getDate())); }
  function addMonths(k, n) {
    const d = parse(k), t = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    return key(new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last)));
  }
  /* b - a, gün olarak (yaz saati geçişinden etkilenmez) */
  function diff(a, b) {
    const x = parse(a), y = parse(b);
    return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
  }
  function text(k, opts = { day: "numeric", month: "long", year: "numeric" }) { const d = parse(k); return d ? d.toLocaleDateString("tr-TR", opts) : ""; }
  function startMs(k) { return parse(k).getTime(); }
  return { key, parse, start, addDays, addYears, addMonths, diff, text, startMs };
})();
