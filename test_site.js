// test_site.js — Node-проверка веб-порта «Системы Развития» (v9.1, монолит v8.62).
// Загружает data.js + logic.js + app.js (зомби), beast-data.js + beast-seeds.js +
// beast.js + npc-names.js (звери и имена NPC) и items-seeds*.js + items-core*.js +
// items.js (предметы) одним скоупом и гоняет инварианты.
"use strict";
const fs = require("fs");
const path = require("path");

const dir = __dirname;
const itemsFiles = ["items-seeds.js", "items-seeds2.js", "items-seeds3.js", "items-seeds4.js",
  "items-seeds5.js", "items-core.js", "items-core2.js", "items-core3.js", "items.js"];
const src =
  fs.readFileSync(path.join(dir, "data.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "logic.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "app.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "beast-data.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "beast-seeds.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "beast.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "npc-names.js"), "utf8") + "\n" +
  itemsFiles.map(function (f) { return fs.readFileSync(path.join(dir, f), "utf8"); }).join("\n");

// app.js в браузере обращается к document — в Node его нет, UI-блок пропустится.
(0, eval)(src.replace(/"use strict";/, ""));

const roll = globalThis.ZOMBIE_ROLL_WEB;
if (typeof roll !== "function") { console.error("FAIL: ZOMBIE_ROLL_WEB не найден"); process.exit(1); }

let failures = 0;
function check(cond, msg) {
  if (!cond) { failures++; console.error("FAIL:", msg); }
}

const RAR_BY_LEN = (len) =>
  len <= 1 ? ["Обычный", "×1", 1.0]
  : len === 2 ? ["Необычный", "×1,5", 1.5]
  : (len === 3 || len === 4) ? ["Редкий", "×2,5", 2.5]
  : len <= 7 ? ["Эпический", "×5", 5.0]
  : ["Легендарный", "×7,5", 7.5];

const getMod = (v) => Math.floor((v - 10) / 5);
const LETTERS = ["P", "D", "I", "H", "S", "V", "E", "N"];

const LEVELS = [1, 2, 5, 9, 10, 11, 15, 25, 50, 100];
const RARITIES = ["Случайная", "Обычный", "Необычный", "Редкий", "Эпический", "Легендарный"];
const MANUAL_CODES = ["P", "Dd", "DHp", "IVES", "PNVSEHD", "pp", "DD", "Ii", "NE", "Vd", "Sp", "Hv", "PPhs", "Zz"];

