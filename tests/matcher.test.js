/* 128 sorunun sesli cevap denetimi. Çalıştır: node tests/matcher.test.js */
const c = require("./load")(["js/states-data.js", "js/data.js", "js/accept.js", "js/speech.js"], ["QUESTIONS", "ACCEPT", "Speech", "effectiveAnswers"]);
const O = { president: "Donald Trump", vicepresident: "JD Vance", speaker: "Mike Johnson", chiefjustice: "John Roberts",
  governor: "Jane Example", senator1: "Ann Blackwell", senator2: "Bob Sample, Jr.", representative: "Chris Tester", capital: "Salt Lake City" };
let n = 0; const bad = [];
const Q = id => c.QUESTIONS[id - 1], A = q => c.effectiveAnswers(q, O);
const t = (id, text, want, note = "") => { n++; const r = c.Speech.matchAnswer([text], A(Q(id)), Q(id)); if (r.match !== want) bad.push(`${id} "${text}" beklenen=${want} ${note} (${r.have}/${r.need})`); };
/* 1) her resmî cevap kabul edilir; çok cevaplıda gereken sayıda, tek cevap yetmez */
for (const q of c.QUESTIONS) {
  const need = (c.ACCEPT[q.id] || {}).need || 1, a = A(q).map(x => c.Speech.speakable(x));
  if (!q.pers && !c.ACCEPT[q.id]) bad.push(q.id + " kural yok");
  if (need === 1) a.forEach(x => t(q.id, x, true, "resmî"));
  else {
    for (let i = 0; i < a.length; i++) {
      t(q.id, Array.from({ length: need }, (_, k) => a[(i + k) % a.length]).join(" and "), true, "resmî " + need);
      t(q.id, a[i], false, "eksik");
      t(q.id, Array(need).fill(a[i]).join(" and "), false, "aynısı tekrar");
      if (need > 2) t(q.id, Array.from({ length: need - 1 }, (_, k) => a[(i + k) % a.length]).join(" and "), false, "bir eksik");
    }
  }
  A(q).forEach(x => { if (need === 1) t(q.id, x.replace(/[()]/g, ""), true, "resmî, parantezli"); });
  /* 2) sorunun kendisi ve boş sözler cevap sayılmaz */
  t(q.id, q.q, false, "yankı"); for (const x of ["I don't know", "yes", "um", "can you repeat that"]) t(q.id, x, false, "boş");
}
/* 3) kısa ve doğal cevaplar */
const YES = { 1: ["a republic", "it's a republic"], 2: ["the constitution", "constetution"], 5: ["amendments", "by amendments", "by amending it"], 7: ["27", "twenty seven", "twenty seven amendments"],
  8: ["America is free", "we are free from England", "all men are created equal"], 12: ["capitalism", "free market", "market economy"], 13: ["everybody follows the law", "nobody is above the law", "no one is above the law"],
  15: ["so one branch doesn't get too powerful", "checks and balances", "to keep one part from becoming too powerful"], 16: ["executive legislative judicial", "Congress the president and the courts", "legislative executive and judiciary"],
  17: ["executive", "the executive"], 18: ["congress", "the legislative"], 19: ["the senate and the house", "House and Senate"], 20: ["makes laws", "it declares war"], 21: ["a hundred", "100", "one hundred senators"], 22: ["six", "6", "six years"],
  24: ["435", "four hundred and thirty five", "four thirty five"], 25: ["two", "2 years", "too"], 27: ["two", "two senators"], 36: ["four", "for", "4 years"], 53: ["nine", "9"], 54: ["five"], 26: ["to follow public opinion"], 28: ["equal representation"],
  31: ["the people of their state", "all people in the state"], 33: ["people in their district"], 35: ["more people", "population", "because of population"], 37: ["22nd amendment", "twenty second amendment", "so the president doesn't become too powerful"],
  40: ["the vice president"], 42: ["the president"], 47: ["advises the president", "they give advice to the president"], 48: ["secretary of state and secretary of defense", "attorney general and vice president", "secretary of labor and education"],
  50: ["supreme court"], 55: ["life", "for life", "lifetime", "until they retire"], 56: ["to be independent", "independent"], 58: ["print money", "declare war"], 59: ["schools", "driver's license", "police"],
  60: ["powers not given to the federal government belong to the states"], 63: ["citizens eighteen and older", "women can vote", "you don't have to pay to vote", "men of any race can vote"], 64: ["citizens", "only citizens"],
  65: ["freedom of speech religion and assembly", "freedom of speech, freedom of religion, right to bear arms"], 66: ["the flag", "America", "the USA"], 67: ["defend the constitution and obey the laws", "obey the law and serve in the military"], 68: ["naturalization", "born in the US", "naturalize"],
  69: ["vote and run for office", "voting and joining a political party"], 70: ["vote", "pay taxes"], 71: ["it's the law", "required by law"], 72: ["required by law", "makes the draft fair"], 73: ["freedom", "religious freedom"], 74: ["native Americans", "American Indians"], 75: ["Africans"],
  76: ["the revolutionary war"], 77: ["high taxes", "taxes", "they didn't want to pay taxes", "taxation without representation"], 78: ["Jefferson", "Thomas Jefferson"], 79: ["July fourth seventeen seventy six", "4th of July 1776", "July 4 1776"], 80: ["Yorktown", "York town"],
  81: ["New York New Jersey Virginia Georgia Maryland", "North and South Carolina, Virginia, Delaware, Georgia"], 83: ["Hamilton", "James Madison"], 85: ["he was an inventor", "libraries"], 86: ["first president", "father of our country"], 87: ["he wrote the Declaration of Independence", "third president"],
  88: ["father of the constitution"], 90: ["Louisiana"], 91: ["the civil war", "war of eighteen twelve"], 92: ["civil war"], 94: ["freed the slaves", "he saved the union"], 95: ["freed the slaves"], 97: ["fourteenth", "the 14th amendment"], 98: ["eighteen seventy", "after the civil war", "fifteenth amendment"],
  99: ["Susan B Anthony", "Harriet Tubman"], 100: ["world war one", "World War 2", "Vietnam", "second world war"], 101: ["Germany attacked US ships"], 102: ["nineteen twenty", "1920", "19th amendment"], 103: ["longest recession"], 104: ["nineteen twenty nine"], 105: ["Franklin Roosevelt", "Roosevelt"], 106: ["Pearl Harbor", "Japan attacked Pearl Harbor"],
  107: ["he was a general"], 108: ["Russia", "Soviet Union", "U.S.S.R."], 109: ["communism"], 110: ["to stop communism"], 111: ["to stop the spread of communism"], 112: ["fought to end discrimination", "it fought against racism"], 113: ["fought for civil rights", "civil rights"], 114: ["to force Iraq out of Kuwait"], 115: ["terrorists attacked America"],
  116: ["Iraq war", "war in Afghanistan"], 117: ["Cherokee", "Navajo", "Apache"], 118: ["airplane", "light bulb", "cars"], 119: ["Washington DC", "Washington D.C."], 120: ["New York"], 121: ["13 colonies", "thirteen original colonies"], 122: ["fifty states", "one star for each state"], 123: ["star spangled banner"], 124: ["out of many one"],
  125: ["America's birthday", "to celebrate independence", "independence from Britain"], 126: ["Christmas Thanksgiving Labor Day", "Memorial Day, Fourth of July and Christmas"], 127: ["honor soldiers who died"], 128: ["to honor people who served", "honor veterans"],
  23: ["Blackwell", "Bob Sample"], 29: ["Tester"], 30: ["Mike Johnson", "Johnson"], 38: ["Trump", "Donald J Trump"], 39: ["Vance"], 57: ["John Roberts", "Roberts"], 61: ["Example"], 62: ["Salt Lake City"] };
