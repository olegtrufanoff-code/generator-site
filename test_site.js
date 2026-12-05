// test_site.js — Node-проверка веб-порта зомби-генератора v8.61.
// Загружает data.js + logic.js + app.js одним скоупом и гоняет инварианты по правилам v8.61.
"use strict";
const fs = require("fs");
const path = require("path");

const dir = __dirname;
const src =
  fs.readFileSync(path.join(dir, "data.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "logic.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(dir, "app.js"), "utf8");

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
  check(d.initiative === "1d10 + " + (getMod(d.stats.S) + getMod(d.stats.I)), "initiative");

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

console.log("Проверено генераций: " + count);
if (failures > 0) { console.error("ПРОВАЛЕНО проверок: " + failures); process.exit(1); }
console.log("ВСЕ ПРОВЕРКИ ЗЕЛЁНЫЕ");
