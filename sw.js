/* =========================================================================
 * sw.js — Service Worker: önbellek-öncelikli, ilk yüklemeden sonra
 * tamamen çevrimdışı çalışma. Sürüm değişince eski önbellek temizlenir.
 * ========================================================================= */
"use strict";

const VERSION = "v18";
const CACHE = "us-citizenship-" + VERSION;
/* Sesler ve resimler ayrı durur: yeni sürümde yeniden inmez.
 * Dosya adında içeriğin izi var; içerik değişirse ad da değişir. */
const MEDIA_CACHE = "us-citizenship-media";

const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/app.css",
  "./js/dates.js",
  "./js/states-data.js",
  "./js/data.js",
  "./js/accept.js",
  "./js/cues.js",
  "./js/best.js",
  "./js/freq.js",
  "./js/mnemo.js",
  "./js/lang-tr.js",
  "./js/lang-es.js",
  "./js/english-data.js",
  "./js/interview-data.js",
  "./js/n400-data.js",
  "./media/manifest.js",
  "./js/db.js",
  "./js/srs.js",
  "./js/plan.js",
  "./js/speech.js",
  "./js/media.js",
  "./js/lang.js",
  "./js/blocks.js",
  "./js/advisor.js",
  "./js/pricing.js",
  "./js/entitlements.js",
  "./js/payments.js",
  "./js/coach.js",
  "./js/selfcheck.js",
  "./js/ui.js",
  "./js/karaoke.js",
  "./js/answer.js",
  "./js/listen-engine.js",
  "./js/views/wizard.js",
  "./js/views/home.js",
  "./js/views/study.js",
  "./js/views/block.js",
  "./js/views/exam.js",
  "./js/views/english.js",
  "./js/views/interview.js",
  "./js/views/form.js",
  "./js/views/listen.js",
  "./js/views/progress.js",
  "./js/views/settings.js",
  "./js/views/paywall.js",
  "./js/views/billing.js",
  "./js/app.js",
  "./legal/style.css",
  "./legal/terms.html",
  "./legal/privacy.html",
  "./legal/refund.html",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  /* Dosyalar tarayıcının eski kopyasından DEĞİL ağdan alınır (?sürüm + reload);
   * yoksa yeni sürümün içine 10 dakikalık eski dosyalar karışabiliyordu. */
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(ASSETS.map(async (a) => {
      const res = await fetch(a + "?" + VERSION, { cache: "reload" });
      if (!res.ok) throw new Error(a + ": " + res.status);
      await c.put(a, res);
    }))).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== MEDIA_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // API çağrıları (Claude koç) asla önbelleklenmez — doğrudan ağa gider
  if (url.origin !== location.origin) return;
  if (e.request.method !== "GET") return;
  if (/\/media\/.+\.(mp3|webp|jpg|png|mp4)$/.test(url.pathname)) return e.respondWith(media(e.request));
  // önbellek öncelikli, yoksa ağ, o da yoksa index.html (SPA)
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) =>
      hit ||
      fetch(e.request).then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return res;
      }).catch(() => e.request.mode === "navigate" ? caches.match("./index.html") : Response.error())
    )
  );
});

/* Safari sesi parça parça ister (Range); önbellekten 206 ile yanıtlanır */
async function media(req) {
  const cache = await caches.open(MEDIA_CACHE);
  let hit = await cache.match(req.url, { ignoreVary: true });
  if (!hit) {
    const res = await fetch(req.url);
    if (res.status !== 200) return res;
    await cache.put(req.url, res.clone());
    hit = res;
  }
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  if (!m || (!m[1] && !m[2])) return hit;
  const buf = await hit.arrayBuffer(), size = buf.byteLength;
  const from = m[1] ? +m[1] : Math.max(0, size - +m[2]), to = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  if (from >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  return new Response(buf.slice(from, to + 1), { status: 206, headers: {
    "Content-Type": hit.headers.get("Content-Type") || "audio/mpeg", "Content-Length": String(to - from + 1),
    "Content-Range": `bytes ${from}-${to}/${size}`, "Accept-Ranges": "bytes" } });
}
