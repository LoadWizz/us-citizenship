/* Gün, tekrar düzeni, plan ve isim testleri: node tests/plan.test.js */
const assert = require("assert");
const { Day, SRS, Plan, STATES, officialsFor, Speech, QUESTIONS } = require("./load.js")(
  ["js/dates.js", "js/states-data.js", "js/data.js", "js/accept.js", "js/speech.js", "js/srs.js", "js/plan.js"],
  ["Day", "SRS", "Plan", "STATES", "officialsFor", "Speech", "QUESTIONS", "ACCEPT"]);
let n = 0; const eq = (a, b, m) => { n++; assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m); };
const at = (k, h = 12) => { const d = Day.parse(k); d.setHours(h); return d.getTime(); };

/* gün */
eq(Day.addDays("2010-06-10", -90), "2010-03-12", "USCIS örneği");
eq(Day.addYears("2024-02-29", 5), "2029-03-01");
eq(Day.addYears("2024-02-29", 4), "2028-02-29");
eq(Day.diff("2027-03-13", "2027-03-15"), 2, "yaz saati");
eq(Day.key(new Date(2026, 11, 27, 18, 50)), Day.key(new Date(2026, 11, 27, 19, 10)), "aynı akşam aynı gün");
eq(Day.parse("2027-02-31"), null);

/* sihirbaz: 5 yıl, 3 yıl, muafiyet, yolculuk, eksik cevap */
const T = "2010-01-05";
let e = Plan.eligibility({ filed: "no", residentSince: "2005-06-10" }, T);
eq([e.earliest, e.fullDay, e.basis], ["2010-03-12", "2010-06-10", 5]);
e = Plan.eligibility({ filed: "no", residentSince: "2007-06-10", married: "yes", marriedSince: "2005-01-01", spouseCitizenSince: "2000-01-01" }, T);
eq([e.earliest, e.basis], ["2010-03-12", 3]);
e = Plan.eligibility({ filed: "no", residentSince: "2007-06-10", married: "yes", marriedSince: "2007-05-01", spouseCitizenSince: "2000-01-01" }, T);
eq([e.earliest, e.basis], ["2010-05-01", 3], "evlilik 3 yılı başvuru günü dolmuş olmalı");
e = Plan.eligibility({ filed: "no", residentSince: "2007-06-10", married: "yes", marriedSince: "2010-01-01", spouseCitizenSince: "2009-01-01" }, T);
eq([e.earliest, e.basis], ["2012-03-12", 5], "5 yıl daha erkense o");
e = Plan.eligibility({ filed: "no", residentSince: "2005-06-10", birth: "1993-01-20" }, T);
eq(e.earliest, "2011-01-20", "18 yaş");
eq(Plan.eligibility({ residentSince: "1985-01-01", birth: "1940-01-01" }, T).exempt, "65/20");
eq(Plan.eligibility({ residentSince: "1985-01-01", birth: "1955-01-01" }, T).exempt, "50/20");
eq(Plan.eligibility({ residentSince: "1994-01-01", birth: "1953-01-01" }, T).exempt, "55/15");
eq(Plan.eligibility({ residentSince: "1996-01-01", birth: "1953-01-01" }, T).exempt, null);
eq(Plan.eligibility({ trip: "1y" }, T).notes[0].id, "trip1y");
eq(Plan.eligibility({ residentSince: "2005-06-10", daysAway: "912" }, T).notes.length, 0);
eq(Plan.eligibility({ residentSince: "2005-06-10", daysAway: "913" }, T).notes[0].id, "presence");
eq(Plan.eligibility({}, T), { earliest: null, basis: null, fullDay: null, notes: [], exempt: null });

/* takvim */
let s = Plan.schedule({ filed: "no" }, { earliest: "2010-03-12" }, 128, T);
eq([s.mode, s.startDay, s.firstRoundDay, s.perDay], ["later", "2010-02-14", "2010-03-11", 5]);
s = Plan.schedule({ filed: "no" }, { earliest: "2010-01-10" }, 128, T);
eq([s.mode, s.startDay], ["now", T]);
s = Plan.schedule({ filed: "date", interview: "2010-02-04" }, {}, 128, T);
eq([s.mode, s.perDay, s.fits], ["interview", 8, true]);
s = Plan.schedule({ filed: "date", interview: "2010-01-10" }, {}, 128, T);
eq([s.perDay, s.easyFirst, s.fits], [20, true, false]);
eq(Plan.schedule({ filed: "date", interview: "2010-08-01" }, {}, 128, T).perDay, 5);
eq(Plan.schedule({ filed: "yes" }, {}, 0, T).firstRoundDay, null);
eq(Plan.times({ bed: "00:30", wake: "07:00" }), { evening: "23:25", morning: "07:30" });
eq(Plan.partOfDay({ bed: "23:00" }, new Date(2026, 11, 27, 21, 0)), "evening");
eq(Plan.partOfDay({ bed: "23:00" }, new Date(2026, 11, 27, 8, 0)), "day");
eq(Plan.partOfDay({ bed: "01:00" }, new Date(2026, 11, 28, 0, 30)), "evening");
eq(Plan.namesDue(null, null, "2026-12-27"), false);
eq(Plan.namesDue("2026-12-27", null, "2027-01-03"), true);
eq(Plan.namesDue("2027-01-04", null, "2027-01-15"), false);
eq(Plan.namesDue("2027-01-04", null, "2027-01-16"), true);
eq(Plan.namesDue("2027-02-01", "2027-06-10", "2027-06-04"), true);
eq(Plan.namesDue("2027-06-04", "2027-06-10", "2027-06-05"), false);