/* 4) ters, yanlış ve eksik cevaplar */
const NO = { 1: ["not a republic", "republican", "monarchy", "democracy"], 2: ["the declaration", "not the constitution"], 7: ["26", "twenty eight", "ten"], 8: ["America is not free", "America is not free from British control"], 9: ["constitution"], 12: ["communism", "socialism"], 13: ["everyone is above the law", "leaders do not have to obey the law"],
  15: ["so one part becomes too powerful"], 16: ["executive and legislative"], 17: ["legislative", "judicial"], 18: ["the president"], 19: ["senate"], 21: ["435", "fifty"], 22: ["two", "six months", "not six"], 25: ["six"], 35: ["fewer people", "small population"], 36: ["eight", "two"], 37: ["to make the president powerful"], 40: ["the speaker"], 42: ["vice president"], 44: ["congress"],
  48: ["secretary of state", "secretary of the united states"], 53: ["ten"], 54: ["nine"], 55: ["not for life", "six years"], 56: ["to be dependent on politics", "dependent"], 60: ["powers not given to the states belong to the federal government"], 63: ["you have to pay to vote", "women can not vote"], 64: ["residents", "non citizens"], 65: ["freedom of speech", "freedom of speech and religion"],
  67: ["obey the law"], 69: ["vote"], 71: ["not required by law", "it is against the law", "it's optional"], 72: ["not required by law"], 74: ["Americans"], 76: ["civil war"], 77: ["low taxes"], 78: ["Washington", "Madison"], 79: ["July 4", "1776", "July 4 1787"], 81: ["New York New Jersey New Hampshire", "north carolina south carolina", "West Virginia Texas Florida Ohio Georgia"],
  83: ["Jefferson"], 86: ["second president"], 92: ["revolutionary war"], 97: ["fifteenth"], 98: ["1920", "before the civil war"], 100: ["civil war", "world war", "world war three"], 102: ["1870"], 105: ["Theodore Roosevelt"], 106: ["we attacked Japan"], 109: ["terrorism"], 110: ["to spread communism"], 112: ["fought for racial discrimination"], 113: ["fought against civil rights"],
  114: ["to force Kuwait from Iraq"], 119: ["New York", "Washington state"], 121: ["13 stripes", "50 states"], 122: ["13 colonies"], 126: ["Christmas", "Labor Day and Memorial Day"], 127: ["to honor veterans"], 128: ["to honor soldiers who died"], 30: ["Trump"], 38: ["Vance", "not Trump"], 62: ["Salt Lake"], 23: ["Trump"] };