let count = 0;
for (let iter = 0; iter < 400; iter++) {
  const level = LEVELS[iter % LEVELS.length];
  const rarity = RARITIES[iter % RARITIES.length];
  const code = MANUAL_CODES[iter % MANUAL_CODES.length];
  const useManual = iter % 2 === 0;
  const d = roll({ level: level, rarity: rarity, code: useManual ? code : "" });
  count++;

  const len = d.typeCode.length;
  const [rarExp, coeffExp, multExp] = RAR_BY_LEN(len);

  // 1) Редкость: принудительная побеждает, иначе по длине кода
  if (rarity !== "Случайная") check(d.rarity === rarity, "rarity forced: " + d.typeCode + " -> " + d.rarity);
  else check(d.rarity === rarExp, "rarity by len: " + d.typeCode + " -> " + d.rarity + " (ожидался " + rarExp + ")");
  const COEFF = { "Обычный": "×1", "Необычный": "×1,5", "Редкий": "×2,5", "Эпический": "×5", "Легендарный": "×7,5" };
  const coeffWant = rarity !== "Случайная" ? COEFF[rarity] : coeffExp;
  check(d.rarityCoeff === coeffWant, "coeff: " + d.typeCode + " " + d.rarityCoeff + " vs " + coeffWant);

  // 2) Формулы vitals
  check(d.hp === d.stats.V + d.levelVal, "hp: " + d.zombieName + " hp=" + d.hp + " V=" + d.stats.V + " lvl=" + d.levelVal);
  check(d.pz === 18 + getMod(d.stats.H), "pz");
  check(d.speed === 5 + getMod(d.stats.D), "speed");
  check(d.initiative === "1d10 + " + Math.max(getMod(d.stats.D), getMod(d.stats.I), getMod(d.stats.S)), "initiative");

  // 3) Статы > 0, кратность множителя применена (I не может быть большим)
  for (const l of LETTERS) check(d.stats[l] > 0, "stat>0 " + l + " " + d.typeCode);

  // 4) Жемчуг: уровень >= 10 -> ОР = уровень × множитель
  if (d.levelVal >= 10) {
    check(d.hasPearl === true, "hasPearl");
    const expected = d.levelVal * (d.rarity === "Обычный" ? 1 : d.rarity === "Необычный" ? 1.5 : d.rarity === "Редкий" ? 2.5 : d.rarity === "Эпический" ? 5 : 7.5);
    check(d.pearlStr === String(Math.round(expected * 10) / 10).replace(".", ",") || d.pearlStr === String(expected).replace(".", ","), "pearl calc: " + d.pearlStr + " vs " + expected);
  } else {
    check(d.hasPearl === false, "no pearl < 10");
  }

  // 5) Опыт кратен 10
  check(d.xpReward % 10 === 0 && d.xpReward > 0, "xp %10");

  // 6) Комбо-умение: 2+ разные заглавные -> ровно одно; одна заглавная + строчная с парой -> одно; одна заглавная без пары -> нет
  const leads = [...new Set([...d.typeCode].filter(c => c === c.toUpperCase() && /[A-Z]/.test(c)))];
  const sups = [...new Set([...d.typeCode].filter(c => c === c.toLowerCase() && /[a-z]/.test(c)))];
  if (leads.length >= 2) {
    check(d.uniqueRaw !== "—", "combo for 2+ leads: " + d.typeCode);
  }

  // 7) Навыки: Драка только при заглавной P/D и всегда +5
  const brawlAllowed = d.skills.some(s => s.name === "Драка");
  const mustBrawl = (d.typeCode.includes("P") || d.typeCode.includes("D")) && useManual || (!useManual && (d.typeCode.includes("P") || d.typeCode.includes("D")));
  if (d.typeCode.includes("P") || d.typeCode.includes("D")) {
    check(brawlAllowed, "brawl present for P/D: " + d.typeCode);
    const brawl = d.skills.find(s => s.name === "Драка");
    check(brawl && brawl.bonus === 5, "brawl +5");
  } else {
    check(!brawlAllowed, "no brawl without P/D: " + d.typeCode);
  }
  // количество навыков в пределах капа
  check(d.skills.length <= 14, "skills cap");

  // 8) Способности: минимум 4 базовые строки (Стойкость нежити, Природа нежити, Заражение + пассивные)
  check(d.abilitiesTextRaw.indexOf("Стойкость нежити") !== -1, "undead fortitude");
  check(d.abilitiesTextRaw.indexOf("Природа нежити") !== -1, "undead nature");
  check(d.abilitiesTextRaw.indexOf("Заражение") !== -1, "infection");

  // 9) Принудительная редкость задаёт длину автокода
  if (!useManual && rarity !== "Случайная") {
    const wantLen = { "Обычный": 1, "Необычный": 2, "Редкий": 3, "Эпический": 5, "Легендарный": 8 }[rarity];
    check(len === wantLen, "auto code len for " + rarity + ": got " + d.typeCode);
  }

  // 10) Плоть: у заглавных есть блок Плоти
  if (leads.length > 0) check(d.mutRaw !== "", "mut block for leads: " + d.typeCode);
}

// Специфическая проверка поддержки-комбо: Pd/Sp/Vd и т.п. дают умение
for (const code of ["Pd", "Pi", "Ph", "Ps", "Pe", "Pn", "Pv", "Dn", "De", "Sp", "Sd", "Si", "Sn", "Se", "Vd", "Vi", "Vh", "Vs", "Ve", "Vn", "Hs", "He", "Nv", "Nd"]) {
  const d = roll({ level: 15, rarity: "Случайная", code: code });
  check(d.uniqueRaw !== "—", "support combo missing: " + code);
}

// Парные комбо: все 28 ключей дают умение с согласованным именем
const PAIRS = ["DE","DH","DI","DN","DP","DS","DV","EH","EI","EN","EP","ES","EV","HI","HN","HP","HS","HV","IN","IP","IS","IV","NP","NS","NV","PS","PV","SV"];
for (const p of PAIRS) {
  const d = roll({ level: 20, rarity: "Случайная", code: p });
  check(d.uniqueRaw !== "—", "pair combo missing: " + p);
  check(d.uniqueCardHtml.indexOf("Комбинированное умение") !== -1, "pair combo html: " + p);
}

