/* =========================================================================
 * plan.js — Sihirbaz cevaplarından tarih ve günlük plan (saf hesap, internet yok)
 *
 * Hukuki sayıların kaynağı: Form N-400 talimatı, 01/30/26 baskısı
 *   "List of General Eligibility Requirements", "Early Filing",
 *   "Eligibility Based on Marriage", "Physical Presence".
 *   5 yıl / 3 yıl, en çok 90 gün erken, 913 / 548 gün, 3 ay, 18 yaş.
 * Uygulama "uygunsun" ya da "uygun değilsin" DEMEZ; yalnız verilen tarihlere
 * göre gün hesaplar ve resmî sayfaya bağlar.
 * ========================================================================= */
"use strict";

const Plan = (() => {
  const EARLY_DAYS = 90;
  const FIRST_ROUND_PER_DAY = 5;
  const later = (...k) => k.filter(Boolean).sort().pop() || null;

  /* a: sihirbaz cevapları. today: "YYYY-MM-DD". */
  function eligibility(a, today = Day.key()) {
    const out = { earliest: null, basis: null, fullDay: null, notes: [], exempt: null };
    const rs = Day.parse(a.residentSince) ? a.residentSince : null;
    const birth = Day.parse(a.birth) ? a.birth : null;
    const adult = birth ? Day.addYears(birth, 18) : null;

    if (rs) {
      const five = Day.addYears(rs, 5);
      const options = [{ basis: 5, fullDay: five, earliest: later(Day.addDays(five, -EARLY_DAYS), adult) }];
      if (a.married === "yes" && Day.parse(a.marriedSince) && Day.parse(a.spouseCitizenSince)) {
        const three = Day.addYears(rs, 3);
        /* 90 gün erken yalnız oturma süresi içindir; evlilik ve eşin vatandaşlığı başvuru günü dolmuş olmalı */
        options.push({ basis: 3, fullDay: three, earliest: later(Day.addDays(three, -EARLY_DAYS), adult,
          Day.addYears(a.marriedSince, 3), Day.addYears(a.spouseCitizenSince, 3)) });
      }
      options.sort((x, y) => x.earliest < y.earliest ? -1 : x.earliest > y.earliest ? 1 : y.basis - x.basis);
      Object.assign(out, options[0]);
    }
    if (a.trip === "1y") out.notes.push({ id: "trip1y", legal: true, text: "1 yıl ya da daha uzun tek bir yolculuk oturma süresini genelde keser. Bu durumda aşağıdaki tarih geçerli olmayabilir. Başvurmadan önce bir göçmenlik avukatına sor." });
    if (a.trip === "6m") out.notes.push({ id: "trip6m", legal: true, text: "6 aydan uzun yolculukta USCIS, ABD'deki oturmanın kesilmediğini belgelemeni ister. Bir göçmenlik avukatına sormanı öneririz." });
    const away = a.daysAway === "" || a.daysAway === null || a.daysAway === undefined ? null : +a.daysAway;
    if (away !== null && !isNaN(away)) {
      const need = out.basis === 3 ? 548 : 913;
      const window = out.basis === 3 ? 1095 : 1825;
      if (window - away < need) out.notes.push({ id: "presence", legal: true, text: `Yurt dışında yazdığın gün sayısıyla ABD'de geçen süren ${need} günün altında görünüyor. Başvuru günü en az ${need} gün içeride olmuş olman istenir.` });
    }
    if (a.state3m === "no") out.notes.push({ id: "state3m", legal: false, text: "Başvurduğun eyalette (ya da USCIS bölgesinde) en az 3 aydır yaşıyor olman istenir." });
    if (a.health === "yes") out.notes.push({ id: "n648", legal: true, text: "Öğrenmeyi engelleyen sürekli bir sağlık durumu için N-648 formu vardır. Doktor doldurur. uscis.gov/n-648 sayfasına bak." });

    /* İngilizce muafiyetleri: yaş ve süre BAŞVURU GÜNÜ dolmuş olmalı */
    if (rs && birth) {
      const at = a.filed === "yes" || a.filed === "date" ? today : later(out.earliest, today);
      const ageOk = y => Day.addYears(birth, y) <= at, lprOk = y => Day.addYears(rs, y) <= at;
      if (ageOk(65) && lprOk(20)) out.exempt = "65/20";
      else if (ageOk(50) && lprOk(20)) out.exempt = "50/20";
      else if (ageOk(55) && lprOk(15)) out.exempt = "55/15";
    }
    return out;
  }

  /* Çalışma takvimi. newLeft: hiç çalışılmamış soru sayısı. */
  function schedule(a, elig, newLeft, today = Day.key()) {
    const s = { mode: "now", perDay: FIRST_ROUND_PER_DAY, startDay: today, firstRoundDay: null, fits: true, easyFirst: false, daysLeft: null };
    const round = (from, per) => newLeft ? Day.addDays(from, Math.ceil(newLeft / per) - 1) : null;
    if (a.filed === "date" && Day.parse(a.interview)) {
      const left = Day.diff(today, a.interview);
      s.mode = left < 0 ? "after" : "interview";
      s.daysLeft = left;
      if (left >= 0 && newLeft) {
        const learnDays = Math.max(1, left - 14);          // en az 2 hafta tekrar kalsın
        const need = Math.ceil(newLeft / learnDays);
        s.perDay = Math.max(left < 42 ? 8 : FIRST_ROUND_PER_DAY, need);
        if (s.perDay > 20) { s.perDay = 20; s.easyFirst = true; s.fits = Math.ceil(newLeft / 20) <= left; }
      }
    } else if (a.filed === "yes") {
      s.mode = "waiting";
    } else if (a.filed === "no" && elig.earliest) {
      const roundDays = Math.ceil(newLeft / FIRST_ROUND_PER_DAY);
      const start = Day.addDays(elig.earliest, -roundDays);
      if (newLeft && start > today) { s.mode = "later"; s.startDay = start; }
    }
    s.firstRoundDay = round(s.startDay, s.perDay);
    return s;
  }

  /* Saat metni "23:00" → dakika */
  function mins(t) { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function hhmm(m) { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }
  /* Akşam çalışması yatmadan 30–60 dk önce biter: 20 dk'lık çalışma, 45 dk pay */
  function times(a) {
    const bed = mins(a.bed), wake = mins(a.wake);
    return { evening: hhmm((bed === null ? 23 * 60 : bed) - 65), morning: hhmm((wake === null ? 7 * 60 : wake) + 30) };
  }
  /* Şu an hangi iş önde? */
  function partOfDay(a, now = new Date()) {
    const t = mins(times(a).evening), n = now.getHours() * 60 + now.getMinutes();
    const from = ((t - 180) + 1440) % 1440;               // akşam işi 3 saat önceden öne geçer
    const inRange = (n - from + 1440) % 1440 < 180 + 120;
    return inRange ? "evening" : "day";
  }

  /* İsim kontrolü: 3 ve 16 Ocak 2027 ile görüşme haftası */
  const NAME_CHECKS = ["2027-01-03", "2027-01-16"];
  function namesDue(checkedOn, interview, today = Day.key()) {
    if (NAME_CHECKS.some(d => d <= today && (!checkedOn || checkedOn < d))) return true;
    if (interview && Day.parse(interview)) {
      const left = Day.diff(today, interview);
      if (left >= 0 && left <= 7 && (!checkedOn || Day.diff(checkedOn, interview) > 7)) return true;
    }
    return false;
  }

  /* Telefon takvimi dosyası: sunucu yok, bildirim telefonun kendi takviminden */
  function calendar({ startDay, evening, morning, until = null }) {
    const d = k => k.replace(/-/g, ""), t = m => m.replace(":", "") + "00";
    const end = until ? ";UNTIL=" + d(until) + "T235959" : "";
    const ev = (uid, day, time, minutes, title) => ["BEGIN:VEVENT", `UID:${uid}@us-citizenship`, `DTSTAMP:${d(startDay)}T000000Z`,
      `DTSTART:${d(day)}T${t(time)}`, `DURATION:PT${minutes}M`, `RRULE:FREQ=DAILY${end}`, `SUMMARY:${title}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${title}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"].join("\r\n");
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//US Citizenship//TR", "CALSCALE:GREGORIAN",
      ev("aksam", startDay, evening, 20, "Vatandaşlık: akşam çalışması"),
      ev("sabah", Day.addDays(startDay, 1), morning, 10, "Vatandaşlık: sabah tekrarı"),
      "END:VCALENDAR", ""].join("\r\n");
  }

  return { eligibility, schedule, times, partOfDay, namesDue, calendar, NAME_CHECKS, FIRST_ROUND_PER_DAY };
})();
