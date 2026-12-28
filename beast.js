// beast.js — веб-порт ядра генератора животных (beastRollOne, монолит v8.62).
// Данные — beast-data.js (24 стихии) и beast-seeds.js (1000 видов + база 77);
// вместо листов Google — аргументы {level, rarity, element, beast};
// карточка «Бестиария Животных» рендерится на странице.
(function () {
  "use strict";

  const SIZES = ["мелкий", "средний", "крупный", "исполинский"];

  // ── v9.8: НАВЫКИ ЗВЕРЕЙ — из ТОГО ЖЕ реестра 24 навыков, что и у NPC ──
  // (гл. 4.2, NPC_SKILL_LIST в logic.js). Пул подбирается ПОД ВИД: хищник —
  // Драка/Скрытность/Выживание, птица — Акробатика/Восприятие, человекообразным
  // доступны владения оружием и транспортом — волк транспорт не получит.
  const BEAST_SKILL_GROUPS = [
    // человекообразные — первыми: «Снежный человек» не должен ловиться грызунами
    // (в «Снежный» есть «еж»); must — владение, которое выдаётся всегда
    { re: /человек|гуманоид|пират|бандит|мародер|рейдер|культист|бродяг|отшельн/,
      skills: ["Холодное оружие", "Огнестрельное оружие", "Транспорт", "Медицина"], must: "Транспорт" },
    { re: /ор[её]л|сокол|сапсан|ястреб|коршун|ворон|вороб|синиц|снегир|сов|филин|сыч|чайк|утк|гус|лебед|журавл|цапл|аист|ласточ|стриж|кукуш|дятел|солов|сквор|галк|сорок|гриф|кондор|пеликан|фламинго|попуга|канар|пингвин|страус|казуар|сова|тукан|птиц|иволг|щегол/,
      skills: ["Акробатика", "Восприятие", "Выживание", "Атлетика"] },
    { re: /волк|лис(а|иц|ичк)|медвед|тигр|лев|львиц|льв|рысь|барс|гиен|росомах|куниц|норк|выдр|шакал|койот|динго|гепард|ягуар|пум|пантер|собак|пес[ец ]|енот|фенек/,
      skills: ["Драка", "Скрытность", "Выживание", "Восприятие"] },
    { re: /олень|лос|косул|зубр|бизон|антилоп|баран|овц|коз|коров|бык|т[её]л|жираф|зебр|носорог|бегемот|кабан|вепр|свин|мул|осёл|осел|конь|лошад/,
      skills: ["Атлетика", "Восприятие", "Выживание", "Природа"] },
    { re: /мыш|крыс|белк|хомяк|кролик|заяц|зайч|еж(и|их|ев)?|крот|землерой|бурундук|сурок|бобр|шиншил/,
      skills: ["Скрытность", "Акробатика", "Восприятие", "Выживание"] },
    { re: /ящер|ящур|зме|кобр|гадюк|питон|удав|крокод|аллигат|черепах|варан|геккон|хамелеон|игуан|элясм/,
      skills: ["Скрытность", "Драка", "Природа", "Выживание"] },
    { re: /лягуш|жаб|тритон|саламандр|аксолотл|квакш/,
      skills: ["Акробатика", "Скрытность", "Выживание"] },
    { re: /акул|скат|угорь|сом|щук|лосось|лосос|окун|судак|карп|тунец|треск|меч-рыб|пила-рыб|рыба-|анчоус|сельд|миног|камбал|палтус|кефаль|сардин/,
      skills: ["Атлетика", "Восприятие", "Акробатика"] },
    { re: /паук|скорпи|сколопендр|мурав|термит|жук|пчел|ос(а|ы|ов)|шершн|бабочк|мотыл|мух|комар|стрекоз|кузнечик|таракан|вошь|клещ|краб|рак|кревет|омар|лангуст|цикад|светляк/,
      skills: ["Скрытность", "Драка", "Проницательность"] },
    { re: /осьминог|кальмар|медуз|улитк|слизень|слизн|червь|пиявк|мидия|устриц|морской огурец|немертин/,
      skills: ["Скрытность", "Выживание", "Атлетика"] },
    { re: /кит|дельфин|касатк|тюлен|морж|нарвал|мантен/,
      skills: ["Атлетика", "Восприятие", "Акробатика"] }
  ];
  const BEAST_SKILLS_DEFAULT = ["Драка", "Скрытность", "Восприятие"];
  const BEAST_SKILL_SIZE = { "мелкий": "Акробатика", "средний": "", "крупный": "Атлетика", "исполинский": "Атлетика" };

  // v10.0: навыки зверя — по принципу NPC «под атаки»: обязательная Драка
  // (боевой навык в параметре Атаки), лестница ступеней по уровню (гл. 5.3):
  // кап 5/10/15, Опытных 2 + ур./10, Эксперт — npcExpertCount (с 25 ур., редкость)
  function buildBeastSkills(speciesName, size, levelVal) {
    const n = String(speciesName || "").toLowerCase();
    const reg = (typeof NPC_SKILL_LIST !== "undefined" && NPC_SKILL_LIST) ? NPC_SKILL_LIST : null;
    let pool = BEAST_SKILLS_DEFAULT;
    let group = null;
    for (let i = 0; i < BEAST_SKILL_GROUPS.length; i++) {
      if (BEAST_SKILL_GROUPS[i].re.test(n)) { group = BEAST_SKILL_GROUPS[i]; pool = group.skills; break; }
    }
    // страховка: в пул попадают только навыки реестра 24 (гл. 4.2)
    if (reg) pool = pool.filter(function (s) { return reg.indexOf(s) !== -1; });
    const picks = pool.slice();
    for (let i = picks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = picks[i]; picks[i] = picks[j]; picks[j] = t;
    }
    const out = picks.slice(0, 3).map(function (s) { return { name: s, bonus: 5 }; });
    const sizeSkill = BEAST_SKILL_SIZE[size];
    if (sizeSkill && !out.some(function (o) { return o.name === sizeSkill; })) out.push({ name: sizeSkill, bonus: 5 });
    // обязательное владение группы (человекообразным — транспорт) выдаётся всегда
    if (group && group.must && !out.some(function (o) { return o.name === group.must; })) out.push({ name: group.must, bonus: 5 });
    // v10.0: Драка — боевой навык зверя, выдаётся всегда (идёт в параметр Атаки)
    if (!out.some(function (o) { return o.name === "Драка"; })) out.unshift({ name: "Драка", bonus: 5 });
    // v10.0: ступени как у NPC (гл. 5.3): кап по уровню, Опытные 2 + ур./10,
    // Эксперт — npcExpertCount (уровень чемпионов мира, с 25 ур., редкий)
    const tierCap = levelVal >= 12 ? 15 : (levelVal >= 5 ? 10 : 5);
    const nSk = out.length;
    const experts = Math.min((typeof npcExpertCount === "function") ? npcExpertCount(levelVal, "") : 0, nSk);
    const experienced = Math.min(2 + Math.floor(levelVal / 10), nSk - experts);
    out.forEach(function (o, i) {
      let b = 5;
      if (i < experts) b = 15; else if (i < experts + experienced) b = 10;
      o.bonus = Math.min(b, tierCap);
    });
    // контроль бюджета как у NPC (гл. 5.3) — срезаем ступени с конца списка
    if (typeof npcSkillBudget === "function" && typeof npcSkillCost === "function") {
      let budget = npcSkillBudget(levelVal);
      let spent = out.reduce(function (sum, s) { return sum + npcSkillCost(s.bonus); }, 0);
      let guard = 0;
      while (spent > budget && guard < 100) {
        guard++;
        let idx = -1;
        for (let i = out.length - 1; i >= 0; i--) { if (out[i].bonus > 5) { idx = i; break; } }
        if (idx === -1) break;
        out[idx].bonus = out[idx].bonus === 15 ? 10 : 5;
        spent = out.reduce(function (sum, s) { return sum + npcSkillCost(s.bonus); }, 0);
      }
    }
    return out;
  }

  // --- Парсинг сидов (в таблице это листы; на сайте — строки сидов) ---
  function parseSpeciesSeed() {
    const out = [];
    String(globalThis.BEAST_SPECIES_SEED || "").split("\n").forEach(function (l) {
      if (!l.trim()) return;
      const c = l.split("|").map(function (x) { return x.trim(); });
      if (!c[0]) return;
      const gender = c[1] === "ж" ? "ж" : "м";
      const size = SIZES.indexOf(c[2]) !== -1 ? c[2] : "средний";
      out.push([c[0], gender, size, c[3] || "", c[4] || "", c[5] || ""]);
    });
    return out;
  }
  function parseStatDBSeed() {
    // числами делаем только стат-колонки 2–9 (имя/размер/примечание — строки),
    // как в beastEnsureStatDB монолита
    return String(globalThis.BEAST_STATDB_SEED || "").split("\n").filter(function (l) { return l.trim(); })
      .map(function (l) {
        return l.split("|").map(function (c, i) {
          c = c.trim();
          if (i >= 2 && i <= 9) {
            const n = parseFloat(c.replace(",", "."));
            if (c !== "" && !isNaN(n)) return n;
          }
          return c;
        });
      });
  }
  const SPECIES_ROWS = parseSpeciesSeed();
  const STATDB_ROWS = parseStatDBSeed();

  // ---------- ЧИСТОЕ ЯДРО (beastRollOne без листов) ----------
  function rollBeastWeb(opts) {
    const elements = globalThis.BEAST_ELEMENTS_KEYS;
    // v8.24: поддержан 0-й уровень — питомцы (гл. 12.5)
    let levelVal = Math.floor(Number(opts && opts.level));
    if (isNaN(levelVal) || levelVal < 0 || levelVal > 100) levelVal = 15;
    let rarityWish = String((opts && opts.rarity) || "Случайная");
    let selectedElement = String((opts && opts.element) || "Случайная").trim();

    // Зверь: «Случайный» или имя вида (матчинг как на листе «Виды Животных»)
    let beastWish = String((opts && opts.beast) || "").trim();
    const wishRandom = (!beastWish) || beastWish.toLowerCase() === "случайный" || beastWish === "—";
    let beastNotFound = false;

    let beast = null;
    if (!wishRandom) {
      const wLow = beastWish.toLowerCase();
      for (let i = 0; i < SPECIES_ROWS.length; i++) {
        if (String(SPECIES_ROWS[i][0]).toLowerCase() === wLow) { beast = SPECIES_ROWS[i]; break; }
      }
      if (!beast) {
        for (let i = 0; i < SPECIES_ROWS.length; i++) {
          if (String(SPECIES_ROWS[i][0]).toLowerCase().indexOf(wLow) !== -1) { beast = SPECIES_ROWS[i]; break; }
        }
      }
      if (!beast) beastNotFound = true; // в таблице — toast; на сайте — просто случайный
    }
    if (!beast && SPECIES_ROWS.length) beast = SPECIES_ROWS[Math.floor(Math.random() * SPECIES_ROWS.length)];
    if (!beast) beast = ["Волк", "м", "средний", "P,S,V", "I", "Тьма"]; // крайний фолбэк

    const beastGender = (beast[1] === "ж") ? "ж" : "м";
    const nativeElement = (elements.indexOf(beast[5]) !== -1) ? beast[5] : "Огонь";

    // Стихия: закреплённая главнее; «Случайная» = родная стихия выбранного
    // зверя (для случайного зверя — случайная из 24)
    if (elements.indexOf(selectedElement) === -1) {
      selectedElement = (!wishRandom) ? nativeElement : elements[Math.floor(Math.random() * elements.length)];
    }

    // Пригодность стихии зверю — по карте созвучий и конфликтов стихий
    const fit = (selectedElement === nativeElement) ? "Родная"
      : ((globalThis.BEAST_RESONANT[nativeElement] || []).indexOf(selectedElement) !== -1) ? "Созвучная"
      : ((globalThis.BEAST_CONFLICTS[nativeElement] || []).indexOf(selectedElement) !== -1) ? "Конфликтная"
      : "Нейтральная";

    const elDef = globalThis.BEAST_ELEMENTS[selectedElement] || globalThis.BEAST_ELEMENTS["Огонь"];

    // Имя: чужая стихия добавляет прилагательное («Ледяная выдра»);
    // родная оставляет вид как есть; прилагательное не дублируется
    const baseName = String(beast[0]);
    const adjForm = (beastGender === "ж") ? elDef.adj[1] : elDef.adj[0];
    const adjRoot = adjForm.toLowerCase().slice(0, -3);
    const beastName = (selectedElement === nativeElement || baseName.toLowerCase().indexOf(adjRoot) !== -1)
      ? baseName
      : adjForm + " " + baseName.charAt(0).toLowerCase() + baseName.slice(1);

    // ── v8.24: РОЛЛ РЕДКОСТИ — веса зависят от пригодности стихии ──
    const RAR_NAMES = ["Обычный", "Необычный", "Редкий", "Эпический", "Легендарный"];
    const RAR_MULT  = [1, 1.5, 2.5, 5, 7.5];
    const FIT_WEIGHTS = {
      "Родная":      [0, 25, 45, 22, 8],
      "Созвучная":   [10, 45, 30, 12, 3],
      "Нейтральная": [75, 18, 5, 1.8, 0.2],
      "Конфликтная": [90, 9, 1, 0, 0]
    };
    let rarity = "Обычный";
    let rarityMultiplier = 1;
    let rarityPinned = false;
    const rarityPin = { "обычн": 0, "необычн": 1, "редк": 2, "эпическ": 3, "легендарн": 4 };
    const wishLow = (rarityWish || "").toLowerCase().replace(/ая$/i, "ый");
    for (var rk in rarityPin) {
      if (wishLow.indexOf(rk) === 0) {
        rarityPinned = true;
        rarity = RAR_NAMES[rarityPin[rk]];
        rarityMultiplier = RAR_MULT[rarityPin[rk]];
        break;
      }
    }
    if (!rarityPinned) {
      const w = FIT_WEIGHTS[fit] || FIT_WEIGHTS["Нейтральная"];
      const roll = Math.random() * 100;
      let acc = 0, idx = w.length - 1;
      for (let i = 0; i < w.length; i++) { acc += w[i]; if (roll < acc) { idx = i; break; } }
      rarity = RAR_NAMES[idx];
      rarityMultiplier = RAR_MULT[idx];
    }
    const rarityCoeff = "×" + String(rarityMultiplier).replace(".", ",");

    // ── v8.38 → v8.54: ЛЕСТНИЦА «ПЗИ ↔ РАЗМЕР» + БАЗА ЖИВОТНЫХ (1 ур.) ──
    const SIZE_BASE = { "мелкий": 5, "средний": 8, "крупный": 11, "исполинский": 14 };
    const SIZE_PTS = { "мелкий": 8, "средний": 16, "крупный": 24, "исполинский": 40 };
    const SIZE_PZ  = { "мелкий": -3, "средний": 0, "крупный": 3, "исполинский": 6 };
    const SIZE_SPD = { "мелкий": 1, "средний": 0, "крупный": 0, "исполинский": -1 };
    const SIZE_ATK = { "мелкий": 0, "средний": 0, "крупный": 1, "исполинский": 2 };
    let beastSize = beast[2] || "средний";
    const upStats = String(beast[3] || "").split(",").map(function (s) { return s.trim(); }).filter(function (s) { return s; });
    const downStats = String(beast[4] || "").split(",").map(function (s) { return s.trim(); }).filter(function (s) { return s; });

    // ── v8.54→v8.55: БАЗА ЖИВОТНЫХ (1 ур.) — статы вида ──
    const beastLowName = baseName.toLowerCase();
    let dbRow = null;
    if (STATDB_ROWS.length) {
      const dbBase = function (s) { return String(s || "").toLowerCase().split("(")[0].trim(); };
      for (var iDb = 0; iDb < STATDB_ROWS.length; iDb++) {
        if (dbBase(STATDB_ROWS[iDb][0]) === beastLowName) { dbRow = STATDB_ROWS[iDb]; break; }
      }
      if (!dbRow) {
        const beastTokens = beastLowName.split(/[^a-zа-яё0-9]+/).filter(function (t) { return t.length >= 3; });
        for (var iDb2 = 0; iDb2 < STATDB_ROWS.length; iDb2++) {
          const rowLow = String(STATDB_ROWS[iDb2][0]).toLowerCase();
          if (!rowLow) continue;
          let hit = (beastLowName.indexOf(rowLow) !== -1 || rowLow.indexOf(beastLowName) !== -1);
          if (!hit) {
            const rowTokens = rowLow.split(/[^a-zа-яё0-9]+/).filter(function (t) { return t.length >= 3; });
            for (var tR = 0; tR < rowTokens.length && !hit; tR++) if (beastLowName.indexOf(rowTokens[tR]) !== -1) hit = true;
            for (var tB = 0; tB < beastTokens.length && !hit; tB++) if (rowLow.indexOf(beastTokens[tB]) !== -1) hit = true;
          }
          if (hit) { dbRow = STATDB_ROWS[iDb2]; break; }
        }
      }
    }
    const dbNum = function (v) { const n = parseFloat(String(v === null || v === undefined ? "" : v).replace(",", ".")); return isNaN(n) ? null : n; };
    const dbSize = dbRow ? String(dbRow[1] || "").trim().toLowerCase() : "";
    if (SIZE_BASE[dbSize] !== undefined) beastSize = dbSize; // размер из базы главнее листа видов
    // словари-фолбэки (когда ячейка листа пуста или вида нет в листе)
    const SPECIES_SPD = [
      { re: "волк|волч",                          spd: 13 }, // волк — рывок 56–64 км/ч
      { re: "лось|сохат",                         spd: 13 }, // лось — 55–60 км/ч
      { re: "медвед|мишк|топтыг",                 spd: 12 }, // медведь — 48–56 км/ч
      { re: "собак|пёс|псин|дворняг|овчарк|лайк", spd: 11 }, // собака — 48–51 км/ч
      { re: "кошк|кот|манул",                     spd: 11 }, // кошачьи — 45–48 км/ч
      { re: "кабан|вепр|боров|свин",              spd: 10 }, // кабан — 40–50 км/ч
      { re: "лис",                                spd: 10 }, // лиса — 40–50 км/ч
      { re: "ворон|вороб|сорок|галк",             spd: 12 }, // птицы города — полёт 30–60 км/ч
      { re: "крыс",                               spd: 4 },  // крыса — ~8 км/ч
      { re: "мыш",                                spd: 4 }   // мышь — ~13 км/ч
    ];
    const SPECIES_STR = [
      { re: "медвед|мишк|топтыг",                 str: 40 }, // ×4 — база генератора (Б2/Б4)
      { re: "лось|сохат",                         str: 40 }, // ×4, таблица Б
      { re: "кабан|вепр|боров|свин",              str: 30 }, // ×3, таблица Б
      { re: "волк|волч",                          str: 20 }, // ×2, таблица Б
      { re: "собак|пёс|псин|дворняг|овчарк|лайк", str: 15 }, // ×1,5, таблица Б
      { re: "лис",                                str: 10 }, // таблица Б
      { re: "кошк|кот|манул",                     str: 3 },  // ×0,3 — Б2
      { re: "ворон|вороб|сорок|галк",             str: 1 },  // птицы города
      { re: "крыс",                               str: 1 },
      { re: "мыш",                                str: 1 }
    ];
    let dictSpd = null;
    for (var iSpd = 0; iSpd < SPECIES_SPD.length; iSpd++) {
      if (new RegExp(SPECIES_SPD[iSpd].re).test(beastLowName)) { dictSpd = SPECIES_SPD[iSpd].spd; break; }
    }
    let dictStr = null;
    for (var iStr = 0; iStr < SPECIES_STR.length; iStr++) {
      if (new RegExp(SPECIES_STR[iStr].re).test(beastLowName)) { dictStr = SPECIES_STR[iStr].str; break; }
    }
    // колонки базы: 0 Вид | 1 Размер | 2 Скорость | 3 Сила | 4 Ловкость |
    // 5 Интеллект | 6 Стойкость | 7 Восприятие | 8 Живучесть | 9 Выносливость | 10 Примечание
    const dbV = dbRow ? [dbNum(dbRow[2]), dbNum(dbRow[3]), dbNum(dbRow[4]), dbNum(dbRow[5]), dbNum(dbRow[6]), dbNum(dbRow[7]), dbNum(dbRow[8]), dbNum(dbRow[9])]
                      : [null, null, null, null, null, null, null, null];
    const speciesStat = {
      spd: (dbV[0] !== null) ? dbV[0] : dictSpd,
      P:   (dbV[1] !== null) ? dbV[1] : dictStr,
      D: dbV[2], I: dbV[3], H: dbV[4], S: dbV[5], V: dbV[6], E: dbV[7]
    };

    // СБАЛАНСИРОВАННОЕ РАСПРЕДЕЛЕНИЕ ХАРАКТЕРИСТИК (v8.38)
    const beastBase = (SIZE_BASE[beastSize] !== undefined) ? SIZE_BASE[beastSize] : 8;
    let stats = { P: beastBase, D: beastBase, I: beastBase, H: beastBase, S: beastBase, V: beastBase, E: beastBase, N: beastBase };
    const STAT_KEYS = ["P", "D", "I", "H", "S", "V", "E", "N"];

    // (1) ОЧКИ РАЗМЕРА: сильные статы профиля ×3, слабые — 0, остальные ×0,5
    const sizePts = (SIZE_PTS[beastSize] !== undefined) ? SIZE_PTS[beastSize] : 16;
    const sizeW = {};
    STAT_KEYS.forEach(function (k) {
      if (upStats.indexOf(k) !== -1) sizeW[k] = 3;
      else if (downStats.indexOf(k) !== -1) sizeW[k] = 0;
      else sizeW[k] = 0.5;
    });
    const sumSizeW = STAT_KEYS.reduce(function (a, k) { return a + sizeW[k]; }, 0);
    let givenSize = 0;
    STAT_KEYS.forEach(function (k) {
      const pts = Math.floor(sizePts * sizeW[k] / sumSizeW);
      stats[k] += pts;
      givenSize += pts;
    });
    if (upStats.length) stats[upStats[0]] += sizePts - givenSize;

    // ── v8.53→v8.54: СТАТЫ ВИДА на 1-м уровне — поверх лестницы размера ──
    STAT_KEYS.forEach(function (k) {
      if (speciesStat[k] !== null && speciesStat[k] !== undefined) stats[k] = speciesStat[k];
    });

    // (2) ОЧКИ УРОВНЯ (v8.54 — как в общих правилах): = (уровень − 1) × 1,5 ×
    // редкость × пригодность (резонанс +10%, созвучие +5%, конфликт −10%)
    const FIT_MOD = { "Родная": 1.1, "Созвучная": 1.05, "Нейтральная": 1.0, "Конфликтная": 0.9 };
    let totalPoints = Math.max(0, Math.round((levelVal - 1) * 1.5 * rarityMultiplier * (FIT_MOD[fit] || 1)));

    let bias = { P: 0.1, D: 0.1, I: 0.1, H: 0.1, S: 0.1, V: 0.1, E: 0.1, N: 0.1 };
    const elBias = elDef.bias || {};
    Object.keys(elBias).forEach(function (k) { bias[k] = (bias[k] || 0) + elBias[k]; });
    // v8.25: архетип правит и рост по уровням
    STAT_KEYS.forEach(function (k) {
      if (upStats.indexOf(k) !== -1) bias[k] += 0.15;
      else if (downStats.indexOf(k) !== -1) bias[k] *= 0.35;
    });
    let sumBias = STAT_KEYS.reduce(function (a, k) { return a + bias[k]; }, 0);
    STAT_KEYS.forEach(function (k) { bias[k] /= sumBias; });

    let distributedPoints = 0;
    STAT_KEYS.forEach(function (k) {
      const pts = Math.floor(totalPoints * bias[k]);
      stats[k] += pts;
      distributedPoints += pts;
    });
    let remainder = totalPoints - distributedPoints;
    if (remainder > 0) {
      stats[elDef.prim || "H"] += remainder;
    }

    // (3) Индивидуальный разброс особи ±1 — два волка никогда не одинаковы
    STAT_KEYS.forEach(function (k) { stats[k] += Math.floor(Math.random() * 3) - 1; });

    // v9.8: Мудрость (W) и Харизма (C) — как на листе NPC: вне распределения
    // очков, уровнем и редкостью НЕ качаются, значения нейтральные (10–12)
    stats.W = 10 + Math.floor(Math.random() * 3);
    stats.C = 10 + Math.floor(Math.random() * 3);

    const modP = Math.floor((stats.P - 10) / 5);
    const modD = Math.floor((stats.D - 10) / 5);
    const modI = Math.floor((stats.I - 10) / 5);
    const modH = Math.floor((stats.H - 10) / 5);
    const modS = Math.floor((stats.S - 10) / 5);
    const modV = Math.floor((stats.V - 10) / 5);
    const modE = Math.floor((stats.E - 10) / 5);
    const modN = Math.floor((stats.N - 10) / 5);
    const modW = Math.floor((stats.W - 10) / 5);
    const modC = Math.floor((stats.C - 10) / 5);

    // v8.25: производные учитывают размер (панцирь исполина толще, мышь юрче)
    const hp = Math.max(1, stats.V + levelVal);
    const pz = Math.max(1, 18 + modH + (SIZE_PZ[beastSize] || 0));
    // v8.52→v8.54: СКОРОСТЬ ВИДА = база вида + модЛ (гл. Б1/Б4)
    let spdBase = (speciesStat.spd !== null) ? speciesStat.spd : 5 + (SIZE_SPD[beastSize] || 0);
    const speed = Math.max(1, spdBase + modD);
    // v7.2: Инициатива — по правилам (гл. 4.5/8.1): наибольший из модов
    // Ловкости, Интеллекта и Восприятия
    const initMod = Math.max(modD, modI, modS);

    // v7.2: МАСШТАБ по уровню — кости атак/способностей растут ступенями
    const tierIdx = levelVal >= 50 ? 3 : (levelVal >= 25 ? 2 : (levelVal >= 10 ? 1 : 0));
    const atkDice = ["1к6", "1к10", "2к6", "2к10"][tierIdx];
    const bigDice = ["1к6", "1к10", "2к10", "3к10"][tierIdx];
    const tierTN = tierIdx >= 2 ? 18 : 15;
    const fMod = function (m) { return m >= 0 ? "+" + m : String(m); };
    // Опыт (ОР) по правилам гл. 15.3: ОР = Уровень × коэффициент редкости
    const orPoints = Math.max(1, Math.round(levelVal * rarityMultiplier));

    // Способности стихии (v8.26: карта 24 стихий; токены подставляются)
    const elAb = elDef.ab.map(function (t) {
      return t.replace("{atk}", atkDice).replace("{big}", bigDice).replace("{tn}", String(tierTN))
        .replace("{modN}", fMod(modN)).replace("{shell}", String(5 + tierIdx * 2))
        .replace("{thorn}", String(3 + tierIdx)).replace("{heal}", tierIdx >= 2 ? "2к10" : "2к6+2"); // v10.1: к8 запрещены — только к6/к10 (средний 9 сохранён)
    });
    // v8.27: способности берутся из пула стихии (7 шт.) случайно и БЕЗ повторов
    const abPool = elAb.slice();
    for (let i = abPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = abPool[i]; abPool[i] = abPool[j]; abPool[j] = t;
    }
    let abilities = [abPool[0], abPool[1]];
    if (rarity === "Редкий" || rarity === "Эпический" || rarity === "Легендарный") abilities.push(abPool[2]);
    if (rarity === "Эпический" || rarity === "Легендарный") abilities.push(abPool[3]);

    // v10.0: вехи 25/50/100 — как у NPC: на каждом пороге зверь получает
    // дополнительную способность стихии из пула (без повторов)
    const milestones = [];
    {
      let nextAb = abilities.length;
      [25, 50, 100].forEach(function (T) {
        if (levelVal < T) return;
        if (nextAb >= abPool.length) return;
        milestones.push({ threshold: T, text: abPool[nextAb++] });
      });
    }

    // v8.27: набор атак выбирается из 3 вариантов стихии случайно
    const wordsSets = elDef.words;
    const atkW = wordsSets[Math.floor(Math.random() * wordsSets.length)];
    const sizeAtk = SIZE_ATK[beastSize] || 0; // v8.25: массивное тело бьёт больнее

    const attacks = [
      "<strong>" + atkW[0] + " (ближний бой 2 м):</strong> " + atkDice + " + " + fMod(modP + sizeAtk) + " физического урона.",
      "<strong>" + atkW[1] + " (" + atkW[2] + "):</strong> " + atkDice + " стихийного урона + " + fMod(modN) + ", расход 5 Стихии."
    ];

    const abilitiesTextHtml = abilities.map(a => "• " + a).join("<br><br>");
    const abilitiesTextRaw = attacks.concat(abilities).map(a => "• " + a.replace(/<\/?[^>]+(>|$)/g, "")).join("\n");

    // v10.0: владения навыками — только подходящие виду + обязательная Драка;
    // ступени по лестнице NPC (под атаки); параметры Атаки — как у NPC:
    // мод. Силы + размер тела + Драка; пассивное восприятие = 18 + мод. Восприятия
    const skills = buildBeastSkills(baseName, beastSize, levelVal);
    const skDegTxt = function (b) { return b >= 15 ? "Эксперт" : (b >= 10 ? "Опытный" : "Обученный"); };
    const skillsText = skills.map(function (s) { return s.name + " +" + s.bonus + " (" + skDegTxt(s.bonus) + ")"; }).join("; ");
    const brawlSkill = skills.find(function (s) { return s.name === "Драка"; });
    const attackMod = modP + sizeAtk + (brawlSkill ? brawlSkill.bonus : 0);
    const attackDetail = "Сила" + (sizeAtk > 0 ? " (массивное тело +" + sizeAtk + ")" : "") + (brawlSkill ? " + Драка +" + brawlSkill.bonus : " (без владения)");
    const beastDamage = atkDice + " " + fMod(modP + sizeAtk);
    const passivePerc = 18 + modS;
    const styxPool = stats.N;

    const resultRows = [
      ["Название:", beastName],
      ["Стихия:", selectedElement + " (" + fit.toLowerCase() + ")"],
      ["Редкость:", rarity + " (очки уровня: " + rarityCoeff + ")"],
      ["Уровень:", levelVal],
      ["Размер:", beastSize + " (база стата " + beastBase + ")"],
      ["Сила:", stats.P + " (" + fMod(modP) + ")"],
      ["Ловкость:", stats.D + " (" + fMod(modD) + ")"],
      ["Интеллект:", stats.I + " (" + fMod(modI) + ")"],
      ["Стойкость:", stats.H + " (" + fMod(modH) + ")"],
      ["Восприятие:", stats.S + " (" + fMod(modS) + ")"],
      ["Живучесть:", stats.V + " (" + fMod(modV) + ")"],
      ["Выносливость:", stats.E + " (" + fMod(modE) + ")"],
      ["Стихия (8-й стат):", stats.N + " (" + fMod(modN) + ")"],
      ["Мудрость:", stats.W + " (мод. " + modW + ") — не качается"],
      ["Харизма:", stats.C + " (мод. " + modC + ") — не качается"],
      ["Пул Стихии:", styxPool],
      ["Пул Выносливости (Е):", stats.E],
      ["Навыки и владения:", skillsText],
      ["Хиты:", hp],
      ["ПЗ:", pz],
      ["Скорость:", speed + " м/с"],
      ["Инициатива:", fMod(initMod)],
      ["Атака:", "+" + attackMod + " (" + attackDetail + ")"],
      ["Урон:", beastDamage],
      ["Пассивное восприятие:", passivePerc],
      ["Способности:", abilitiesTextRaw],
      ["Вехи:", milestones.length > 0 ? milestones.map(function (m) { return "веха " + m.threshold + " ур.: " + String(m.text).split(":")[0].replace(/<\/?strong>/g, "").trim(); }).join("; ") : "—"]
    ];

    return {
      beastName: beastName, selectedElement: selectedElement, nativeElement: nativeElement,
      fit: fit, elDef: elDef, rarity: rarity, rarityCoeff: rarityCoeff, rarityPinned: rarityPinned,
      beastSize: beastSize, beastBase: beastBase, stats: stats, speciesStat: speciesStat,
      modP: modP, modD: modD, modI: modI, modH: modH, modS: modS, modV: modV, modE: modE, modN: modN,
      modW: modW, modC: modC,
      hp: hp, pz: pz, speed: speed, spdBase: spdBase, initMod: initMod,
      attackMod: attackMod, attackDetail: attackDetail, beastDamage: beastDamage, passivePerc: passivePerc,
      milestones: milestones,
      orPoints: orPoints, levelVal: levelVal, attacks: attacks,
      skills: skills, skillsText: skillsText, styxPool: styxPool,
      abilities: abilities, abilitiesTextHtml: abilitiesTextHtml, abilitiesTextRaw: abilitiesTextRaw,
      resultRows: resultRows, beastNotFound: beastNotFound
    };
  }

  // ---------- РЕНДЕР КАРТОЧКИ (стиль «Бестиария Животных») ----------
  // v9.7: шкала-трекер ресурса — клик по клетке отмечает трату (как у зомби)
  function resTrackHtml(label, pool) {
    const max = Math.max(1, Math.floor(Number(pool) || 0));
    let cells = "";
    for (let i = 1; i <= max; i++) cells += '<span class="rt-cell" data-rt="1">' + i + '</span>';
    return '<div class="res-track"><span class="rt-lbl">' + label + ':</span>' + cells + '</div>';
  }

  // v9.9: пул ресурса — ячейка листа NPC («Пункты выносливости / стихии»):
  // подпись, белый бокс с числом (contenteditable) и полоса-трекер.
  // Клик по полосе тратит 1, Alt/Shift+клик возвращает (обработчик в index.html).
  function poolCellHtml(label, pool) {
    const max = Math.max(1, Math.floor(Number(pool) || 0));
    return '<div class="pool-cell"><span class="pool-lbl">' + label + '</span>' +
      '<div class="pool-row">' +
      '<span class="pool-val" contenteditable="true" spellcheck="false" data-max="' + max + '">' + max + '</span>' +
      '<span class="pool-track"><span class="pool-fill" style="width:100%"></span></span>' +
      '</div></div>';
  }

  function renderBeastCard(d) {
    (globalThis.NPC_ENSURE_CARD_STYLE || function () {})(); // v9.8: CSS листа NPC
    const CE = ' contenteditable="true" spellcheck="false"';
    const STAT_ORDER = [
      ["P", "Сила"], ["D", "Ловкость"], ["I", "Интеллект"], ["H", "Стойкость"],
      ["S", "Восприятие"], ["V", "Живучесть"], ["E", "Выносливость"], ["N", "Стихия"],
      ["W", "Мудрость"], ["C", "Харизма"]
    ];
    let statCells = "";
    // v9.9: раскладка листа NPC — двумя строками по 5 ячеек
    const ROW1 = [["V", "Живучесть"], ["H", "Стойкость"], ["S", "Восприятие"], ["D", "Ловкость"], ["W", "Мудрость"]];
    const ROW2 = [["P", "Сила"], ["E", "Выносливость"], ["I", "Интеллект"], ["N", "Стихия"], ["C", "Харизма"]];
    function statCell(s) {
      const mod = d.stats[s[0]] !== undefined ? Math.floor((d.stats[s[0]] - 10) / 5) : 0;
      const modTxt = (mod >= 0 ? "+" : "−") + Math.abs(mod);
      return '<div class="stat"><div class="stat-name">' + s[1] + '</div><div class="stat-val"' + CE + '>' + modTxt + '</div><div class="stat-mod"' + CE + '>' + d.stats[s[0]] + '</div></div>';
    }
    ROW1.forEach(function (s) { statCells += statCell(s); });
    let statCells2 = "";
    ROW2.forEach(function (s) { statCells2 += statCell(s); });
    // v9.8: акцент = стихия зверя (те же CSS-переменные, что у листа NPC)
    const styleVars = "--accent: " + d.elDef.col + "; --accent-glow: " + d.elDef.glow +
      "; --accent-bg: " + d.elDef.bg + "; --accent-text: " + d.elDef.text +
      "; --rarity-color: " + d.elDef.col + "; --rarity-glow: " + d.elDef.glow +
      "; --rarity-bg: " + d.elDef.bg + "; --rarity-text-color: " + d.elDef.text +
      "; --card-bg-gradient: linear-gradient(135deg, #ffffff 75%, " + d.elDef.bg + " 100%);";
    // «Имя (Пассивная, 20 Стихии): эффект» → имя цветом пути, как у NPC
    function abFmt(a) {
      const m = /^(.{2,80}?)\s*:\s*([\s\S]*)$/.exec(String(a));
      return m ? '<span class="npc2-ab-name">' + m[1] + '</span>: ' + m[2] : String(a);
    }
    let abBlocks = "";
    d.attacks.forEach(function (a) {
      abBlocks += '<div class="npc2-ab">' + String(a).replace(/<strong>([\s\S]*?)<\/strong>/, '<span class="npc2-ab-name">$1</span>') + '</div>';
    });
    let elBlocks = "";
    d.abilities.forEach(function (a) { elBlocks += '<div class="npc2-ab">' + abFmt(a) + '</div>'; });
    let skillPills = "";
    // v9.9: навыки зверя — с бонусом и ступенью, как у NPC (Обученный/Опытный/Эксперт)
    // v10.1: боевой навык (Драка) помечается «→ в атаке», ровно как в карточке NPC
    const skDeg = function (b) { return b >= 15 ? "Эксперт" : (b >= 10 ? "Опытный" : "Обученный"); };
    d.skills.forEach(function (s) {
      const nm = (typeof s === "string") ? s : s.name;
      const bn = (typeof s === "string") ? 5 : (s.bonus || 5);
      const used = (nm === "Драка") ? ' <span class="npc2-used">→ в атаке</span>' : "";
      skillPills += '<span class="npc2-pill"' + CE + '>' + nm + ' <b>+' + bn + '</b> <span class="npc2-deg">' + skDeg(bn) + '</span>' + used + '</span>';
    });

    return '' +
      '<div class="zcard npccard npc2" style="' + styleVars + '">' +
        '<div class="npc2-badge">🐾 Стихийный зверь • Уровень ' + d.levelVal + '</div>' +
        '<div class="npc2-name"' + CE + '>' + d.beastName + '</div>' +
        '<div class="npc2-sub">Редкость: ' + d.rarity + ' (очки уровня ' + d.rarityCoeff + ') • Стихия: ' + d.selectedElement +
          ' (' + String(d.fit).toLowerCase() + ') • Размер: ' + d.beastSize + ' (база ' + d.beastBase + ')</div>' +
        '<div class="npc2-div"></div>' +
        // v9.9: раскладка листа NPC — vitals первой строкой, статы 5+5, пулы ячейками
        '<div class="vitals">' +
          '<div class="vital"><span class="v-label">❤️ Хиты</span><span class="v-val"' + CE + '>' + d.hp + '</span></div>' +
          '<div class="vital"><span class="v-label">🛡️ ПЗ</span><span class="v-val"' + CE + '>' + d.pz + '</span></div>' +
          '<div class="vital"><span class="v-label">🚶 Скорость</span><span class="v-val"' + CE + '>' + d.speed + ' м/с</span></div>' +
          '<div class="vital"><span class="v-label">⚡ Инициатива</span><span class="v-val"' + CE + '>' + (d.initMod >= 0 ? "+" : "") + d.initMod + '</span></div>' +
          // v10.0: пассивное восприятие — ячейкой в первой строке, как на листе NPC
          '<div class="vital"><span class="v-label">👁 Пассивное восприятие</span><span class="v-val"' + CE + '>' + d.passivePerc + '</span></div>' +
        '</div>' +
        '<div class="statgrid">' + statCells + '</div>' +
        '<div class="statgrid" style="margin-bottom:0">' + statCells2 + '</div>' +
        '<div class="pool-grid">' +
          poolCellHtml('Пункты выносливости', d.stats.E) +
          poolCellHtml('Пункты стихии', d.styxPool) +
        '</div>' +
        '<div class="npc2-line"' + CE + '>🗡 Атака: +' + d.attackMod + ' (' + d.attackDetail + ') • Урон: ' + d.beastDamage + '</div>' +
        // v10.1: навыки — пилюлями сразу ПОД строкой атаки, как на листе NPC
        '<div class="npc2-skills">' + skillPills + '</div>' +
        '<div class="section-title">⚔ Атаки</div>' + abBlocks +
        '<div class="section-title">✨ Способности стихии</div>' + elBlocks +
        // v10.0: вехи 25/50/100 — блок пороговых способностей, как у NPC
        (d.milestones.length > 0
          ? '<div class="section-title">◈ Вехи (пороги 25/50/100)</div>' + d.milestones.map(function (m) {
              return '<div class="npc2-ab thr-ab">◈ Веха ' + m.threshold + ' ур. — ' + abFmt(m.text) + '</div>';
            }).join("")
          : "") +
        '<div class="npc2-xp"' + CE + '>💎 Опыт за зверя: ' + d.orPoints + ' ОР</div>' +
        '<div class="npc2-btns"><button class="ic-col npc2-dl-btn" type="button" title="В коллекцию">★</button><button class="npc2-btn npc2-dl ic-png" type="button">📷 Скачать PNG</button></div>' +
      '</div>';
  }

  // ---------- UI ----------
  if (typeof document !== "undefined" && document.getElementById) {
    const elLevel = document.getElementById("bLvl");
    const elElement = document.getElementById("bEl");
    const elRarity = document.getElementById("bRar");
    const elBeast = document.getElementById("bBeast");
    const elCard = document.getElementById("beastCardSlot");
    const elStatus = document.getElementById("beastStatus");
    const btnGo = document.getElementById("btnBeastGo");
    const btnReroll = document.getElementById("btnBeastReroll");
    const btnPng = document.getElementById("btnBeastPng");

    // выпадающий список стихий: Случайная + 24
    if (elElement && typeof globalThis.BEAST_ELEMENTS_KEYS !== "undefined") {
      globalThis.BEAST_ELEMENTS_KEYS.forEach(function (e) {
        const o = document.createElement("option");
        o.value = e; o.textContent = e;
        elElement.appendChild(o);
      });
    }

    function readForm() {
      return {
        level: elLevel.value,
        rarity: elRarity.value,
        element: elElement.value,
        beast: elBeast.value
      };
    }

    function generate() {
      // v10.2: генерация с сидом из шапки (пусто = честный случайный ролл)
      const d = WITH_SEED(SEED_CURRENT(), function () { return rollBeastWeb(readForm()); });
      elCard.innerHTML = renderBeastCard(d);
      elCard.dataset.bname = "Зверь_" + d.beastName.replace(/["'«»]/g, "");
      elStatus.textContent = d.beastNotFound
        ? "Зверь «" + elBeast.value.trim() + "» не найден в «Видах Животных» — выпал случайный."
        : "";
      elCard.hidden = false;
      btnPng.hidden = false;
      elCard.scrollIntoView({ behavior: "smooth", block: "start" });
      return d;
    }

    btnGo.addEventListener("click", generate);
    btnReroll.addEventListener("click", function () { elBeast.value = ""; generate(); });
    elBeast.addEventListener("keydown", function (e) { if (e.key === "Enter") generate(); });

    btnPng.addEventListener("click", function () {
      if (typeof window.html2canvas === "undefined") {
        elStatus.textContent = "Библиотека PNG ещё не загрузилась — проверь интернет и обнови страницу.";
        return;
      }
      const cardEl = elCard.querySelector(".zcard");
      if (!cardEl) return;
      btnPng.disabled = true;
      const old = btnPng.textContent;
      btnPng.textContent = "Готовим PNG…";
      window.html2canvas(cardEl, {ignoreElements: function (el) { return el && el.tagName === "BUTTON"; },  backgroundColor: null, scale: 2, // v9.5: кнопка сохранения не попадает в PNG — удаляем её в клоне карточки
        onclone: function (doc) { var b5 = doc.querySelectorAll("button"); for (var i5 = 0; i5 < b5.length; i5++) { if (b5[i5].parentNode) b5[i5].parentNode.removeChild(b5[i5]); } } }).then(function (canvas) {
        const link = document.createElement("a");
        link.download = (elCard.dataset.bname || "зверь") + ".png";
        link.href = canvas.toDataURL("image/png");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }).finally(function () {
        btnPng.disabled = false;
        btnPng.textContent = old;
      });
    });
  }

  globalThis.BEAST_ROLL_WEB = rollBeastWeb;
  globalThis.BEAST_RENDER_CARD = renderBeastCard;
  // v10.4: мир берёт виды зверей из этой таблицы — тогда «🎲 Призвать» в
  // карточке локации выдаёт именно тот вид, что написан в строке обитателя
  globalThis.BEAST_SPECIES_ROWS = SPECIES_ROWS;
})();