// Легендарный откат: у Эпических/Легендарных откат вдвое короче
{
  const d5 = roll({ level: 30, rarity: "Случайная", code: "DP" }); // Редкий
  const d8 = roll({ level: 30, rarity: "Легендарный", code: "DP" });
  const cool5 = Number((d5.uniqueRaw.match(/откат: (\d+)/) || [0, 0])[1]);
  const cool8 = Number((d8.uniqueRaw.match(/откат: (\d+)/) || [0, 0])[1]);
  check(cool8 === Math.max(1, Math.floor(cool5 / 2)), "epic/legendary cooldown halved: " + cool5 + "->" + cool8);
}

// Карточка рендерится и содержит ключевые блоки
{
  const d = roll({ level: 15, rarity: "Эпический", code: "DHP" });
  const html = globalThis.ZOMBIE_RENDER_CARD(d);
  check(html.indexOf("Зомби Тип") !== -1, "card name");
  check(html.indexOf("unique-box") !== -1, "card unique box");
  check(html.indexOf("mut-box") !== -1, "card mut box");
  check(html.indexOf("Навыки:") !== -1, "card skills");
  check(html.indexOf("Жемчуг Развития") !== -1, "card pearl");
  check(html.indexOf("chip") !== -1, "card chips");
}

// ── Инварианты генератора животных (beastRollOne, монолит v8.62) ──
const rollBeast = globalThis.BEAST_ROLL_WEB;
if (typeof rollBeast !== "function") { console.error("FAIL: BEAST_ROLL_WEB не найден"); process.exit(1); }

const SIZE_PZ_T = { "мелкий": -3, "средний": 0, "крупный": 3, "исполинский": 6 };
const FITS = ["Родная", "Созвучная", "Нейтральная", "Конфликтная"];
const RARS_BEAST = ["Обычный", "Необычный", "Редкий", "Эпический", "Легендарный"];
const RAR_MULT_BEAST = { "Обычный": 1, "Необычный": 1.5, "Редкий": 2.5, "Эпический": 5, "Легендарный": 7.5 };
const BEAST_LEVELS = [0, 1, 5, 15, 25, 50, 100];
const BEAST_RARS = ["Случайная", "Обычный", "Необычный", "Редкий", "Эпический", "Легендарный"];
const BEAST_ELS = ["Случайная", "Огонь", "Вода", "Тьма", "Разум", "Молния"];
const BEAST_NAMES = ["", "Волк", "Медведь", "Дракон", "Зомби-пёс", "Мышь", "Кракен", "выдра", "Ворон", "Белый медведь"];

const expectedFit = function (el, native) {
  if (el === native) return "Родная";
  if ((globalThis.BEAST_RESONANT[native] || []).indexOf(el) !== -1) return "Созвучная";
  if ((globalThis.BEAST_CONFLICTS[native] || []).indexOf(el) !== -1) return "Конфликтная";
  return "Нейтральная";
};