/* tekrar düzeni: 1, 3, 7, 14, 30, 30 */
SRS.setInterview(null);
let c = SRS.newCard(1), d = "2027-03-01"; const gaps = [];
for (let i = 0; i < 6; i++) { c = SRS.grade(c, true, { spoken: true, now: at(d, 21) }); gaps.push(c.interval); d = Day.addDays(d, c.interval); }
eq(gaps, [1, 3, 7, 14, 30, 30]);
c = SRS.grade(SRS.newCard(1), true, { spoken: true, now: at("2027-03-01") });
for (let i = 0; i < 4; i++) c = SRS.grade(c, true, { spoken: true, now: at("2027-03-01", 13 + i) });
eq([c.stage, c.interval, c.enCorrectDays.length], [0, 1, 1], "aynı gün 5 kez bilmek ileri atlatmaz");
eq(SRS.isMastered({ enCorrectDays: ["2027-03-01", "2027-03-02"] }), false);
eq(SRS.isMastered({ enCorrectDays: ["2027-03-01", "2027-03-02", "2027-03-05"] }), false, "ara 7 günden kısa");
eq(SRS.isMastered({ enCorrectDays: ["2027-03-01", "2027-03-02", "2027-03-09"] }), true);
c = SRS.grade({ ...c, stage: 4, state: "review", due: 0 }, false, { now: at("2027-05-01") });
eq([c.stage, c.interval, c.enCorrectDays], [0, 1, []], "yanlış başa döner");
c = SRS.grade(c, true, { spoken: true, now: at("2027-05-01", 20) });
eq([c.due, c.enCorrectDays], [Day.startMs("2027-05-02"), []], "aynı gün düzeltmek sayılmaz");
c = SRS.grade(c, true, { spoken: true, now: at("2027-05-02") });
eq([c.state, c.interval], ["review", 1]);
SRS.setInterview("2027-06-10");
eq([SRS.maxGap(at("2027-06-04")), SRS.maxGap(at("2027-05-10")), SRS.maxGap(at("2027-04-01"))], [2, 10, 30]);
c = SRS.grade({ ...SRS.newCard(1), state: "review", stage: 4, due: 0 }, true, { now: at("2027-05-10") });
eq(c.interval, 10);
SRS.setInterview(null);
c = SRS.markHard({ ...SRS.newCard(1), state: "review", due: at("2027-06-01") }, at("2027-05-10"));
eq(c.due, Day.startMs("2027-05-11"));
/* eski kart taşıma */
const old = { id: 79, state: "review", step: 0, ease: 2.6, interval: 120, due: at("2027-06-20"), seen: 9, correct: 9, wrong: 0, lapses: 0, enCorrectDays: ["2027-01-01", "2027-01-02"], introduced: 1 };
c = SRS.convertOld(old, at("2027-03-01"));
eq([c.stage, c.due, c.enCorrectDays.length, c.seen, c.ease], [4, Day.startMs("2027-03-31"), 2, 9, 2.6]);
c = SRS.convertOld({ ...old, learned: true }, at("2027-03-01"));
eq([c.due, c.learned], [Day.startMs("2027-03-08"), false], "öğrendim denen soru 7 gün içinde sorulur");

/* eyaletler */
eq(STATES.length, 50); eq(new Set(STATES.map(x => x[0])).size, 50);
eq(STATES.every(x => x.length === 6 && x.every(Boolean)), true);
eq(officialsFor("CA").capital, "Sacramento"); eq(officialsFor(null).governor, "");
const cap = QUESTIONS.find(q => q.id === 62);
for (const st of STATES) { n++; assert(Speech.matchAnswer([st[2]], [st[2]], cap).match, st[2]);
  for (const [i, id] of [[3, 61], [4, 23], [5, 23]]) { n++; assert(Speech.matchAnswer([st[i]], [st[i]], QUESTIONS.find(q => q.id === id)).match, st[i]); } }
n++; assert(Speech.matchAnswer(["DC is not a state and does not have a capital"], [officialsFor("DC").capital], cap).match);
console.log("TAMAM", n, "deneme (plan)");