for (const [id, l] of Object.entries(YES)) l.forEach(x => t(+id, x, true, "doğal"));
for (const [id, l] of Object.entries(NO)) l.forEach(x => t(+id, x, false, "ters/yanlış"));
n++; if (c.Speech.matchAnswer(["not required by law", "required by law"], A(Q(71)), Q(71)).match) bad.push("71 ikinci seçenek tersini kurtardı");
/* 5) yazma ve okuma */
const D = (e, x, want, o) => { n++; const r = c.Speech.compareDictation(e, x, o); if (r.pass !== want) bad.push(`yazma "${x}" beklenen=${want}`); };
D("Canada is north of the United States.", "Canada is north of the United States", true); D("Canada is north of the United States.", "canada is north of the U.S.", false);
D("Canada is north of the United States.", "Canada is north of the US", false); D("Canada is north of the United States.", "Canada is north of USA", false); D("Canada is north of the United States.", "Canada is south of the United States", false);
D("Canada is north of the United States.", "Canada is north of America", false); D("The White House is in Washington, D.C.", "The White House is in Washington DC", true); D("Citizens can vote.", "Citizans can vote", true);
D("Citizens can vote.", "", false); D("Citizens can vote.", "Citizens vote", false); D("The flag has fifty stars.", "The flag has 50 stars", true); D("People pay taxes.", "People pay the taxes", true);
D("What is the capital of the United States?", "what is the capital of the US", false); D("What is the capital of the United States?", "what is the capital of the United States", true, { spoken: true }); D("Who was the first President?", "who is the second president", false, { spoken: true });
console.log(bad.length ? "HATA " + bad.length + "/" + n + "\n" + bad.join("\n") : "TAMAM " + n + " deneme"); process.exit(bad.length ? 1 : 0);