let beastCount = 0;
for (let iter = 0; iter < 280; iter++) {
  const level = BEAST_LEVELS[iter % BEAST_LEVELS.length];
  const rarity = BEAST_RARS[iter % BEAST_RARS.length];
  const element = BEAST_ELS[iter % BEAST_ELS.length];
  const beast = BEAST_NAMES[iter % BEAST_NAMES.length];
  const d = rollBeast({ level: level, rarity: rarity, element: element, beast: beast });
  beastCount++;

  // 1) vitals
  check(d.initMod === Math.max(d.modD, d.modI, d.modS), "beast initiative (max D/I/S): " + d.beastName);
  check(d.hp === Math.max(1, d.stats.V + d.levelVal), "beast hp: " + d.beastName);
  check(d.pz === Math.max(1, 18 + d.modH + (SIZE_PZ_T[d.beastSize] || 0)), "beast pz: " + d.beastName);
  check(d.speed === Math.max(1, d.spdBase + d.modD), "beast speed: " + d.beastName);
  check(d.speed >= 1, "beast speed>=1");

  // 2) статы: монолит не клампит (мелочь со статом 1 может упасть в 0 разбросом ±1),
  //    потолка нет — легендарный исполин 100 ур. даёт 300+
  for (const k of ["P", "D", "I", "H", "S", "V", "E", "N"]) {
    check(d.stats[k] >= 0, "beast stat>=0 " + k + " " + d.beastName);
    check(d.stats[k] <= 500, "beast stat<=500 " + k + " " + d.beastName);
  }

  // 3) редкость и пригодность
  check(RARS_BEAST.indexOf(d.rarity) !== -1, "beast rarity name: " + d.rarity);
  if (rarity !== "Случайная") check(d.rarity === rarity && d.rarityPinned === true, "beast rarity pinned: " + rarity + " -> " + d.rarity);
  check(FITS.indexOf(d.fit) !== -1, "beast fit: " + d.fit);
  check(d.fit === expectedFit(d.selectedElement, d.nativeElement), "beast fit map: " + d.selectedElement + "/" + d.nativeElement + " -> " + d.fit);
  if (element !== "Случайная") check(d.selectedElement === element, "beast element pinned: " + element + " -> " + d.selectedElement);

  // 4) ОР и способности
  if (rarity !== "Случайная") {
    const wantOr = Math.max(1, Math.round(d.levelVal * RAR_MULT_BEAST[rarity]));
    check(d.orPoints === wantOr, "beast ОР: " + d.beastName + " " + d.orPoints + " vs " + wantOr);
  }
  const wantAb = 2 + ((d.rarity === "Редкий" || d.rarity === "Эпический" || d.rarity === "Легендарный") ? 1 : 0)
                   + ((d.rarity === "Эпический" || d.rarity === "Легендарный") ? 1 : 0);
  check(d.abilities.length === wantAb, "beast abilities count: " + d.rarity + " -> " + d.abilities.length);
  const uniqAb = new Set(d.abilities).size;
  check(uniqAb === d.abilities.length, "beast abilities unique: " + uniqAb + " vs " + d.abilities.length);
  check(d.attacks.length === 2, "beast attacks: " + d.beastName);
  check(d.abilitiesTextRaw.length > 0, "beast abilities raw");

  // 5) статы видов из базы (уровень 1, разброс ±1).
  //    «Зомби-пёс» — не вид из сида: верен путь «не найден → случайный»
  //    (в таблице хозяин добавляет свои виды — их статы ловит матчинг по словам,
  //    здесь проверяем его на сидовых видах: Ворон → строка «Ворона (ворон)»).
  if (d.levelVal === 1 && beast === "Медведь") {
    check(d.spdBase === 12, "bear spdBase 12: " + d.spdBase);
    check(Math.abs(d.stats.P - 40) <= 1, "bear P 40±1: " + d.stats.P);
    check(Math.abs(d.stats.S - 50) <= 1, "bear S 50±1: " + d.stats.S);
    check(Math.abs(d.stats.V - 40) <= 1, "bear V 40±1: " + d.stats.V);
    check(d.beastSize === "крупный", "bear size крупный: " + d.beastSize);
  }
  if (d.levelVal === 1 && beast === "Ворон") {
    check(d.spdBase === 12, "raven spdBase 12 (Ворона, матчинг по словам): " + d.spdBase);
    check(Math.abs(d.stats.I - 12) <= 1, "raven I 12±1: " + d.stats.I);
  }
  if (d.levelVal === 1 && beast === "Белый медведь") {
    check(d.spdBase === 9, "polar bear spdBase 9: " + d.spdBase);
    check(Math.abs(d.stats.P - 50) <= 1, "polar bear P 50±1: " + d.stats.P);
    check(d.beastSize === "исполинский", "polar bear size: " + d.beastSize);
  }
  if (d.levelVal === 1 && beast === "Мышь") {
    check(d.spdBase === 4, "mouse spdBase 4: " + d.spdBase);
  }
  if (beast === "Зомби-пёс") {
    check(d.beastNotFound === true, "beast not-found flag: " + d.beastName);
  }
  if (d.levelVal === 0) {
    check(d.orPoints >= 1, "beast lvl0 ОР min 1");
  }
}

