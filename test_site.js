// test_site.js — Node-проверка веб-порта «Системы Развития» (v9.3, монолит v8.62).
// Загружает data.js + logic.js + app.js (зомби), beast-data.js + beast-seeds.js +
// beast.js + npc-names.js (звери и имена NPC), items-seeds*.js + items-core*.js +
// items.js (предметы), ability-*.js + art-* (артефакты), npc-* (полный NPC)
// и ability.js (генератор умений) одним скоупом и гоняет инварианты.
"use strict";
const fs = require("fs");
const path = require("path");

const dir = __dirname;
const itemsFiles = ["items-seeds.js", "items-seeds2.js", "items-seeds3.js", "items-seeds4.js",
  "items-seeds5.js", "items-core.js", "items-core2.js", "items-core3.js", "items.js"];
const abilityFiles = ["ability-um-b64.js", "ability-um-b642.js", "ability-um-b643.js", "ability-um-b644.js",
  "ability-tech-b64.js", "ability-tech-b642.js", "ability-tech-b643.js", "ability-tech-b644.js",
  "ability-dna-b64.js", "ability-dna-b642.js", "ability-dna-b643.js", "ability-dna-b644.js", "ability-dna-b645.js"];
const artFiles = ["art-core1.js", "art-core2.js", "art-core3.js", "art-core4.js", "art-core5.js", "art-web.js", "art.js"];
const npcFiles = ["npc-core1.js", "npc-core2.js", "npc-core3.js", "npc-core4.js", "npc-core5.js", "npc-web.js", "npc.js"];
const extraFiles = abilityFiles.concat(artFiles).concat(npcFiles).concat(["ability.js", "world.js", "seed.js", "collection.js", "calc.js"]);
const src =
  fs.readFileSync(path.join(dir, "data.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "logic.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "app.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "beast-data.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "beast-seeds.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "beast.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "npc-names.js"), "utf8") + "\n" +
  itemsFiles.map(function (f) { return fs.readFileSync(path.join(dir, f), "utf8"); }).join("\n") + "\n" +
  extraFiles.map(function (f) { return fs.readFileSync(path.join(dir, f), "utf8"); }).join("\n") +
  "\n;globalThis.__TS = { NPC_RULES: NPC_RULES, npcStatMod: npcStatMod, NPC_SKILL_LIST: NPC_SKILL_LIST, ZOMBIE_SINGLE_ABILITY: ZOMBIE_SINGLE_ABILITY, ZOMBIE_LETTER_RANKS: ZOMBIE_LETTER_RANKS };";

// app.js в браузере обращается к document — в Node его нет, UI-блок пропустится.
(0, eval)(src.replace(/"use strict";/, ""));