// 6) прилагательное чужой стихии: «выдра» + Лёд (ж) -> «Ледяная выдра»
{
  const d = rollBeast({ level: 10, rarity: "Обычный", element: "Лёд", beast: "выдра" });
  check(d.beastName === "Ледяная выдра", "beast female adj: " + d.beastName);
  const d2 = rollBeast({ level: 10, rarity: "Обычный", element: "Огонь", beast: "волк" });
  check(d2.beastName === "Огненный волк", "beast male adj: " + d2.beastName);
  const d3 = rollBeast({ level: 10, rarity: "Обычный", element: "Тьма", beast: "волк" });
  check(d3.beastName === "Волк", "beast native keeps name: " + d3.beastName);
}

// 7) карточка зверя рендерится
{
  const d = rollBeast({ level: 25, rarity: "Эпический", element: "Магма", beast: "Дракон" });
  const html = globalThis.BEAST_RENDER_CARD(d);
  check(html.indexOf("zcard") !== -1, "beast card html");
  check(html.indexOf("Стихийный зверь") !== -1, "beast card badge");
  check(html.indexOf("Способности стихии") !== -1, "beast card abilities");
  check(html.indexOf("Бестиарии Животных") !== -1, "beast card table");
}

// ── Инварианты имён NPC (generateNPCName, монолит v8.62) ──
const rollName = globalThis.NPC_ROLL_NAME;
if (typeof rollName !== "function") { console.error("FAIL: NPC_ROLL_NAME не найден"); process.exit(1); }
const TECH_CALLS = ["Вектор", "Омега", "Спектр", "Нексус", "Аргус", "Циркон", "Фантом", "Реле", "Кобальт", "Дельта", "Гермес", "Ирис", "Сапфир", "Титан"];
const GEN_FIRSTS = ["Клык", "Грыж", "Храп", "Шип", "Мох", "Уррха", "Скрежет", "Плющ", "Гнил", "Роух", "Вьюн", "Цветь", "Игла", "Слизень"];
const HUMAN_FIRSTS = ["Морвен", "Азра", "Ксандер", "Лиара", "Тобиас", "Селена", "Каэль", "Дамира", "Дориан", "Эстер", "Роуэн", "Вивиан", "Кассий", "Ниара", "Альден", "Мейра"];

let nameCount = 0;
for (let iter = 0; iter < 90; iter++) {
  const level = [1, 9, 10, 25, 50, 100][iter % 6];
  const t = rollName("Технологический", level); nameCount++;
  const m = t.match(/^«([^«»-]+)-(\d{2})» Mk\.(\d{1,2})$/);
  check(!!m && TECH_CALLS.indexOf(m[1]) !== -1, "npc tech name: " + t);
  check(!!m && Number(m[3]) === Math.max(1, Math.min(10, Math.ceil(level / 10))), "npc tech Mk: " + t + " lvl " + level);

  const g = rollName("Генетический", level); nameCount++;
  const gp = g.split(" ");
  check(gp.length === 2 && GEN_FIRSTS.indexOf(gp[1]) !== -1, "npc genetic name: " + g);

  const h = rollName("Магический", level); nameCount++;
  const hp2 = h.split(" из ");
  check(hp2.length === 2 && HUMAN_FIRSTS.indexOf(hp2[0]) !== -1 && hp2[1].length > 0, "npc human name: " + h);
}

// ── Инварианты генератора предметов (scBuildFromRow, монолит v8.62) ──
const rollItems = globalThis.ITEMS_ROLL_WEB;
if (typeof rollItems !== "function") { console.error("FAIL: ITEMS_ROLL_WEB не найден"); process.exit(1); }

// Сиды распарсились: 950+ предметов (951 минус «Стимулятор восприятия», v8.40) и 195 префиксов
const scData = globalThis.scLoad(true);
check(scData.items.length >= 950 && scData.items.length <= 951, "seed items count: " + scData.items.length);
check(scData.prefixes.length === 195, "seed prefixes count: " + scData.prefixes.length);
check(scData.items.every(function (r) { return !/стимулятор\s*восприят/i.test(r.name); }), "v8.40 forbidden filtered");

const ITEM_RARS = ["Обычная", "Необычная", "Редкая", "Эпическая", "Легендарная"];
const ITEM_RAR_RANGE = { "Обычная": [1, 10], "Необычная": [11, 15], "Редкая": [16, 25], "Эпическая": [26, 50], "Легендарная": [51, 75] };
const BAD_DICE = /[dдкk]\s*(3|4|8|12)\b/i;

// формы префиксов по тирам — для проверки тира префикса
const tierForms = { 1: {}, 2: {}, 3: {} };
String(globalThis.ITEM_PREFIX_SEED || "").split("\n").forEach(function (l) {
  const c = l.split("|");
  if (!c[0] || !c[2]) return;
  const tier = Math.max(1, Math.min(3, Math.round(Number(c[1])) || 1));
  ["м", "ж", "с", "мн"].forEach(function (g) { if (c[2 + ["м", "ж", "с", "мн"].indexOf(g)]) tierForms[tier][c[2 + ["м", "ж", "с", "мн"].indexOf(g)]] = 1; });
});
const tierOfRar = { "Необычная": 2, "Редкая": 2, "Эпическая": 3, "Легендарная": 3 };

let itemCount = 0;
for (let iter = 0; iter < 400; iter++) {
  const forced = ITEM_RARS[iter % ITEM_RARS.length];
  const forcedIdx = ITEM_RARS.indexOf(forced);
  const d = rollItems({ rarity: forced, count: 1 });
  const it = d.items[0];
  itemCount++;
  check(!!it, "item produced #" + iter);
  if (!it) continue;

  // v7.16: редкость ПОДНИМАЕТСЯ до minRar профиля («Гравированная серьга» ловит
  // «грави» → Гравипушка minRar=2; в таблице монолит ведёт себя так же).
  // Профиль ищем по полному имени и по имени без первого слова (префикса).
  let profRow = null;
  const words = it.name.split(/\s+/);
  for (let cut = 0; cut <= Math.min(1, words.length - 1); cut++) {
    const p = globalThis.itWeaponProfile(words.slice(cut).join(" "));
    if (p && p.minRar) { profRow = p; break; }
  }
  const expIdx = profRow ? Math.max(forcedIdx, profRow.minRar) : forcedIdx;
  const expRar = ITEM_RARS[expIdx];
  check(it.rarity === expRar, "item rarity (с учётом minRar): " + it.rarity + " vs " + expRar + " («" + it.name + "»)");
  check(it.level === 1, "item level always 1");
  check(!BAD_DICE.test(it.dmg || ""), "rule 4 dice only d6/d10: " + it.dmg);
  check(!/стимулятор\s*восприят/i.test(it.name), "forbidden name leaked: " + it.name);

  const tLow = String(it.type || "").toLowerCase();
  if (tLow.indexOf("оруж") !== -1) {
    // ПРАВИЛО 1: оружие — только урон
    check((it.bonuses || []).length === 0, "weapon has bonuses: " + it.name);
    check(!it.pz, "weapon has ПЗ: " + it.name);
    check(/^1d(6|10)([+-]\d+)?( • .+)?$/.test(it.dmg || ""), "weapon dmg format: " + it.dmg + " («" + it.name + "»)");
  } else if (tLow.indexOf("брон") !== -1) {
    check((it.pz || 0) >= 2 || (it.bonuses || []).length > 0, "armor pz/bonuses: " + it.name + " pz=" + it.pz);
    const sum = (it.bonuses || []).reduce(function (a, b) { return a + b.v; }, 0);
    const rg = ITEM_RAR_RANGE[it.rarity];
    check(sum >= rg[0] && sum <= rg[1], "armor bonus sum " + sum + " in [" + rg[0] + "," + rg[1] + "]: " + it.name);
  } else if (tLow.indexOf("аксессуар") !== -1 || tLow.indexOf("артефакт") !== -1) {
    const sum = (it.bonuses || []).reduce(function (a, b) { return a + b.v; }, 0);
    const rg = ITEM_RAR_RANGE[it.rarity];
    check(sum >= rg[0] && sum <= rg[1], "accessory bonus sum " + sum + " in [" + rg[0] + "," + rg[1] + "]: " + it.name);
    check((it.bonuses || []).every(function (b) { return ["Сила", "Ловкость", "Выносливость", "Живучесть", "Стойкость", "Интеллект", "Восприятие"].indexOf(b.stat) !== -1; }),
      "bonus stats from pool (без Харизмы/Мудрости): " + it.name);
  } else if (tLow.indexOf("расходник") !== -1) {
    // v8.29: расходник ОБЯЗАН иметь эффект
    check(String(it.eff || "").length > 0, "consumable eff: " + it.name);
  }

  // тир префикса: у Необычной+ префикс есть и принадлежит тиру ФАКТИЧЕСКОЙ редкости
  if (tierOfRar[it.rarity]) {
    const firstWord = it.name.split(/\s+/)[0];
    check(Object.prototype.hasOwnProperty.call(tierForms[tierOfRar[it.rarity]], firstWord),
      "prefix tier " + tierOfRar[it.rarity] + ": «" + firstWord + "» в «" + it.name + "» (" + forced + " → " + it.rarity + ")");
  }
  // слот показан «как на бланке» (v7.9): Пальцы → Кольца
  check(it.slot !== "Пальцы (Палец)" && it.slot !== "Пальцы", "slot displayed: " + it.slot);
}