// сиды способностей — gzip+base64 (ability-*-b64*.js), разворачиваем zlib'ом
const zlib = require("zlib");
function unfoldSeed(v) {
  const b64 = String(v || "");
  if (!b64) return "";
  // v9.6: та же чистка, что в ability-loader.js — срезаем склеенные суффиксы
  // «Путь:/Классы:/Виды:/Модели:/Спецификация: …» из колонки A (имени)
  return zlib.gunzipSync(Buffer.from(b64, "base64")).toString("utf8")
    .split("\n").map(function (line) {
      if (!line.trim() || line.indexOf("|") === -1) return line;
      const cols = line.split("|");
      if (cols[0]) cols[0] = cols[0].replace(/(?:Путь|Классы?|Виды?|Модели?|Спецификация)\s*:[^|]*$/, "").trim();
      return cols.join("|");
    }).join("\n");
}
globalThis.UM_ABILITY_SEED = unfoldSeed(globalThis.UM_B64);
globalThis.TECH_ABILITY_SEED = unfoldSeed(globalThis.TECH_B64);
globalThis.DNA_ABILITY_SEED = unfoldSeed(globalThis.DNA_B64);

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
  // v10.2 (откат): Интеллект снова качается буквенным кодом — все статы > 0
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

  // 7) Навыки: Драка только при заглавной P/D; v10.0 — ступень по уровню
  //    (под атаки, как у NPC): +5 → +10 с 5 ур. → +15 с 12 ур.; бюджетом
  //    срезается последней, поэтому фактический бонус не выше капа уровня
  const brawlAllowed = d.skills.some(s => s.name === "Драка");
  const mustBrawl = (d.typeCode.includes("P") || d.typeCode.includes("D")) && useManual || (!useManual && (d.typeCode.includes("P") || d.typeCode.includes("D")));
  if (d.typeCode.includes("P") || d.typeCode.includes("D")) {
    check(brawlAllowed, "brawl present for P/D: " + d.typeCode);
    const brawl = d.skills.find(s => s.name === "Драка");
    const brawlCap = d.levelVal >= 12 ? 15 : d.levelVal >= 5 ? 10 : 5;
    check(brawl && brawl.bonus >= 5 && brawl.bonus <= brawlCap && brawl.bonus % 5 === 0,
      "brawl ladder (кап " + brawlCap + " ур." + d.levelVal + "): " + (brawl ? brawl.bonus : "нет") + " " + d.typeCode);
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
  check(html.indexOf("npc2-skills") !== -1 && html.indexOf("npc2-skills") > html.indexOf("Иммунитеты") &&
        html.indexOf("npc2-skills") < html.indexOf("mut-box"), "v10.1: карточка зомби — навыки пилюлями под атакой");
  check(html.indexOf("Жемчуг Развития") !== -1, "card pearl");
  check(html.indexOf("chip") !== -1, "card chips");
  // v9.6: таблица результатов убрана, модификатор крупно, очки мелко
  check(html.indexOf("raw-table") === -1 && html.indexOf("Таблица результатов") === -1, "v9.6: карточка зомби без таблицы результатов");
  check(/stat-val"[^>]*>\+|stat-val"[^>]*>−/.test(html), "v9.6: карточка зомби — модификатор крупно в стат-сетке");
  check(html.indexOf('class="stat-mod">мод. ') === -1, "v9.6: карточка зомби — в стат-ячейках без подписи «мод.»");
  // v10.2 (откат правки хозяина): Интеллект/Мудрость/Харизма — как в v9.7;
  // трекеры Н/Е; без строки «Е — очки…»
  check(d.stats.W >= 3 && d.stats.W <= 5 && d.stats.C >= 3 && d.stats.C <= 5, "v10.2: зомби — Мудрость/Харизма низкие (3–5)");
  const dW1 = roll({ level: 1, rarity: "Обычный", code: "S" });
  const dW100 = roll({ level: 100, rarity: "Легендарный", code: "S" });
  check(dW1.stats.W >= 3 && dW1.stats.W <= 5 && dW100.stats.W >= 3 && dW100.stats.W <= 5 &&
        dW1.stats.C >= 3 && dW1.stats.C <= 5 && dW100.stats.C >= 3 && dW100.stats.C <= 5,
    "v10.2: зомби — W/C не растут от уровня");
  check(html.indexOf("pool-grid") !== -1, "v9.9: зомби — пулы в ячейках (вместо шкал)");
  check(html.indexOf("Пункты выносливости") !== -1 && html.indexOf("Пункты некроэнергии") !== -1,
    "v9.9: зомби — ячейки «Пункты выносливости / некроэнергии»");
  check(html.indexOf('class="vitals"') < html.indexOf('class="statgrid"'),
    "v9.9: зомби — vitals первой строкой, статы после");
  check(html.indexOf("некротический урон") !== -1, "v9.9: зомби — иммунитет к некротическому урону");
  // v9.8: пул Е = ПОЛНЫЙ стат Выносливости — как у NPC (раньше был модификатор)
  check(d.stamPool === d.stats.E, "v9.8: пул Е = полный стат Выносливости (как у NPC)");
  check(d.necroPool === d.stats.N, "v9.7: пул Н = значение Некроэнергии");
  check(html.indexOf("Е — очки Выносливости") === -1, "v9.7: строка «Е — очки Выносливости…» удалена");
  // v9.8: карточка зомби — ДИЗАЙН ЛИСТА NPC (npc2)
  check(html.indexOf("npccard npc2") !== -1, "v9.8: карточка зомби — класс листа NPC (npccard npc2)");
  check(html.indexOf("npc2-badge") !== -1, "v9.8: зомби — бейдж над именем, как у NPC");
  check(html.indexOf("npc2-name") !== -1 && html.indexOf("npc2-sub") !== -1, "v9.8: зомби — имя и подстрока npc2");
  check(html.indexOf("npc2-skills") !== -1 && html.indexOf("npc2-pill") !== -1, "v9.8: зомби — навыки пилюлями, как у NPC");
  check(html.indexOf("npc2-ab") !== -1, "v9.8: зомби — способности в блоках npc2-ab");
  check(html.indexOf("npc2-xp") !== -1, "v9.8: зомби — награда в плашке npc2-xp");
  check(html.indexOf("npc2-btn") !== -1, "v9.8: зомби — PNG-кнопка листа NPC");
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
  // v9.6: таблица результатов убрана; модификатор крупно, сырые очки мелко
  check(html.indexOf("raw-table") === -1 && html.indexOf("Таблица результатов") === -1, "v9.6: карточка зверя без таблицы результатов");
  check(/stat-val"[^>]*>\+|stat-val"[^>]*>−/.test(html), "v9.6: карточка зверя — модификатор крупно в стат-сетке");
  check(html.indexOf('class="stat-mod">мод. ') === -1, "v9.6: карточка зверя — в стат-ячейках без подписи «мод.»");
  // v9.7: владения навыками по виду + шкала Стихии
  const dWolf = rollBeast({ level: 10, rarity: "Обычный", element: "Случайная", beast: "Волк" });
  const htmlWolf = globalThis.BEAST_RENDER_CARD(dWolf);
  check(dWolf.skills && dWolf.skills.length >= 3, "v9.7: зверь — навыки сгенерированы");
  const skNames = dWolf.skills.map(function (s) { return typeof s === "string" ? s : s.name; });
  check(skNames.join(",").indexOf("Транспорт") === -1, "v9.8: волку не достаётся «Транспорт»");
  // v9.8: навыки зверя — ТОЛЬКО из реестра 24 навыков NPC (гл. 4.2)
  check(skNames.every(function (s) { return globalThis.__TS.NPC_SKILL_LIST.indexOf(s) !== -1; }),
    "v9.8: навыки зверя из реестра NPC: " + skNames.join(", "));
  // v9.9: ступени навыков зверя как у NPC (Обученный/Опытный/Эксперт, Эксперт редок)
  check(dWolf.skills.every(function (s) { return typeof s === "object" && [5, 10, 15].indexOf(s.bonus) !== -1; }),
    "v9.9: навыки зверя с бонусом 5/10/15: " + dWolf.skills.map(function (s) { return s.name + "+" + s.bonus; }).join(", "));
  check((htmlWolf.match(/>Эксперт</g) || []).length <= 1, "v9.9: Эксперт у зверя максимум один");
  check(htmlWolf.indexOf("npc2-skills") > htmlWolf.indexOf("Атака:") && htmlWolf.indexOf("npc2-skills") < htmlWolf.indexOf("⚔ Атаки") &&
        htmlWolf.indexOf("npc2-pill") !== -1,
    "v10.1: карточка зверя — навыки пилюлями сразу под строкой атаки (как у NPC)");
  check(htmlWolf.indexOf("pool-grid") !== -1 && htmlWolf.indexOf("Пункты выносливости") !== -1 &&
        htmlWolf.indexOf("Пункты стихии") !== -1,
    "v9.9: карточка зверя — пулы в ячейках («Пункты выносливости/стихии»)");
  check(htmlWolf.indexOf('class="vitals"') < htmlWolf.indexOf('class="statgrid"'),
    "v9.9: карточка зверя — vitals первой строкой, статы после");
  check(htmlWolf.indexOf("npccard npc2") !== -1 && htmlWolf.indexOf("npc2-badge") !== -1 &&
        htmlWolf.indexOf("npc2-xp") !== -1 && htmlWolf.indexOf("npc2-btn") !== -1,
    "v9.8: карточка зверя — дизайн листа NPC (npc2)");
  // v9.8: Мудрость/Харизма животных — нейтральные (10–12), уровнем не растут
  check(dWolf.stats.W >= 10 && dWolf.stats.W <= 12 && dWolf.stats.C >= 10 && dWolf.stats.C <= 12,
    "v9.8: зверь — W/C в диапазоне 10–12");
  const dWb1 = rollBeast({ level: 1, rarity: "Обычный", element: "Случайная", beast: "Волк" });
  const dWb100 = rollBeast({ level: 100, rarity: "Легендарный", element: "Случайная", beast: "Волк" });
  check(dWb1.stats.W >= 10 && dWb1.stats.W <= 12 && dWb100.stats.W >= 10 && dWb100.stats.W <= 12 &&
        dWb1.stats.C >= 10 && dWb1.stats.C <= 12 && dWb100.stats.C >= 10 && dWb100.stats.C <= 12,
    "v9.8: зверь — W/C не растут от уровня");
  const humName = String(globalThis.BEAST_SPECIES_SEED).split("\n").map(l => l.split("|")[0].trim())
    .find(n => /человек|гуманоид|пират|бандит|мародер|культист/i.test(n));
  if (humName) {
    const dHum = rollBeast({ level: 10, rarity: "Обычный", element: "Случайная", beast: humName });
    const humSkills = dHum.skills.map(function (s) { return typeof s === "string" ? s : s.name; });
    check(humSkills.join(",").indexOf("Транспорт") !== -1, "v9.8: человекообразным положено владение транспортом");
  }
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

// ═══════════════════ ЛИСТЫ СПОСОБНОСТЕЙ (ability-*.js) ═══════════════════
let artCount = 0, npcCount = 0, abCount = 0;
{
  const rows = s => String(s || "").split("\n").filter(l => l.trim()).map(l => l.split("|").map(c => c.trim()));
  const um = rows(globalThis.UM_ABILITY_SEED), tech = rows(globalThis.TECH_ABILITY_SEED), dna = rows(globalThis.DNA_ABILITY_SEED);
  check(um.length === 721, "Умения: 721 строк, есть " + um.length);
  check(tech.length === 685, "Технологии: 685 строк, есть " + tech.length);
  check(dna.length === 1122, "ДНК: 1122 строк, есть " + dna.length);
  [um, tech, dna].forEach(function (r, i) {
    check(r.every(c => c.length === 8), ["Умения", "Технологии", "ДНК"][i] + ": все строки 8 колонок");
    check(r.every(c => c[0] && c[1]), "все строки с именем и редкостью");
    check(r.every(c => c[3] && /Пояснение|Эффект/i.test(c[3])), "описания с маркерами");
  });
  // вехи на месте (для NPC) и вырезаются для артефактов
  const umLocks = um.filter(c => /при достижении \d{1,3} уровня/i.test(c[1])).length;
  check(umLocks > 150, "Умения: вехи в листе (" + umLocks + ")");
  const artRows = ART_WEB.readAbilityRows("Магический");
  check(artRows && artRows.length > 400 && !artRows.some(r => /при достижении \d/i.test(String(r[1]) + String(r[3]))), "артефакты: вехи вырезаны из «Умений»");
  console.log("Способности: Умения " + um.length + " (вех " + umLocks + "), Технологии " + tech.length + ", ДНК " + dna.length);
}

// ═══════════════════ ГЕНЕРАТОР АРТЕФАКТОВ (art-*) ═══════════════════
{
  const RAR = ["Обычная", "Необычная", "Редкая", "Эпическая", "Легендарная", "Уникальная"];
  const PATHS = ["Магический", "Технологический", "Генетический"];
  const bases = ART_WEB.getArtifactBases();
  check(bases.length > 100, "баз артефактов мало: " + bases.length);
  PATHS.forEach(p => check(bases.some(b => b.path === p), "нет баз пути " + p));
  const syn = ART_WEB.synergyMap(false);
  check(Object.keys(syn.byPath["Магический"] || {}).length > 300, "синергия Магический");
  for (let i = 0; i < 120; i++) {
    const rar = RAR[i % 6], p = PATHS[i % 3];
    const inputs = _resolveGenerationInputs(rar, p, "");
    check(inputs.rarity === rar, "закреплённая редкость сдвинулась: " + rar + "->" + inputs.rarity);
    const ability = _pickAbilityForArtifact(inputs.path, inputs.rarity, [], inputs.rarityPinned === true);
    const art = _rollArtifactCore(inputs, ability, null);
    art.ability = ability;
    artCount++;
    check(art.name && art.slot && RAR.indexOf(art.rarity) !== -1, "битый артефакт " + i);
    check(!ability.found || art.ability.rarity === art.rarity || inputs.rarityPinned, "редкость пары не синхронна");
    if (art.isWeapon) check(/^\d+к(6|10)([+-]\d+){0,2}$/i.test(art.damage.split(" • ")[0]), "урон оружия: " + art.damage);
    const html = _artifactCardInnerHtml(art);
    check(html.indexOf("rarity-badge") !== -1 && html.indexOf(art.name) !== -1, "карточка артефакта " + i);
    // v9.7: доменное вето — украшения/оптика/сапоги/сумки не несут боевые способности;
    // в карточке артефакта нет строки синергии (эффективная способность = abilitySwap || ability)
    const abEff7 = art.abilitySwap || art.ability;
    const conf7 = _domainConflict({ slot: art.slot, name: art.baseName, region: art.region },
      String(abEff7 && abEff7.name || "") + " " + String(abEff7 && abEff7.explanation || "") + " " +
      String(abEff7 && abEff7.effect || "") + " " + String(abEff7 && abEff7.activation || ""));
    check(!conf7, "v9.7: вето пары — «" + art.baseName + "» + «" + (abEff7 && abEff7.name) + "»");
    check(html.indexOf("Синергия") === -1, "v9.7: карточка артефакта без строки синергии");
  }
  console.log("Артефактов: " + artCount + " (баз " + bases.length + ")");
}

// ═══════════════════ v9.5: УНИКАЛЬНЫЕ АРТЕФАКТЫ + minRar ОРУЖИЯ ═══════════════════
{
  const UP = globalThis.ART_UNIQUE_POOL;
  check(UP && UP.length >= 9, "пул уникальных артефактов мал: " + (UP && UP.length));
  check(UP.every(u => u.base && u.path && u.slot && u.desc && u.ability && u.ability.name && u.ability.effect),
        "уникальные: битые записи пула");
  const PATHS = ["Магический", "Технологический", "Генетический"];
  const rowsOf = s => String(s || "").split("\n").filter(l => l.trim()).map(l => l.split("|").map(c => c.trim()));
  const listNames = new Set([].concat(rowsOf(globalThis.UM_ABILITY_SEED), rowsOf(globalThis.TECH_ABILITY_SEED), rowsOf(globalThis.DNA_ABILITY_SEED)).map(r => r[0]));
  check(UP.every(u => !listNames.has(u.ability.name)), "уникальные: имя способности есть в листах");
  for (let iu = 0; iu < 12; iu++) {
    const art = ART_GENERATE_ONE("Уникальная", PATHS[iu % 3], "");
    check(art.unique === true && art.rarity === "Уникальная", "закрепили «Уникальная» — артефакт не из пула");
    check(art.ability && art.ability.found && art.ability.rarity === "Уникальная", "уникальный: способность не найдена");
    check(UP.some(u => u.ability.name === art.ability.name), "уникальный: имя вне пула: " + art.ability.name);
    check(art.path === PATHS[iu % 3], "уникальный: путь не совпал");
    const html = _artifactCardInnerHtml(art);
    check(html.indexOf("Уникальная") !== -1 && html.indexOf(art.ability.name) !== -1, "уникальный: карточка");
  }
  // шанс 8% на «Любой»: из 400 должно встретиться разумное число
  let uniqHits = 0;
  for (let iu2 = 0; iu2 < 400; iu2++) if (ART_GENERATE_ONE("Любая", "", "").unique) uniqHits++;
  check(uniqHits >= 2 && uniqHits <= 90, "шанс уникальных странно: " + uniqHits + "/400");
  // закреплённая другая редкость — пул не работает
  for (let iu3 = 0; iu3 < 20; iu3++) check(ART_GENERATE_ONE("Редкая", "", "").unique !== true, "«Редкая» дала уникальный артефакт");
  // minRar: редкость оружия-артефакта не ниже порога профиля (перенос v7.16)
  const RAR6 = ["Обычная", "Необычная", "Редкая", "Эпическая", "Легендарная", "Уникальная"];
  let wpnChecked = 0;
  for (let iw = 0; iw < 240; iw++) {
    const inputs = _resolveGenerationInputs(RAR6[iw % 6], "Технологический", "Руки (Оружие)");
    const ability = _pickAbilityForArtifact(inputs.path, inputs.rarity, [], inputs.rarityPinned);
    const art = _rollArtifactCore(inputs, ability, null);
    art.ability = art.abilitySwap || ability;
    if (!art.isWeapon) continue;
    wpnChecked++;
    const profA = _weaponProfile(art.baseName || art.name);
    const profB = itWeaponProfile(art.baseName || art.name);
    const minR = Math.max((profA && profA.minRar) || 0, (profB && profB.minRar) || 0);
    check(RAR6.indexOf(art.rarity) >= minR, "оружие ниже minRar: " + art.name + " (" + art.rarity + " < " + RAR6[minR] + ")");
    check(!art.ability.found || art.ability.rarity === art.rarity || inputs.rarityPinned, "minRar: пара рассинхронилась: " + art.name);
  }
  check(wpnChecked > 20, "minRar: мало оружия в прогоне: " + wpnChecked);
  // лазерная винтовка (кейс хозяина) ни разу не Обычная — стемы строго
  // из семейств с minRar в каноне (лазерный ПИСТОЛЕТ и гранаты — без порога)
  let laser = 0;
  for (let il = 0; il < 400; il++) {
    const inputs = _resolveGenerationInputs("Обычная", "Технологический", "Руки (Оружие)");
    const ability = _pickAbilityForArtifact(inputs.path, inputs.rarity, [], true);
    const art = _rollArtifactCore(inputs, ability, null);
    if (/лазерная винтовк|плазменная винтовк|лазерная пушк|тяжел|снайперск|штурмов|пулемёт|пулемет|гаусс|тесла|гравипушк/i.test(art.name)) {
      laser++;
      check(art.rarity !== "Обычная", "сильное оружие при Обычной: " + art.name);
    }
  }
  check(laser > 0, "minRar: ни одного сильного оружия в прогоне");
  console.log("v9.5: уникальные (пул " + UP.length + ", шанс-попаданий " + uniqHits + "/400), оружие minRar-проверено " + wpnChecked + ", сильных кейсов " + laser);
}

// ═══════════════════ ПОЛНЫЙ ГЕНЕРАТОР NPC (npc-*) ═══════════════════
{
  const NPC_RULES_ = globalThis.__TS.NPC_RULES, npcStatMod_ = globalThis.__TS.npcStatMod;
  const specs = getNPCSpecializations();
  check(specs["Магический"].length > 20 && specs["Генетический"].length > 10, "реестр специализаций мал");
  const PATHS = ["Магический", "Технологический", "Генетический"];
  const LEVELS = [1, 9, 10, 25, 50, 100];
  for (const p of PATHS) for (const lvl of LEVELS) {
    const d = NPC_GENERATE_WEB({
      level: String(lvl), path: p, cls: "Случайный", specRarity: "Случайно",
      equipRarity: "Случайно", slots: "3", extras: "2", abSlots: "3",
      milestones: "Случайно", skills: "", artRarity: "Случайно", artCount: "2",
      preferredStat: "Случайная"
    });
    npcCount++;
    check(d.npcName && d.npcPath === p, "NPC: имя/путь");
    check(d.hp === d.totalStats["Живучесть"] + lvl, "NPC: хиты ур." + lvl);
    check(d.totalPz === NPC_RULES_.BASE_PZ + npcStatMod_(d.totalStats["Стойкость"]) + (d.bodyArmor ? (d.bodyArmor.armorValue || 0) : 0), "NPC: ПЗ ур." + lvl);
    check(d.resistDC === 18 + npcStatMod_(d.resPool), "NPC: СС ур." + lvl);
    check(d.passivePerc === 18 + npcStatMod_(d.totalStats["Восприятие"]), "NPC: пассивка ур." + lvl);
    if (lvl >= 10) check(d.specName, "NPC: нет специализации на 10+");
    check(d.weapon && d.weapon.type === "Оружие", "NPC: нет оружия ур." + lvl);
    check(d.milestones.length === 0, "NPC: v8.19 «Случайно» выдаёт вехи");
    // v10.2: в обычных слотах НЕТ умений-вех (утечка через pickRandom устранена)
    check(d.abilities.slots.every(s => s._empty || !s.lock),
      "NPC: v10.2 — в обычных слотах нет умений-вех");
    const html = NPC_RENDER_CARD(d);
    check(html.indexOf(d.npcName) !== -1 && html.indexOf("zcard") !== -1, "NPC: карточка");
    // v10.2: описание NPC — внешность и характер, без старых заглушек пути
    check(/Внешность: .*Характер: /.test(d.descText) && String(d.descText).indexOf("шёпот древних") === -1,
      "NPC: v10.2 — описание = внешность + характер (без «шёпот древних»)");
    check(html.indexOf("Внешность:") !== -1 && html.indexOf("Характер:") !== -1, "NPC: v10.2 — внешность/характер на карточке");
    // v9.7: единый стиль с зомби/животными — мод крупно, единые vitals, трекеры
    check(/stat-val"[^>]*>\+|stat-val"[^>]*>−/.test(html), "v9.7: NPC — модификатор крупно в стат-сетке");
    check(html.indexOf("v-label") !== -1 && html.indexOf("npc2-vitals") === -1, "v9.7: NPC — единые плашки .vital");
    check((html.match(/pool-grid/g) || []).length === 1, "v9.9: NPC — строка пулов вместо шкал");
    check(html.indexOf("Пункты выносливости") !== -1, "v9.9: NPC — ячейка «Пункты выносливости»");
    check((html.match(/class="statgrid"/g) || []).length === 2, "v9.9: NPC — две строки статов по 5");
    check(html.indexOf('class="vitals"') < html.indexOf('class="statgrid"'),
      "v9.9: NPC — vitals первой строкой, статы после");
    check(html.indexOf("✍ вручную") === -1, "v9.9: NPC — пометка «вручную» убрана со строк умений");
    check(html.indexOf("синергия:") === -1, "v9.9: NPC — карточки-синергии убраны");
    // v9.8: предметы и инвентарь NPC — карточки ТОЧНО генератора предметов
    check(html.indexOf("npc-item") !== -1 && html.indexOf("ic-rar") !== -1, "v9.8: NPC — предметы карточками генератора предметов");
    check(html.indexOf("npc2-itemcard") === -1, "v9.8: у NPC нет карточек старого стиля");
    const npcCardCount = (html.match(/npc-item/g) || []).length;
    check(npcCardCount >= d.allItems.length + d.npcArtifacts.length && npcCardCount >= 3,
      "v9.8: NPC — карточек предметов не меньше оружия+брони+артефактов+инвентаря (" + npcCardCount + ")");
    // v9.9: «+undefined» в бонусах предметов исключён; Эксперт — только с 25 ур.
    check(html.indexOf("+undefined") === -1, "v9.9: NPC — в бонусах предметов нет «+undefined»");
    if (lvl < 25) check(d.skills.every(function (s) { return s.bonus < 15; }),
      "v9.9: NPC ур. " + lvl + " — без Экспертов (чемпионский уровень только с 25)");
  }
  // v9.9:Эксперт очень редок и на 25+ — не более одного, шанс мал
  let expertHits = 0;
  for (let i = 0; i < 60; i++) {
    const dx = NPC_GENERATE_WEB({
      level: "50", path: "Магический", cls: "Случайный", specRarity: "Случайно",
      equipRarity: "Случайно", slots: "3", extras: "2", abSlots: "3",
      milestones: "Случайно", skills: "", artRarity: "Случайно", artCount: "2", preferredStat: "Случайная"
    });
    expertHits += dx.skills.filter(function (s) { return s.bonus >= 15; }).length;
  }
  check(expertHits <= 12, "v9.9: Эксперт редок на 50 ур. (" + expertHits / 60 + " в среднем на NPC)");
  // ручной класс + редкость + артефакты точного тира
  const d1 = NPC_GENERATE_WEB({ level: "50", path: "Магический", cls: "Акселератор", specRarity: "Легендарная",
    equipRarity: "Случайно", slots: "3", extras: "2", abSlots: "3", milestones: "Случайно",
    skills: "Драка +10", artRarity: "Редкая", artCount: "2", preferredStat: "Ловкость" });
  check(d1.specName === "Акселератор" && d1.specRarity === "Легендарная", "NPC: ручной класс/редкость");
  check(d1.skills.some(s => s.name === "Драка" && s.bonus === 10), "NPC: ручной навык");
  check(d1.npcArtifacts.length === 2 && d1.npcArtifacts.every(a => a.rarity === "Редкая"), "NPC: артефакты ровно «Редкая»×2");
  console.log("NPC: " + npcCount + " (специализаций " + (specs["Магический"].length + specs["Технологический"].length + specs["Генетический"].length) + ")");
}

// ═══════════════════ ГЕНЕРАТОР УМЕНИЙ / ТЕХНОЛОГИЙ / ДНК (ability.js) ═══════════════════
{
  const buildPool = globalThis.ABILITY_BUILD_POOL, rollOne = globalThis.ABILITY_ROLL_ONE,
        recFromRow = globalThis.ABILITY_REC_FROM_ROW, parseText = globalThis.ABILITY_PARSE_TEXT,
        renderAbCard = globalThis.ABILITY_RENDER_CARD;
  check(typeof buildPool === "function" && typeof rollOne === "function" && typeof parseText === "function", "ability.js: экспорты");
  const allPool = buildPool(["Умения", "Технологии", "ДНК"]);
  check(allPool.length === 721 + 685 + 1122, "умения: пул всех листов = 2528 (получено " + allPool.length + ")");
  check(buildPool(["Умения"]).length === 721, "умения: пул «Умения» = 721");
  check(buildPool(["Технологии"]).length === 685, "умения: пул «Технологии» = 685");
  check(buildPool(["ДНК"]).length === 1122, "умения: пул «ДНК» = 1122");
  const AB_RARS = ["Случайная", "Обычная", "Необычная", "Редкая", "Эпическая", "Легендарная", "Уникальная"];
  let abNoFind = 0;
  for (const src of ["все", "Умения", "Технологии", "ДНК"]) {
    const pool = src === "все" ? allPool : buildPool([src]);
    for (const rar of AB_RARS) for (const mile of ["все", "без", "вехи"]) {
      for (let it = 0; it < 5; it++) {
        const rec = rollOne(pool, rar, "Случайный", mile);
        if (!rec) { abNoFind++; continue; }
        abCount++;
        check(rec.name && rec.rarity, "умение: имя/редкость");
        if (rar !== "Случайная") check(rec.rarity.split(" (")[0].trim() === rar, "умение: базовый тир " + rar + " -> " + rec.rarity);
        if (mile === "вехи") check(/при достижении \d{1,3} уровня/i.test(rec.rarity), "умение: только вехи -> " + rec.rarity);
        if (mile === "без") check(!/при достижении \d{1,3} уровня/i.test(rec.rarity), "умение: без вех -> " + rec.rarity);
        check(rec.explanation !== "", "умение: пояснение непустое");
        check(rec.meta && rec.meta.badge && rec.meta.subLabel, "умение: метки источника");
      }
    }
    // строгий класс (v9.6: по ОТДЕЛЬНЫМ токенам — «Птицы» ловит «Орёл, Сапсан, Птицы»)
    const clsTok = globalThis.ABILITY_CLS_TOKENS;
    check(typeof clsTok === "function", "умение: экспорт ABILITY_CLS_TOKENS");
    const clsSet = {};
    pool.forEach(r => clsTok(String(r.cls || "")).forEach(t => { clsSet[t] = 1; }));
    const cls0 = Object.keys(clsSet)[0];
    check(!!cls0, "умение: классы в пуле «" + src + "» найдены");
    for (let it = 0; it < 10; it++) {
      const rec = rollOne(pool, "Случайная", cls0, "все");
      if (rec) check(clsTok(String(rec.cls || "")).map(t => t.toLowerCase()).indexOf(cls0.toLowerCase()) !== -1,
        "умение: класс-токен «" + cls0 + "» -> " + rec.cls);
    }
    check(rollOne(pool, "Уникальная", "Несуществующий-класс-XYZ", "все") === null, "умение: пустой фильтр -> null");
  }
  // v9.6: имена листа «ДНК» без склейки «Путь: …» (loader чистит колонку A)
  {
    const glued = allPool.filter(r => /(Путь|Классы|Виды|Модели|Спецификация)\s*:/i.test(r.name));
    check(glued.length === 0, "v9.6: имена способностей без «Путь:/Виды:/…» (осталось " + glued.length + ": " + glued.slice(0, 2).map(r => r.name).join("; ") + ")");
    check(!!allPool.find(r => r.name === "Быстрый метаболизм"), "v9.6: «Быстрый метаболизм» без суффикса");
    const t1 = globalThis.ABILITY_CLS_TOKENS("Авиатор, Бомбардир, Артиллерист, Сапёр");
    check(t1.length === 4 && t1[0] === "Авиатор", "v9.6: классы разбиваются на отдельные имена");
    const t2 = globalThis.ABILITY_CLS_TOKENS(": Гигантская сколопендра, Многоножки, Членистоногие");
    check(t2.length === 3 && t2[0] === "Гигантская сколопендра", "v9.6: мусорные двоеточия в классах срезаются");
  }
  // карточка + сдвиг колонок (монолит 2498–2504) + parseSkillText (Вариант А)
  const rec0 = rollOne(allPool, "Случайная", "Случайный", "все");
  check(rec0 && renderAbCard(rec0).indexOf("zcard") !== -1 && renderAbCard(rec0).indexOf(rec0.name) !== -1, "умение: карточка рендерится");
  const shifted = recFromRow({ name: "Тест сдвига", rarity: "Обычная", cls: "Тест",
    desc: "Пояснение: А. Эффект: Б.", act: "X".repeat(31), dur: "15 секунд.", cast: "1 действие.", cd: "1 час.", source: "Умения" });
  check(shifted.effect === "X".repeat(31) && shifted.activation === "15 секунд." && shifted.duration === "1 действие." && shifted.cast === "1 час." && shifted.cooldown === "—", "умение: сдвиг колонок как в монолите");
  const normal = recFromRow({ name: "Тест нормы", rarity: "Редкая", cls: "Тест",
    desc: "Пояснение: Огонь. Эффект: Горит.", act: "Потребляет 5 Духа.", dur: "10 секунд.", cast: "1 действие.", cd: "1 минута.", source: "Умения" });
  check(normal.explanation === "Огонь" && normal.effect === "Горит", "умение: разрез «Пояснение/Эффект» (хвостовые точки отрезает монолит)");
  check(normal.activation === "Потребляет 5 Духа." && normal.cooldown === "1 минута.", "умение: мета без сдвига");
  const parsed = parseText("Книга умения: «Пламя»\nРедкость: Редкая\nПояснение: Огонь.\nЭффект: Горит.\nАктивация: Потребляет 5 Духа.\nДлительность действия: 10 секунд.\nВремя каста: 1 действие.\nОткат: 1 минута.\nКлассы: Пиромант");
  check(parsed.title === "Пламя" && parsed.rarity === "Редкая" && parsed.classes === "Пиромант", "parseSkillText: заголовок/редкость/классы");
  check(parsed.description === "Огонь." && parsed.effect === "Горит.", "parseSkillText: пояснение/эффект");
  check(parsed.activation === "Потребляет 5 Духа." && parsed.cooldown === "1 минута.", "parseSkillText: мета");
  const parsedDna = parseText("Сыворотка днк: «Хамелеон»\nРедкость: Необычная\nПояснение: Кожа меняет цвет.\nЭффект: Маскировка.\nВиды: Хамелеон");
  check(parsedDna.itemType === "Сыворотка ДНК" && parsedDna.classLabel === "Виды" && parsedDna.title === "Хамелеон", "parseSkillText: ДНК-тип");
  console.log("Умений: " + abCount + " (пул 2528; комбинаций фильтров без результата: " + abNoFind + ")");
}

// ═══════════════════ v9.7: МИР — Локации · События · Ингредиенты · Лут (world.js) ═══════════════════
{
  const wroll = globalThis.WORLD_ROLL_WEB, wcard = globalThis.WORLD_RENDER_CARD;
  check(typeof wroll === "function" && typeof wcard === "function", "world.js: экспорты");
  check(JSON.stringify(globalThis.WORLD_KINDS) === '["Локация","Событие","Ингредиент","Лут","Рецепт","Квест"]', "world.js: список типов");
  const RARS_W = ["Обычная", "Необычная", "Редкая", "Эпическая", "Легендарная"];
  let wCount = 0;
  for (const kind of globalThis.WORLD_KINDS) {
    for (let it = 0; it < 30; it++) {
      const lvl = [1, 7, 15, 25, 50, 100][it % 6];
      const r = wroll({ kind: kind, level: lvl, rarity: it % 2 ? "Случайная" : "Редкая" });
      wCount++;
      check(r.kind === kind && RARS_W.indexOf(r.rarity) !== -1, "мир: тип/редкость «" + kind + "»");
      check(r.level >= 1 && r.level <= 100, "мир: уровень в границах");
      const html = wcard(r);
      check(html.indexOf("zcard") !== -1, "мир: карточка «" + kind + "» рендерится");
      check(html.indexOf("undefined") === -1 && html.indexOf("NaN") === -1, "мир: карточка «" + kind + "» без мусора");
    }
  }
  const loc = wroll({ kind: "Локация", level: 15, rarity: "Редкая" });
  check(loc.inhabitants.length >= 1 && loc.inhabitants.length <= 3, "мир: обитатели локации 1–3");
  // v10.2, вторая волна: находки = бытовой хабар (1–3 строки) + ингредиент (0–1);
  // системные предметы — 1–3 КАРТОЧКАМИ ПРЕДМЕТОВ с местом; особенность подробно;
  // ТН не ниже 18; без трансляций Системы
  check(loc.loot.length >= 1 && loc.loot.length <= 4, "мир: находки — бытовой хабар 1–3 (+ ингредиент)");
  check(loc.loot.every(x => x[0] === "Хабар" || x[0] === "Ингредиент"), "мир: находки — только хабар и ингредиент");
  check(loc.items && loc.items.length >= 1 && loc.items.length <= 3, "мир: системные находки — 1–3 предмета");
  check(loc.hides && loc.hides.length === loc.items.length, "мир: у каждой системной находки указано, где лежит");
  check(typeof loc.featureDetail === "string" && loc.featureDetail.length > 40, "мир: особенность локации прописана подробно");
  check(/ТН проверок (18|20|22)/.test(loc.danger), "мир: ТН проверок не ниже 18");
  check(!/трансляц/i.test(JSON.stringify(loc)), "мир: локация без трансляций Системы");
  check(!/Жемчуг|Валюта/i.test(JSON.stringify(loc.loot)), "мир: без жемчуга и валюты в находках");
  const ev = wroll({ kind: "Событие", level: 30, rarity: "Случайная" });
  check(typeof ev.mechanic === "string" && ev.mechanic.length > 5 && ev.mechanic.indexOf("{tn}") === -1, "мир: механика события подставлена");
  check(/• ТН (18|20|22) •/.test(ev.danger), "мир: ТН события не ниже 18");
  check(!/трансляц/i.test(ev.name + " " + ev.legend + " " + ev.desc), "мир: событие без трансляций Системы");
  const ing = wroll({ kind: "Ингредиент", level: 20, rarity: "Необычная" });
  check(ing.effect.indexOf("Катализатор") !== -1, "мир: ингредиент — эффект по редкости");
  check(!ing.price && ing.desc && ing.desc.length > 60, "мир: у ингредиента есть описание, цены (валюты) нет");
  const loot = wroll({ kind: "Лут", level: 30, rarity: "Случайная" });
  check(loot.rows.length >= 1, "мир: лут — строки хабара/ингредиента");
  check(loot.items && loot.items.length >= 1, "мир: лут — системные предметы карточками");
  check(!loot.rows.some(x => x[0] === "Валюта") && !loot.rows.some(x => /Жемчуг/i.test(x[0])),
    "мир: без валюты и жемчуга развития в луте");
  const lh = wcard(loot);
  check(lh.indexOf("Системные находки") !== -1 && /world-finds/.test(lh), "мир: системные находки рендерятся карточками предметов");
  const locH = wcard(loc);
  check(locH.indexOf("⚠ Особенность") !== -1 && locH.indexOf(loc.featureDetail.slice(0, 20)) !== -1,
    "мир: подробная особенность на карточке локации");
  check(locH.indexOf("Системные находки") !== -1, "мир: карточки предметов под карточкой локации");
  // v10.2, вторая волна: предметов Обычной редкости — заметно меньше (< 40%)
  let obCnt = 0, totCnt = 0;
  for (let i2 = 0; i2 < 10; i2++) {
    const l2 = wroll({ kind: "Лут", level: 20 + i2, rarity: "Случайная" });
    (l2.items || []).forEach(function (x) { totCnt++; if (x.rarity === "Обычная") obCnt++; });
  }
  check(totCnt >= 10 && obCnt / Math.max(1, totCnt) < 0.4,
    "мир: предметов Обычной редкости < 40% (" + obCnt + "/" + totCnt + ")");
  // ═══ v10.4: Квест (крючок задания), 20 рецептов, призыв, сид в находки, фазы дня ═══
  check(globalThis.WORLD_RECIPES.length === 20, "мир: в генераторе 20 рецептов");
  const qst = wroll({ kind: "Квест", level: 20, rarity: "Редкая" });
  check(qst.giver && qst.goal && qst.obstacle && qst.deadline && /ОР/.test(qst.reward),
    "мир: квест — заказчик, задание, препятствие, срок, награда");
  check(/ТН проверок 18/.test(qst.danger), "мир: ТН квеста не ниже 18");
  const qstH = wcard(qst);
  check(qstH.indexOf("👤 Заказчик") !== -1 && qstH.indexOf("🎯 Задание") !== -1 && qstH.indexOf("⏳ Срок") !== -1,
    "мир: карточка квеста рендерится");
  // призыв обитателей: структурные данные + кнопка на каждой строке
  const locS = wroll({ kind: "Локация", level: 15, rarity: "Случайная" });
  check(locS.inhabitants.every(x => ["beast", "zombie", "npc"].indexOf(x.kind) !== -1 && x.level >= 1 && x.name && x.role),
    "мир: обитатель — структура (kind/level/name/role)");
  const locSH = wcard(locS);
  check((locSH.match(/summon-btn/g) || []).length === locS.inhabitants.length &&
        locSH.indexOf("🎲 Призвать") !== -1,
    "мир: у каждой строки обитателей кнопка «Призвать»");
  // v10.4 (фикс): призыв выдаёт ИМЕННО ТОГО обитателя, что в строке —
  // у кнопки есть вид/код/путь, генераторы принимают их как пожелание
  check(locS.inhabitants.every(x =>
      (x.kind === "beast" && x.species) || (x.kind === "zombie" && x.zl) || (x.kind === "npc" && x.path)),
    "мир: у обитателя есть данные для точного призыва (вид/код/путь)");
  const sBtns = locSH.match(/<button class="summon-btn"[^>]*>/g) || [];
  check(sBtns.length === locS.inhabitants.length &&
        sBtns.every(b => /data-species="[^"]+"/.test(b) || /data-zl="[^"]+"/.test(b) || /data-path="[^"]+"/.test(b)),
    "мир: кнопка призыва несёт вид/код/путь обитателя");
  const spNames = (globalThis.BEAST_SPECIES_ROWS || []).map(function (r) { return String(r[0]).toLowerCase(); });
  check(spNames.length > 50 && locS.inhabitants.filter(x => x.kind === "beast")
      .every(x => spNames.indexOf(String(x.species).toLowerCase()) !== -1),
    "мир: виды зверей-обитателей взяты из таблицы генератора зверей (" + spNames.length + " видов)");
  const spName = String(globalThis.BEAST_SPECIES_ROWS[0][0]);
  const bwH = globalThis.BEAST_RENDER_CARD(globalThis.BEAST_ROLL_WEB({ level: 12, rarity: "Случайная", beast: spName }));
  check(bwH.indexOf(spName) !== -1, "мир: призыв зверя — точный вид «" + spName + "», а не случайный");
  check(globalThis.ZOMBIE_ROLL_WEB({ level: 12, rarity: "Случайная", code: "D" }).typeCode === "D",
    "мир: призыв зомби — точный тип из строки (код D)");
  const nwH = globalThis.NPC_RENDER_CARD(globalThis.NPC_GENERATE_WEB({ level: "12", path: "Технологический", cls: "", specRarity: "Случайная", equipRarity: "Случайная" }));
  check(nwH.indexOf("Технологический") !== -1, "мир: призыв NPC — точный путь из строки");
  // сид в находки: анти-повтор отключён под сидом — предметы байт-в-байт
  const fA = WITH_SEED("сид-лут", function () { return wroll({ kind: "Лут", level: 20, rarity: "Случайная" }); });
  const fB = WITH_SEED("сид-лут", function () { return wroll({ kind: "Лут", level: 20, rarity: "Случайная" }); });
  check(fA.items.length >= 1 && JSON.stringify(fA.items) === JSON.stringify(fB.items),
    "мир: находки лута воспроизводимы сидом");
  const rec2 = wroll({ kind: "Рецепт", level: 30, rarity: "Редкая" });
  check(rec2.ingredients.length >= 2 && rec2.ingredients.length <= 3, "мир: рецепт — 2–3 ингредиента");
  check(/ТН варки (18|20|22)/.test(rec2.danger), "мир: ТН варки не ниже 18");
  check(rec2.effect.length > 20 && rec2.mechanic.length > 20 && rec2.mechanic.indexOf("{tn}") === -1,
    "мир: у рецепта процесс с подставленным ТН и эффект");
  const recH = wcard(rec2);
  check(recH.indexOf("🧪 Ингредиенты") !== -1 && recH.indexOf("✨ Эффект") !== -1, "мир: карточка рецепта рендерится");
  // день влияет на мир: фаза в шапке, состояния и события по дням
  const loc1 = wroll({ kind: "Локация", level: 10, day: 1 });
  const loc25 = wroll({ kind: "Локация", level: 10, day: 25 });
  check(/ранний апокалипсис/.test(loc1.danger) && /поздний апокалипсис/.test(loc25.danger),
    "мир: фаза дня в шапке карточки");
  check(!/запечатанн/i.test(JSON.stringify(loc1)), "мир: на 1-й день Система ещё не запечатывает");
  let sweepEarly = 0;
  for (let i3 = 0; i3 < 15; i3++) {
    const e1 = wroll({ kind: "Событие", level: 10, day: 1 });
    if (e1.name === "Облава Системы") sweepEarly++;
  }
  check(sweepEarly === 0, "мир: облавы Системы не раньше 8-го дня");
  check(/ТН проверок 20/.test(wroll({ kind: "Локация", level: 30 }).danger), "мир: ТН 20 с 25-го уровня");
  console.log("Мир: " + wCount + " генераций (Локации/События/Ингредиенты/Лут/Рецепт/Квест) + фазы дня + сид-находки");
}

// ═══════════════════ v10.1: вехи-эволюции зомби, одна веха NPC на порог, только к6/к10 ═══════════════════
{
  // хелпер: текст карточки без style-атрибутов и hex-цветов (иначе «#0d47a1»
  // ловится как «d4») + скан запрещённых костей
  const cleanDice = function (h) {
    return String(h).replace(/style="[^"]*"/g, "").replace(/#[0-9a-fA-F]{3,8}/g, "");
  };
  const noBadDice = function (h) {
    const c = cleanDice(h);
    return c.indexOf("к4") === -1 && c.indexOf("к8") === -1 && c.indexOf("к12") === -1 &&
           /\bd[4812]\b/.test(c) === false;
  };

  // 1) Зомби ур. 100: вехи — именные умения-эволюции (по одной на порог, без повторов)
  let msBlocks = 0;
  for (let i = 0; i < 12; i++) {
    const d = roll({ level: 100, rarity: "Случайная", code: "" });
    const ms = d.zombieMilestones;
    msBlocks++;
    check(ms.length === 3, "v10.1: зомби 100 ур. — три вехи (25/50/100), получено " + ms.length);
    check(ms.map(m => m.threshold).join(",") === "25,50,100", "v10.1: пороги вех по порядку");
    check(new Set(ms.map(m => m.name)).size === ms.length, "v10.1: имена вех без повторов");
    check(ms.every(m => m.name && m.name.length > 3 && m.effect && m.effect.length > 20 && m.name.indexOf("Вторая метка") === -1),
      "v10.1: веха — именное умение-эволюция с описанием");
    const html = globalThis.ZOMBIE_RENDER_CARD(d);
    check((html.match(/npc2-ab thr-ab/g) || []).length === 3, "v10.1: в карточке зомби 3 пороговых блока вех");
    check(noBadDice(html), "v10.1: карточка зомби без запрещённых костей (только к6/к10)");
  }
  // ур. 30 — только веха 25; ур. 10 — вех нет
  const d30 = roll({ level: 30, rarity: "Случайная", code: "" });
  check(d30.zombieMilestones.length === 1 && d30.zombieMilestones[0].threshold === 25, "v10.1: зомби 30 ур. — только веха 25");
  const d10 = roll({ level: 10, rarity: "Случайная", code: "" });
  check(d10.zombieMilestones.length === 0, "v10.1: зомби 10 ур. — вех нет");

  // 2) Звери: навыки под атакой + «→ в атаке» у Драки + без к8 (лечение 2к6+2)
  let brawlMark = 0;
  for (let i = 0; i < 30; i++) {
    const db = rollBeast({ level: [30, 50, 100][i % 3], rarity: "Случайный", element: "Случайная", beast: "Случайный" });
    const hb = globalThis.BEAST_RENDER_CARD(db);
    const skillsAt = hb.indexOf("npc2-skills");
    check(skillsAt > hb.indexOf("Атака:") && skillsAt < hb.indexOf("⚔ Атаки"), "v10.1: навыки зверя под атакой");
    if (hb.indexOf("→ в атаке") !== -1) brawlMark++;
    check(noBadDice(hb), "v10.1: карточка зверя без запрещённых костей");
  }
  check(brawlMark >= 28, "v10.1: Драка зверя помечена «→ в атаке» (" + brawlMark + "/30)");

  // 3) NPC: авто-вехи — РОВНО одна веха на отмеченный порог (умение класса);
  //    в листах есть только пороги 25/50, lock=100 нет — порог 100 берёт
  //    очередное умение-веху класса; класс без вех — порог пуст
  let npcWithMs = 0, npcTried = 0;
  for (const p of ["Магический", "Технологический", "Генетический"]) {
    for (let k = 0; k < 8; k++) {
      const dn = NPC_GENERATE_WEB({
        level: "100", path: p, cls: "Случайный", specRarity: "Случайно",
        equipRarity: "Случайно", slots: "3", extras: "2", abSlots: "3",
        slotPicks: ["", "", "", "", ""], milestones: "", milestoneFlags: { 25: true, 50: true, 100: true },
        skills: "", artRarity: "Случайно", artCount: "1", preferredStat: "Случайная"
      });
      npcTried++;
      check((dn.milestones || []).length <= 3,
        "v10.1: NPC 100 ур. (" + p + ") — вех " + (dn.milestones || []).length + " ≤ 3 (по одной на порог, без огромных списков)");
      check(new Set((dn.milestones || []).map(m => normAbilityKey(m.name))).size === (dn.milestones || []).length,
        "v10.1: NPC (" + p + ") — умения-вехи без повторов");
      check(dn.milestones.every(m => m.name && m.rarity), "v10.1: NPC вехи — настоящие умения класса");
      // v10.2: вехи ТОЛЬКО соответствующие классу; слоты без вех; подпись по пути
      check(dn.milestones.every(m => npcSpecMatch(m.specTokens || [], String(dn.specName || "").toLowerCase())),
        "v10.2: NPC вехи — класс совпадает с классом NPC");
      check((dn.abilities && dn.abilities.slots || []).every(s => s._empty || !s.lock),
        "v10.2: NPC (" + p + ") — слоты без умений-вех (и при включённых порогах)");
      const adjExp = { "Магический": "Классовое", "Технологический": "Моделевое", "Генетический": "Видовое" };
      check(dn.milestones.every(m => !m.lockNote || String(m.lockNote).indexOf(adjExp[p]) === 0),
        "v10.2: NPC (" + p + ") — подпись вехи соответствует пути");
      if ((dn.milestones || []).length >= 1) npcWithMs++;
      if (k === 0) {
        const hn = NPC_RENDER_CARD(dn);
        check(hn.indexOf("Лист А4") !== -1 && hn.indexOf("npc2-a4") !== -1, "v10.1: у NPC кнопка «📄 Лист А4 (без предметов)»");
        check(hn.indexOf('class="vital"') !== -1 && hn.split('class="vital"').length - 1 === 5,
          "v10.1: NPC — 5 ячеек в строке vitals (пассивка в строке)");
      }
    }
  }
  // покрытие по данным листа: у большинства классов есть умения-вехи
  // v10.2: порог ослаблен (npcTried - 10) — классы Уникального тира
  // (Имитатор, Репликант, Дубликатор, Аватар) и часть Эпических не имеют
  // умений-вех в данных листов, а слоты теперь не «съедают» вехи,
  // завышая тир класса
  check(npcWithMs >= npcTried - 10, "v10.1: у классов есть умения-вехи (" + npcWithMs + "/" + npcTried + " NPC получили вехи)");
  // чекбоксы вех в UI: неотмеченный порог не выдаёт веху (mode off)
  {
    const dn = NPC_GENERATE_WEB({
      level: "60", path: "Магический", cls: "Случайный", specRarity: "Случайно",
      equipRarity: "Случайно", slots: "3", extras: "2", abSlots: "3",
      slotPicks: ["", "", "", "", ""], milestones: "", milestoneFlags: { 25: true, 50: false, 100: false },
      skills: "", artRarity: "Случайно", artCount: "1", preferredStat: "Случайная"
    });
    check(dn.milestones.length <= 1, "v10.1: один отмеченный порог — не больше одной вехи (0, если у класса нет умений-вех)");
  }

  // 4) Мир: связные имена, живое описание, обитатели с ролями, склонение видов
  {
    const wroll = globalThis.WORLD_ROLL_WEB;
    const feats = globalThis.WORLD_LOC_FEATURES || [];
    for (let i = 0; i < 20; i++) {
      const loc = wroll({ kind: "Локация", level: 15, rarity: "Случайная" });
      check(/^[А-ЯЁ]/.test(loc.name), "v10.1: имя локации с заглавной: " + loc.name);
      check(loc.desc.length >= 80 && /^[А-ЯЁ]/.test(loc.desc), "v10.1: описание локации живое (3+ предложения)");
      check(loc.inhabitants.every(x => x && typeof x === "object" && x.level >= 1 && x.name && x.role),
        "v10.1: обитатели — структура с уровнем и ролью");
      // v10.1: в описании НЕТ чужих особенностей (фикс «сейф + грибы» из двух пулов)
      check(feats.every(f => f.label === loc.feature || loc.desc.indexOf(f.label) === -1),
        "v10.1: в описании нет особенностей из другого пула");
    }
    const ing2 = wroll({ kind: "Ингредиент", level: 12, rarity: "Случайная" });
    check(ing2.name.length >= 5 && ing2.name.charAt(0) === ing2.name.charAt(0).toUpperCase(),
      "v10.1: ингредиент — «Часть + вид в родительном» с заглавной");
  }
  console.log("v10.1: вехи-эволюции зомби (" + msBlocks + " × 3), навыки под атакой, одна веха NPC на порог, только к6/к10 — проверено");
}

// ═══════════════════ v10.2: СИДЫ (seed.js) и КОЛЛЕКЦИЯ (collection.js) ═══════════════════
{
  // 1) сид — воспроизводимость: один сид → один и тот же зомби
  const r1 = WITH_SEED("тест-сид-42", function () { return roll({ level: 25, rarity: "Случайная", code: "" }); });
  const r2 = WITH_SEED("тест-сид-42", function () { return roll({ level: 25, rarity: "Случайная", code: "" }); });
  check(JSON.stringify(r1.stats) === JSON.stringify(r2.stats) &&
        JSON.stringify(r1.zombieMilestones || []) === JSON.stringify(r2.zombieMilestones || []),
    "v10.2: сид — зомби воспроизводим (статы и вехи байт-в-байт)");
  const r3 = WITH_SEED("совсем-другой-сид", function () { return roll({ level: 25, rarity: "Случайная", code: "" }); });
  check(JSON.stringify(r1.stats) !== JSON.stringify(r3.stats), "v10.2: разные сиды — разные зомби");
  // 2) под-сиды серии: экземпляры различаются, но вся серия воспроизводима
  const s1 = WITH_SEED_EACH("серия", 3, function () { return roll({ level: 10, rarity: "Случайная", code: "" }); });
  const s2 = WITH_SEED_EACH("серия", 3, function () { return roll({ level: 10, rarity: "Случайная", code: "" }); });
  check(JSON.stringify(s1.map(x => x.stats)) === JSON.stringify(s2.map(x => x.stats)) &&
        s1[0].stats.P !== s1[1].stats.P || s1[0].stats.D !== s1[1].stats.D,
    "v10.2: WITH_SEED_EACH — серия воспроизводима и не однотипна");
  // 3) мир с сидом: имя, описание, день, обитатели И НАХОДКИ воспроизводимы
  //    (v10.4: анти-повтор предметов отключён внутри WITH_SEED)
  const w1 = WITH_SEED("мир-сид", function () { return WORLD_ROLL_WEB({ kind: "Локация", level: 15, day: 10 }); });
  const w2 = WITH_SEED("мир-сид", function () { return WORLD_ROLL_WEB({ kind: "Локация", level: 15, day: 10 }); });
  check(w1.name === w2.name && w1.desc === w2.desc && w1.day === w2.day &&
        JSON.stringify(w1.inhabitants) === JSON.stringify(w2.inhabitants),
    "v10.2: сид — локация воспроизводима (имя, описание, день, обитатели)");
  check(JSON.stringify(w1.items) === JSON.stringify(w2.items) &&
        JSON.stringify(w1.loot) === JSON.stringify(w2.loot),
    "v10.4: сид — находки воспроизводимы (анти-повтор отключён под сидом)");
  // 4) пустой сид — старое поведение (Math.random без перехвата)
  const orig = Math.random;
  let untouched = true;
  const r4 = WITH_SEED("", function () { return Math.random !== orig ? (untouched = false, roll({ level: 5, rarity: "Случайная", code: "" })) : roll({ level: 5, rarity: "Случайная", code: "" }); });
  check(untouched && Math.random === orig, "v10.2: пустой сид — Math.random не перехватывается");
  // 5) коллекция: add/remove/replace/persist на фейковом хранилище
  const fake = (function () { const m = {}; return {
    getItem: function (k) { return k in m ? m[k] : null; },
    setItem: function (k, v) { m[k] = String(v); },
    removeItem: function (k) { delete m[k]; } }; })();
  const st1 = COLLECTION_STORE(fake);
  st1.add({ name: "A", tab: "zombie", html: "<div>1</div>", ts: "t1" });
  st1.add({ name: "B", tab: "world", html: "<div>2</div>", ts: "t2" });
  check(st1.all().length === 2 && st1.all()[0].name === "B", "v10.2: коллекция — add (свежие сверху)");
  st1.remove(0);
  check(st1.all().length === 1 && st1.all()[0].name === "A", "v10.2: коллекция — remove");
  const st2 = COLLECTION_STORE(fake);
  check(st2.all().length === 1, "v10.2: коллекция — persist между экземплярами стора");
  const repN = st2.replaceAll([{ name: "C", html: "<div>3</div>" }, { broken: true }, null]);
  check(repN === 1, "v10.2: коллекция — replaceAll чистит битые записи (получено " + repN + ")");
  st2.clear();
  check(st2.all().length === 0, "v10.2: коллекция — очистка");
  // v10.4: поиск и фильтры (чистая функция COLLECTION_FILTER)
  const filt = globalThis.COLLECTION_FILTER;
  const fItems = [
    { tab: "world", name: "Поликлиника, затопленная", rarity: "Редкая", html: "<div></div>" },
    { tab: "items", name: "Пёс-компаньон", rarity: "Обычная", html: "<div></div>" },
    { tab: "zombie", name: "Зомби типа D", rarity: "", html: "<div></div>" }
  ];
  check(filt(fItems, { q: "поликл" }).length === 1, "v10.4: поиск по имени без учёта регистра");
  check(filt(fItems, { tab: "items" }).length === 1 && filt(fItems, { rarity: "Редкая" }).length === 1,
    "v10.4: фильтры по вкладке и по редкости");
  check(filt(fItems, { q: "пёс", tab: "world" }).length === 0 && filt(fItems, {}).length === 3,
    "v10.4: фильтры комбинируются, пустые ничего не отрезают");
  check(filt(null, { q: "x" }).length === 0, "v10.4: фильтр на пустом/битом входе безопасен");
  console.log("v10.2/v10.4: сиды (зомби/серии/мир/пустой) и коллекция (add/remove/persist/replace/фильтры) — проверено");
}

// ═══════════════════ v10.4: PWA (manifest, service worker, иконки) + панель коллекции ═══════════════════
{
  const fs = require("fs");
  const ih = fs.readFileSync("index.html", "utf8");
  check(ih.indexOf('rel="manifest"') !== -1 && ih.indexOf("serviceWorker") !== -1,
    "v10.4: index.html подключает manifest и service worker");
  check(ih.indexOf('id="page-collection"') !== -1 && ih.indexOf('id="collList"') !== -1 &&
        ih.indexOf('id="collSearch"') !== -1 && ih.indexOf('id="collTabF"') !== -1 &&
        ih.indexOf('id="collRarF"') !== -1 && ih.indexOf('id="btnCollPrint"') !== -1,
    "v10.4: панель «Коллекция» собрана в разметке (поиск, фильтры, печать)");
  check(ih.indexOf('value="Сектор"') === -1 && ih.indexOf('value="Квест"') !== -1,
    "v10.4: селектор мира — Сектор убран, Квест добавлен");
  const mf = JSON.parse(fs.readFileSync("manifest.json", "utf8"));
  check(mf.name && mf.start_url === "./" && Array.isArray(mf.icons) && mf.icons.length >= 2,
    "v10.4: manifest.json — имя, start_url, две иконки");
  const sw = fs.readFileSync("sw.js", "utf8");
  check(sw.indexOf("sr-gen-v10.5") !== -1, "v10.5: sw.js — версия кэша v10.5");
  const urls = sw.match(/"\.\/[a-z0-9._-]+"/g) || [];
  const missing = urls.map(function (u) { return u.slice(3, -1); }).filter(function (p) { return p && !fs.existsSync(p); });
  check(missing.length === 0, "v10.4: все файлы precache существуют (" + urls.length + " шт.)" +
    (missing.length ? " — нет: " + missing.join(", ") : ""));
  ["icons/icon-192.png", "icons/icon-512.png"].forEach(function (p) {
    const b = fs.readFileSync(p);
    check(b.length > 500 && b[0] === 0x89 && b[1] === 0x50, "v10.4: иконка " + p + " — валидный PNG");
  });
  console.log("v10.4: PWA (manifest/sw/icons), панель коллекции, Квест, призыв, сид-находки — проверено");
}

// ═══════════════════ v10.2: день апокалипсиса, легендарные события, конкретный лут,
//                     украшения без оружейных атак, предметы без «способностей» ═══════════════════
{
  const wroll = globalThis.WORLD_ROLL_WEB, wcard = globalThis.WORLD_RENDER_CARD;

  // 1) День апокалипсиса: описания локаций считаются в днях, не в годах
  const locD5 = wroll({ kind: "Локация", level: 15, day: 5 });
  const mD = String(locD5.desc).match(/(\d+) (?:день|дня|дней) назад/);
  check(!!mD && parseInt(mD[1], 10) >= 1 && parseInt(mD[1], 10) <= 5,
    "v10.2: локация — «N дней назад», N в пределах дня апокалипсиса (" + (mD && mD[1]) + "/5)");
  check(String(locD5.desc).indexOf("лет назад") === -1, "v10.2: в описании локации нет «лет назад»");
  const locD1 = wroll({ kind: "Локация", level: 15, day: 1 });
  check(String(locD1.desc).indexOf("1 день назад") !== -1, "v10.2: день апокалипсиса 1 — «1 день назад»");
  check(/день апокалипсиса \d+/.test(locD5.danger), "v10.2: в подстроке локации — день апокалипсиса");

  // 2) События: описание из 3 предложений, легендарные выделены, награда конкретная
  const evL = wroll({ kind: "Событие", level: 30, rarity: "Легендарная" });
  check(evL.desc && (evL.desc.match(/\./g) || []).length >= 3, "v10.2: событие — описание из 3 предложений");
  check(evL.legend && evL.legend.length > 20, "v10.2: у легендарного события есть «Легендарный поворот»");
  const evLh = wcard(evL);
  check(evLh.indexOf("ЛЕГЕНДАРНОЕ СОБЫТИЕ") !== -1 && evLh.indexOf("Легендарный поворот") !== -1,
    "v10.2: легендарное событие выделено на карточке");
  check(evLh.indexOf("border:3px solid") !== -1, "v10.2: легендарная карточка — рамка и свечение");
  check(evL.reward.indexOf("Конкретно:") !== -1, "v10.2: в награде события — конкретные предметы");
  const evOrd = wroll({ kind: "Событие", level: 30, rarity: "Обычная" });
  check(!evOrd.legend, "v10.2: у обычного события нет легендарного поворота");
  check(String(evOrd.reward).indexOf("жетон") === -1, "v10.2: в наградах события нет жетонов");

  // 3) Артефакты: описание сокращено (атмосфера/качество не добавляются),
  //    украшения (Амулеты/Браслеты/Кольца/Серьги) — без оружейных атак
  const meleeRe = /атаку ближнего боя|ближнего боя|клетки для меч|клетки для копий|клетки для дротик|урон всем противникам в радиусе (?:его|своего)|круговой удар/i;
  const ATMOS = globalThis.ARTIFACT_ATMOS || {}, QUAL = globalThis.ART_QUALITY || {};
  let nJewel = 0, nOk = 0, nShort = 0;
  for (let i = 0; i < 40; i++) {
    const a = ART_GENERATE_ONE("Любая", "", ["Амулеты", "Браслеты", "Кольца"][i % 3]);
    if (!a) continue;
    if (/амулет|браслет|кольц|серьг/i.test(String(a.slot || ""))) {
      nJewel++;
      const abTxt = a.ability ? (String(a.ability.name || "") + " " + String(a.ability.effect || "")) : "";
      if (!meleeRe.test(abTxt)) nOk++;
    }
    const atmosGone = Object.keys(ATMOS).every(p => (ATMOS[p] || []).every(t => String(a.description || "").indexOf(t) === -1));
    const qualGone = Object.keys(QUAL).every(p => (QUAL[p] || []).every(t => String(a.description || "").indexOf(t) === -1));
    if (atmosGone && qualGone) nShort++;
  }
  check(nJewel > 25 && nOk === nJewel,
    "v10.2: украшения без «атаку ближнего боя»-умений (" + nOk + "/" + nJewel + ")");
  check(nShort === 40, "v10.2: описания артефактов сокращены (атмосфера/качество не добавляются)");

  // 4) Предметы: строки-«способности» (🧪) — только у расходников
  const rc = globalThis.ITEMS_RENDER_CARD;
  const notConsumable = { name: "Тестовая кольчуга", rarity: "Обычная", type: "Броня", slot: "Корпус", level: 1,
    note: "Крепкая кольчуга из старого мира. Активация: раз в бой восстанавливает 5 хитов.", bonuses: [] };
  check(rc(notConsumable).indexOf("🧪") === -1, "v10.2: не-расходник — без строки-способности (только описание и бонус)");
  const consumable = { name: "Тестовый фиал", rarity: "Обычная", type: "Расходник", slot: "—", level: 1,
    note: "Восстанавливает 5 хитов. Пахнет травами и полынью.", bonuses: [] };
  check(rc(consumable).indexOf("🧪") !== -1, "v10.2: расходник — эффектная строка на месте");
  console.log("v10.2: день апокалипсиса, легендарные события, конкретный лут, украшения, предметы — проверено");
}

// ── v10.4 (п.8): вкладка «Опыт/ОР» — лист-таблица с формулами (calc.js) ──
{
  const C = globalThis.CALC;
  check(C && typeof C.evaluateSheet === "function" && typeof C.xpFor === "function",
    "лист: модуль calc.js загружен (globalThis.CALC)");
  // гейм-формулы гл. 15.3 — сверка с независимым пересчётом (как в app.js/data.js)
  const baseXp = (L) => Math.round((50 * L * (1 + (L - 1) / 25)) / 10) * 10;
  const xpOf = (L, m) => Math.round((baseXp(L) * m) / 10) * 10;
  check(C.xpFor(12, 2.5) === xpOf(12, 2.5) && C.xpFor(12, 2.5) === 2150,
    "лист: ОПЫТ(12; Редкий) = " + C.xpFor(12, 2.5) + " (гл. 15.3, ×2,5)");
  check(C.orFor(12, 2.5) === 30 && C.orFor(11, 1.5) === 16.5 && C.orFor(15, 10) === 150,
    "лист: ОР = ур × коэф, дробное не округляется (16,5 / 150)");
  check(C.orFor(9, 7.5) === 0, "лист: ОР(9;…) = 0 — жемчуг только с 10 ур.");
  check(C.fmtNum(16.5) === "16,5" && C.fmtNum(2150) === "2150" && C.fmtNum(37.5) === "37,5",
    "лист: числа с запятой, без хвостов вида 37.499999");
  // лист: ссылки, диапазоны, функции, ошибки
  const shCells = {
    "A1": "5", "A2": "3",
    "A3": "=СУММ(A1:A2)",
    "B1": "=A1*2+A3",
    "B2": "=ОПЫТ(A1;\"Редкая\")",
    "B3": "=ЕСЛИ(A2>2;\"много\";\"мало\")",
    "B4": "=ОКРУГЛ(90/4;1)",
    "C1": "=C2", "C2": "=C1",
    "C3": "=1/0",
    "C4": "=A1+C3",
    "D1": "Волк",
    "D2": "=ЕСЛИ(D1=\"волк\";1;0)",
    "D3": "=ОР(A2;\"Эпический\")",
    "D4": "=ОР(11;\"Необычный\")",
    "E1": "=МИН(A1;A2;10)",
    "E2": "=КОРЕНЬ(А2)",
    "E3": "=ОПЫТ(12;2.5)",
    "E4": "не число"
  };
  const res = C.evaluateSheet(shCells);
  check(res.display["A3"] === "8" && res.numeric["A3"], "лист: =СУММ(A1:A2) → 8");
  check(res.display["B1"] === "18", "лист: цепочка ссылок =A1*2+A3 → 18");
  check(res.display["B2"] === String(xpOf(5, 2.5)), "лист: =ОПЫТ(A1;\"Редкая\") → " + xpOf(5, 2.5));
  check(res.display["B3"] === "много" && res.display["D2"] === "1",
    "лист: ЕСЛИ со сравнением чисел и текста (без учёта регистра)");
  check(res.display["B4"] === "22,5", "лист: =ОКРУГЛ(90/4;1) → 22,5");
  check(res.display["C1"] === "#ЦИКЛ" && res.display["C2"] === "#ЦИКЛ" && res.errors["C1"] && res.errors["C2"],
    "лист: циклические ссылки помечаются #ЦИКЛ");
  check(res.display["C3"] === "#ОШИБКА" && res.display["C4"] === "#ОШИБКА",
    "лист: =1/0 → #ОШИБКА, ошибка тянется по ссылкам");
  check(res.display["D3"] === "0" && res.display["D4"] === "16,5", "лист: =ОР с уровнем-ссылкой и числовым коэф.");
  check(res.display["E1"] === "3", "лист: =МИН(A1;A2;10) → 3");
  check(res.display["E2"] === C.fmtNum(Math.sqrt(3)), "лист: русская буква в ссылке (А2 → A2)");
  check(res.display["E3"] === "2150", "лист: =ОПЫТ(12;2.5) — коэф. числом");
  check(res.display["E4"] === "не число" && !res.errors["E4"], "лист: текстовая ячейка не ошибка");
  check(C.evalFormula("ЕСЛИ(1=1;10;1/0)", function () { return { empty: true }; }) === 10,
    "лист: ЕСЛИ ленив — ошибка в неиспользуемой ветке не мешает");
  check(C.evalFormula("СУММ(A1:A3)", function () { return { empty: false, v: 1 }; }) === 3,
    "лист: диапазон через геттер");
  check(C.evalFormula("ОР(12;Редкий)", function () { return { empty: true }; }) === 30,
    "лист: редкость БЕЗ кавычек (=ОР(12;Редкий) → 30)");
  // пресеты: считаются без единой ошибки
  ["demo", "encounter", "roster"].forEach(function (pn) {
    const pr = C.evaluateSheet(C.presets[pn]);
    check(Object.keys(pr.errors).length === 0, "лист: пресет «" + pn + "» без ошибок");
  });
  const demo = C.evaluateSheet(C.presets.demo);
  check(demo.display["D7"] === String(xpOf(12, 1) + xpOf(9, 1.5) + xpOf(15, 2.5)),
    "лист: демо-бой, итог опыта = " + demo.display["D7"]);
  check(demo.display["E7"] === "49,5" && demo.display["E10"] === C.fmtNum(49.5 / 4),
    "лист: демо-бой, итог ОР 49,5 и на каждого " + demo.display["E10"]);
  console.log("v10.4 (п.8): лист «Опыт/ОР» — формулы, диапазоны, ЕСЛИ, ОПЫТ/ОР по гл. 15.3, #ЦИКЛ/#ОШИБКА, пресеты — проверено");
}

// ═══════════════ v10.5: НЕКРООЧКИ — автоматическая прокачка способностей зомби ═══════════════
{
  const RANKS = globalThis.__TS && globalThis.__TS.ZOMBIE_LETTER_RANKS;
  check(RANKS && ["P", "D", "I", "H", "S", "V", "E", "N"].every(l => Array.isArray(RANKS[l]) && RANKS[l].length === 4),
    "v10.5: таблица ZOMBIE_LETTER_RANKS — 4 ступени (ранги 2–5) на каждую букву");
  const zRank = globalThis.zombieLetterRank || (typeof zombieLetterRank === "function" ? zombieLetterRank : null);
  check(typeof zRank === "function", "v10.5: функция zombieLetterRank доступна");
  // 1) формула ранга: 0 → 1, 1 → 2, 2 → 3, 3 → 4, 4+ → 5 (кап 5)
  check([0, 1, 2, 3, 4, 7].map(p => zRank(p)).join(",") === "1,2,3,4,5,5",
    "v10.5: ранг = 1 + НО в букве, кап 5 (0→1, 1→2, 2→3, 3→4, 4→5, 7→5)");
  // 2) пул и распределение: ур. 2 → 1 НО; ур. 8 → 4 НО; «PD» ур. 20 → 10 НО → по 4 + 2 избытка
  const z2 = roll({ level: 2, rarity: "Обычный", code: "P" });
  check(z2.necroPointsTotal === 1 && z2.necroAlloc.P === 1 && z2.necroRanks.P === 2,
    "v10.5: ур. 2 — 1 НО в P, ранг 2 (первое усиление на 2-м уровне)");
  check(z2.abilitiesTextRaw.indexOf("▲ Некроочки — Мертвый кулак (ранг 2)") !== -1,
    "v10.5: ур. 2 — в способностях есть лесенка ранга 2");
  const z8 = roll({ level: 8, rarity: "Обычный", code: "P" });
  check(z8.necroPointsTotal === 4 && z8.necroRanks.P === 5,
    "v10.5: ур. 8 — 4 НО, ранг 5 (пик) у одиночной буквы");
  const zpd = roll({ level: 20, rarity: "Случайная", code: "PD" });
  check(zpd.necroPointsTotal === 10 && zpd.necroAlloc.P === 4 && zpd.necroAlloc.D === 4 && zpd.necroExcess === 2,
    "v10.5: «PD» ур. 20 — 10 НО → по 4 в P и D, избыток 2");
  check(zpd.necroExcess > 0 ? zpd.stats.N > 0 : true, "v10.5: избыток НО — в стат Некроэнергии");
  // 3) избыток НО входит в пул Н; пул Е не тронут
  check(zpd.necroPool === zpd.stats.N, "v10.5: пул Н = стат Некроэнергии (вкл. избыток НО)");
  // 4) блоки усиления: ровно по одному «▲ Некроочки» на каждую заглавную букву с рангом ≥ 2
  for (let i = 0; i < 20; i++) {
    const codes = ["P", "Dd", "DHp", "IVES", "PNVSEHD", "pp", "DD", "NE"];
    const d = roll({ level: [1, 2, 6, 15, 25, 100][i % 6], rarity: "Случайная", code: codes[i % codes.length] });
    let wantBlocks = 0;
    for (const l of Object.keys(d.necroRanks)) if (d.necroRanks[l] >= 2) wantBlocks++;
    const gotBlocks = (d.abilitiesTextRaw.match(/▲ Некроочки — /g) || []).length;
    check(gotBlocks === wantBlocks, "v10.5: блоки усиления НО — " + gotBlocks + "/" + wantBlocks + " для " + d.typeCode + " ур. " + d.levelVal);
    // все заглавные буквы имеют ранг ≥ 1 и ≤ 5
    for (const l of Object.keys(d.necroRanks)) check(d.necroRanks[l] >= 1 && d.necroRanks[l] <= 5, "v10.5: ранг в границах 1–5");
    // блок усиления ссылается на ранг, совпадающий с necroRanks
    for (const l of Object.keys(d.necroRanks)) {
      if (d.necroRanks[l] >= 2) {
        const abName = globalThis.__TS.ZOMBIE_SINGLE_ABILITY[l].name;
        check(d.abilitiesTextRaw.indexOf("▲ Некроочки — " + abName + " (ранг " + d.necroRanks[l] + ")") !== -1,
          "v10.5: блок усиления «" + abName + "» показывает ранг " + d.necroRanks[l]);
      }
    }
  }
  // 5) карточка: строка сводки НО присутствует, без запрещённых костей в текстах рангов
  const hc = globalThis.ZOMBIE_RENDER_CARD(zpd);
  check(hc.indexOf("▲ Некроочки:") !== -1, "v10.5: карточка — сводка Некроочек на месте");
  check(hc.indexOf("(ранг") !== -1, "v10.5: карточка — ранги букв отображаются");
  const cleanDice5 = function (h) { return String(h); };
  const cd = cleanDice5(hc);
  check(cd.indexOf("к4") === -1 && cd.indexOf("к8") === -1 && cd.indexOf("к12") === -1,
    "v10.5: тексты рангов — только к6 (без к4/к8/к12)");
  console.log("v10.5: Некроочки (пул за чётный уровень, авто-распределение, ранги 1–5, избыток → Некроэнергия) — проверено");
}

console.log("Проверено генераций: зомби " + count + ", зверей " + beastCount + ", имён NPC " + nameCount + ", предметов " + itemCount + ", артефактов " + artCount + ", полных NPC " + npcCount + ", умений " + abCount);
if (failures > 0) { console.error("ПРОВАЛЕНО проверок: " + failures); process.exit(1); }
console.log("ВСЕ ПРОВЕРКИ ЗЕЛЁНЫЕ");