// Партия 30 шт. без дублей имён + источник
{
  const d = rollItems({ count: 30 });
  const names = d.items.map(function (x) { return x.name; });
  check(new Set(names).size === 30, "batch of 30 unique names: " + new Set(names).size);
  check(d.srcLabel.indexOf("950") !== -1 || d.srcLabel.indexOf("951") !== -1, "src label: " + d.srcLabel);
  check(d.items.every(function (x) { return !!x.name; }), "batch names non-empty");
}

// Фильтры: тип / путь / слот
{
  const d1 = rollItems({ type: "Оружие", count: 15 });
  check(d1.items.every(function (x) { return x.type === "Оружие"; }), "type filter: Оружие");
  check(d1.items.every(function (x) { return (x.dmg || "").length > 0; }), "type filter weapons have dmg");
  const d2 = rollItems({ path: "Технологический", count: 15 });
  check(d2.items.every(function (x) { return x.path === "Технологический"; }), "path filter: Технологический");
  const d3 = rollItems({ slot: "Серьги", count: 10 });
  check(d3.items.every(function (x) { return x.slot === "Серьги"; }), "slot filter: Серьги (расширение 150)");
  const d4 = rollItems({ slot: "набедренники", count: 10 });
  check(d4.items.every(function (x) { return x.slot === "Набедренники"; }), "slot synonyms: набедренники");
}

// v7.9: пустой пул (Псионический в «Справочнике» нет) → синтез заготовок, не отказ
{
  const d = rollItems({ path: "Псионический", count: 5 });
  check(d.synthNote.length > 0, "synth note present");
  check(d.items.length === 5 && d.items.every(function (x) { return !!x.name && !!x.type; }), "synth items generated");
  const d2 = rollItems({ path: "Магический", type: "Броня", slot: "Тело", count: 3 });
  check(d2.items.every(function (x) { return x.type === "Броня" && x.path === "Магический"; }), "combo filter works");
}

// Карточка предмета: ключевые блоки + PNG-кнопка
{
  const d = rollItems({ rarity: "Легендарная", type: "Оружие", count: 1 });
  const html = globalThis.ITEMS_RENDER_CARD(d.items[0]);
  check(html.indexOf("ic-rar") !== -1, "card rarity pill");
  check(html.indexOf("zname") !== -1, "card name");
  check(html.indexOf("Урон:") !== -1, "card dmg line");
  check(html.indexOf("Уровень 1") !== -1, "card level");
  check(html.indexOf("ic-png") !== -1, "card png button");
  check(html.indexOf("--rarity-color:#e65100") !== -1, "legendary colors");
  const d2 = rollItems({ rarity: "Эпическая", type: "Аксессуар", count: 1 });
  const html2 = globalThis.ITEMS_RENDER_CARD(d2.items[0]);
  check(html2.indexOf("Даёт ") !== -1 && html2.indexOf("ic-char") !== -1, "card bonuses line");
}

console.log("Проверено генераций: зомби " + count + ", зверей " + beastCount + ", имён NPC " + nameCount + ", предметов " + itemCount);
if (failures > 0) { console.error("ПРОВАЛЕНО проверок: " + failures); process.exit(1); }
console.log("ВСЕ ПРОВЕРКИ ЗЕЛЁНЫЕ");
