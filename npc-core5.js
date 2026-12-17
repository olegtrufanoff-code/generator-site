// npc-core5.js — дословные вырезки из монолита v8.62 (Код_gs_исправленный.txt):
// полный генератор NPC — rollNPCItem, npcFindBaseByName, npcBuildItemFromBase (монолит 19671–19927 дословно).
// Листовое UI (панель «Генератор NPC», сундуки, карточки HtmlService) вырезано;
// чтение листов в вебе выполняет npc-web.js (моки листов над сидами).

// ═══ монолит v8.62, строки 19671–19927 ═══
function rollNPCItem(raritySetting, npcPath, typeFilter, level, slotFilter, typeExclude, excludeNames) {
  try {
    let bp = null;
    try {
      const ss0 = SpreadsheetApp.getActiveSpreadsheet();
      const dbSheet0 = ss0.getSheetByName("Справочник");
      if (dbSheet0 && dbSheet0.getLastRow() >= 2) {
        bp = pickNPCDbBase(dbSheet0, npcPath, typeFilter, slotFilter, typeExclude, excludeNames);
      }
    } catch (eDb) { /* Справочника нет — фолбэк */ }
    // v7.2: встроенный фолбэк — место экипировки не остаётся пустым никогда
    if (!bp) bp = pickNPCFallbackBase(npcPath, typeFilter, slotFilter, typeExclude, excludeNames);
    if (!bp) return null;
    // v8.33: сборка предмета вынесена в npcBuildItemFromBase — тот же код собирает
    // и РУЧНЫЕ принадлежности (B23): имя найдено → база → предмет
    return npcBuildItemFromBase(bp, raritySetting, npcPath, level);
  } catch (e) { return null; }
}

// v8.33: база по ИМЕНИ для ручных принадлежностей (B23): «Справочник» (колонка B),
// приоритет у предметов своего пути/универсальных; затем встроенный пул
// NPC_FALLBACK_BASES. Совпадения: точное имя, затем вхождение (запрос 4+ символов).
function npcFindBaseByName(dbSheet, nameArg, npcPath) {
  const want = String(nameArg || "").toLowerCase().replace(/[«»"]/g, "").replace(/\s+/g, " ").trim();
  if (!want) return null;
  if (itForbiddenName(want)) return null; // v8.40: запрещённые («Стимулятор восприятия») не выдаются и вручную
  const norm = function(s) { return String(s || "").toLowerCase().replace(/[«»"]/g, "").replace(/\s+/g, " ").trim(); };
  const toBp = function(r) {
    return { id: r[0], name: r[1], gender: r[2], type: r[3], slot: r[4], path: r[5], desc: r[6],
             stat: r[7], stat2: r[8], mechanicType: r[9], baseVal: r[10], universalProp: r[11] };
  };
  if (dbSheet && dbSheet.getLastRow() >= 2) {
    try {
      const rows = dbSheet.getRange(2, 1, dbSheet.getLastRow() - 1, 12).getValues().filter(function(r) { return r[1] !== ""; });
      const pathOk = function(r) {
        const p = r[5] ? String(r[5]).trim().toLowerCase() : "";
        return p === "" || p.indexOf("универсаль") === 0 || p === String(npcPath || "").toLowerCase();
      };
      let hit = rows.filter(function(r) { return norm(r[1]) === want && pathOk(r); })[0]
             || rows.filter(function(r) { return norm(r[1]) === want; })[0] || null;
      if (!hit && want.length >= 4) {
        hit = rows.filter(function(r) { return norm(r[1]).indexOf(want) !== -1 && pathOk(r); })[0]
           || rows.filter(function(r) { return norm(r[1]).indexOf(want) !== -1; })[0] || null;
      }
      if (hit) return toBp(hit);
    } catch (eDb3) { /* читаем встроенный пул */ }
  }
  const fbExact = NPC_FALLBACK_BASES.filter(function(b) { return norm(b[0]) === want; });
  const fbHit = fbExact[0]
    || (want.length >= 4 ? NPC_FALLBACK_BASES.filter(function(b) { return norm(b[0]).indexOf(want) !== -1; })[0] : null);
  if (fbHit) {
    return { id: "встроенный", name: fbHit[0], gender: fbHit[1], type: fbHit[4], slot: fbHit[2], path: fbHit[3],
             desc: fbHit[6], stat: fbHit[5], stat2: "", mechanicType: "", baseVal: fbHit[7], universalProp: "" };
  }
  return null;
}

// v8.33: сборка предмета NPC из КОНКРЕТНОЙ базы (тело бывшего rollNPCItem после
// выбора базы). Редкость, префиксы, статы и урон — ровно как при случайном ролле.
// bp — {id, name, gender, type, slot, path, desc, stat, stat2, mechanicType, baseVal, universalProp}
function npcBuildItemFromBase(bp, raritySetting, npcPath, level) {
  try {
    if (!bp) return null;
    let dbSheet = null;
    try { dbSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Справочник"); } catch (eDb2) { dbSheet = null; }

    // v8.24: механика расходника — СНАЧАЛА по имени («Стимулятор силы» бьёт
    // в Силу, «Магазин патронов» — в патроны); колонка «Тип_Механики» — запасная
    if (bp.type === "Расходник") {
      var _nmMech = itConsumableMechanicFromName(bp.name);
      if (_nmMech) bp.mechanicType = _nmMech;
    }

    const rarity = resolveItemRarity(raritySetting, level || 1);
    const rarityIndex = NPC_RARITY_NAMES.indexOf(rarity);

    let statVal = 0, maxVal = 0; // v8.43: maxVal ×2 — сила расходников в описаниях (эффекты печатает itConsumableEffect)
    if (rarity === "Обычная")        { statVal = Math.floor(Math.random() * 10) + 1;  maxVal = 20; }
    else if (rarity === "Необычная")   { statVal = Math.floor(Math.random() * 5) + 11;  maxVal = 30; }
    else if (rarity === "Редкая")      { statVal = Math.floor(Math.random() * 10) + 16; maxVal = 50; }
    else if (rarity === "Эпическая")   { statVal = Math.floor(Math.random() * 25) + 26; maxVal = 100; }
    else if (rarity === "Легендарная") { statVal = Math.floor(Math.random() * 25) + 51; maxVal = 150; }
    else                               { statVal = Math.floor(Math.random() * 25) + 76; maxVal = 200; }

    const path = npcPath;
    const resourceGenitive = path === "Магический" ? "Духа" : (path === "Технологический" ? "Энергии" : "Биоэнергии");

    let prefixesData = [];
    try { prefixesData = dbSheet.getRange(2, 14, dbSheet.getLastRow() - 1, 6).getValues().filter(function(r) { return r[0] !== ""; }); } catch (e) {}
    let finalName = bp.name;
    if (prefixesData.length > 0) {
      let allowedTiers = [];
      if (rarity === "Обычная") allowedTiers = [1];
      else if (rarity === "Необычная") allowedTiers = [1, 2];
      else if (rarity === "Редкая") allowedTiers = [2];
      else if (rarity === "Эпическая") allowedTiers = [2, 3];
      else allowedTiers = [3];
      const pathPrefixes = prefixesData.filter(function(p) { return p[0] === path && allowedTiers.indexOf(parseInt(p[1], 10)) !== -1; });
      const finalPrefixList = pathPrefixes.length > 0 ? pathPrefixes : prefixesData.filter(function(p) { return p[0] === path; });
      if (finalPrefixList.length > 0) {
        const row = finalPrefixList[Math.floor(Math.random() * finalPrefixList.length)];
        let genderCol = 2;
        if (bp.gender === "ж") genderCol = 3;
        else if (bp.gender === "с") genderCol = 4;
        else if (bp.gender === "мн") genderCol = 5;
        const prefix = row[genderCol];
        if (prefix) finalName = prefix + " " + bp.name;
      }
    }

    // v8.50: Харизма/Мудрость не существуют в системе — предметы не могут
    // иметь их как характеристику (правило хозяина v8.19, п.2 запроса v8.50)
    if (bp.stat === "Харизма" || bp.stat === "Мудрость") bp.stat = "";
    let secondStatName = "";
    if (rarityIndex > 0 && bp.stat && bp.stat !== "—" && bp.stat !== "") {
      const pathStatsPool = {
        "Магический": ["Интеллект", "Дух", "Восприятие", "Живучесть", "Стойкость", "Выносливость", "Ловкость"],
        "Технологический": ["Сила", "Ловкость", "Стойкость", "Интеллект", "Энергия", "Выносливость", "Восприятие", "Живучесть"],
        "Генетический": ["Выносливость", "Сила", "Живучесть", "Стойкость", "Биоэнергия", "Ловкость", "Восприятие"]
      };
      const statPool = pathStatsPool[path] || ["Сила", "Ловкость", "Живучесть", "Стойкость", "Выносливость", "Восприятие", "Интеллект"];
      const filtered = statPool.filter(function(s) { return s !== bp.stat; });
      if (filtered.length > 0) secondStatName = filtered[Math.floor(Math.random() * filtered.length)];
    }

    let descData = [];
    try { descData = dbSheet.getRange(2, 24, dbSheet.getLastRow() - 1, 3).getValues().filter(function(r) { return r[0] !== "" || r[1] !== "" || r[2] !== ""; }); } catch (e) {}
    const pathIndex = ["Магический", "Технологический", "Генетический"].indexOf(path);
    let atmosphereDesc = "";
    if (descData.length > 0) atmosphereDesc = descData[Math.floor(Math.random() * descData.length)][pathIndex] || "";
    let finalDescription = ((bp.desc || "") + " " + atmosphereDesc).trim();
    if (bp.id === "малое_зелье_выносливости" || bp.mechanicType === "Выносливость") {
      finalDescription = finalDescription.replace("выносливость", maxVal + " пунктов выносливости");
    } else if (bp.type === "Расходник" && bp.mechanicType === "Ресурс") {
      finalDescription = finalDescription.replace("Биоэнергию", maxVal + " пунктов Биоэнергии").replace("Энергию", maxVal + " пунктов Энергии").replace("Дух", maxVal + " пунктов Духа");
    }

    // v7.10: базовый кубик — из канонической таблицы оружия по названию
    // («1к10-1» штурмовой винтовки, «1к6-1» пистолета, «1к6» посоха…);
    // v7.15: без профиля — «дикий» кап одной костью + свойства, без приписок «Справочника»
    let damage = "—";
    let weaponStats = "";
    if (bp.type === "Оружие") {
      const prof = itWeaponProfile(bp.name) || itWeaponProfile(finalName);
      let baseStr;
      if (prof) {
        baseStr = String(prof.dmg).replace(/[dд]/gi, "к");
        if (bp.baseVal) {
          const bDice = itDiceOnly(bp.baseVal);
          if (bDice && _diceAvg(bDice) < _diceAvg(baseStr)) baseStr = bDice.replace(/[dд]/gi, "к");
        }
        if (prof.focus === true) baseStr = itFocusDmg(finalName + " " + bp.name, baseStr).replace(/[dд]/gi, "к"); // v8.43: фокусы сильнее (посох/гримуар — 1к10) — ПОСЛЕ проверки базы, иначе слабая база «Справочника» съедала апгрейд
      } else {
        baseStr = String(itCapWildDmg(bp.baseVal || "1к6", rarityIndex, bp.name + " " + (bp.desc || ""))).replace(/[dд]/gi, "к");
      }
      const weaponBonuses = [0, 1, 2, 3, 5, 6]; // v7.15: максимум +6 (как IT_RARITY_DMG_BONUS, было +8)
      damage = applyWeaponBonus(baseStr, weaponBonuses[rarityIndex]);
      // v7.13/v7.15: тип урона — стихия названия или профиль («1к6+2 • огненное»)
      const dmgTypeN = itWeaponTypeFor(finalName, bp.name, prof);
      if (dmgTypeN) damage += " • " + dmgTypeN;
      const hasDigits = /\d/.test(bp.universalProp || "");
      if (bp.universalProp && bp.universalProp !== "" && hasDigits) {
        damage += " (универсальное: " + applyWeaponBonus(String(bp.universalProp), weaponBonuses[rarityIndex]) + ")";
      }
      weaponStats = prof ? itWeaponStatsLine(prof) : itWildStatsLine(bp.name + " " + (bp.desc || "")); // v7.10/v7.15: статы под уроном на карточках NPC
      if (prof && prof.focus === true) { // v8.43: фокус-свойства по редкости
        var _frN43 = itFocusRider(rarityIndex);
        if (_frN43) weaponStats = weaponStats ? (weaponStats + " • " + _frN43) : _frN43;
      }
      // v8.43: заклинание из книги — гримуары/книги/фолианты NPC
      if (prof && prof.focus === true && /гримуар|книг|фолиант|манускрипт/i.test(finalName + " " + bp.name) &&
          finalDescription.indexOf("Заклинание из книги") === -1) {
        finalDescription = (finalDescription + " " +
          itGrimoireSpellProp(finalName + " " + (bp.desc || ""), Math.min(4, Math.max(0, rarityIndex)))).trim();
      }
      // v7.12: заряды духа посохов (по редкости, Уникальная 20–75) и
      // восстановление патронов огнестрела в день — в той же строке статов
      var resLineN = itResourceLine(prof, rarityIndex, rarity);
      if (resLineN) weaponStats = weaponStats ? (weaponStats + " • " + resLineN) : resLineN;
    }

    let armorBonus = "—";
    if (bp.type === "Броня") {
      const basePz = parseInt(bp.baseVal, 10) || 18;
      const rarityPzBonuses = [0, 1, 2, 3, 5, 8];
      armorBonus = (basePz + rarityPzBonuses[rarityIndex]) + " ПЗ";
    }

    const statDative = {
      "Сила": "Силе", "Ловкость": "Ловкости", "Живучесть": "Живучести",
      "Стойкость": "Стойкости", "Выносливость": "Выносливости",
      "Восприятие": "Восприятию", "Интеллект": "Интеллекту", "Дух": "Духу",
      "Энергия": "Энергии", "Биоэнергия": "Биоэнергии"
    };
    let characteristics = "—";
    if (bp.type !== "Оружие") {
      const hasSecondStat = (secondStatName && secondStatName !== "") || (bp.stat2 && bp.stat2 !== "—" && bp.stat2 !== "");
      const targetSecondStat = (secondStatName && secondStatName !== "") ? secondStatName : bp.stat2;
      if (bp.stat && bp.stat !== "—" && bp.stat !== "") {
        if (hasSecondStat) {
          const primaryVal = Math.max(1, Math.round(statVal * 0.65));
          const secondaryVal = Math.max(1, statVal - primaryVal);
          characteristics = "Даёт +" + primaryVal + " к " + (statDative[bp.stat] || bp.stat) + ", +" + secondaryVal + " к " + (statDative[targetSecondStat] || targetSecondStat) + ".";
        } else {
          characteristics = "Даёт +" + statVal + " к " + (statDative[bp.stat] || bp.stat) + ".";
        }
      } else if (bp.type === "Расходник") {
        // v8.43: тексты расходников NPC — из ЕДИНОЙ itConsumableEffect
        // (эффекты ×2, свитки с настоящим заклинанием, утилити по редкости,
        // грамматика «пунктов Силы» вместо «пунктов Силе»); Уникальная
        // (rarityIndex 5) ограничивается до Легендарной (150)
        characteristics = itConsumableEffect(bp.mechanicType || "", Math.min(4, Math.max(0, rarityIndex)), path,
          (finalName || bp.name) + " " + (bp.desc || ""), finalName || bp.name);
      }
    }

    // v8.40: У ЛЮБОГО предмета (кроме оружия) обязан быть ЭФФЕКТ — раньше
    // аксессуары/артефакты без «Стат» в «Справочнике» (Кольцо ускоренной
    // перезарядки, Кольцо демпфирования ударов и т.п.) и расходники с
    // незнакомой «Тип_Механики» показывали карточку вовсе без блока эффекта
    if (bp.type !== "Оружие" && (!characteristics || characteristics === "—")) {
      if (bp.type === "Расходник") {
        // v8.43: фолбэк расходника — тоже единая itConsumableEffect
        characteristics = itConsumableEffect("", Math.min(4, Math.max(0, rarityIndex)), path,
          (finalName || bp.name) + " " + (bp.desc || ""), finalName || bp.name);
      } else {
        var _stats40 = ["Сила", "Ловкость", "Стойкость", "Интеллект", "Выносливость", "Восприятие", "Живучесть"];
        var _st40 = _stats40[Math.floor(Math.random() * _stats40.length)];
        characteristics = "Даёт +" + statVal + " к " + (statDative[_st40] || _st40) + ".";
      }
    }

    const DATIVE_TO_NOM = {
      "Силе": "Сила", "Ловкости": "Ловкость", "Живучести": "Живучесть",
      "Стойкости": "Стойкость", "Выносливости": "Выносливость",
      "Восприятию": "Восприятие", "Интеллекту": "Интеллект", "Духу": "Дух",
      "Энергии": "Энергия", "Биоэнергии": "Биоэнергия"
    };
    const statBonuses = [];
    const bonusRegex = /\+\s*(\d+)\s+к\s+([А-ЯЁа-яё]+)/g;
    let m;
    while ((m = bonusRegex.exec(characteristics)) !== null) {
      statBonuses.push({ stat: DATIVE_TO_NOM[m[2]] || m[2], val: parseInt(m[1], 10) });
    }
    const armorMatch = armorBonus !== "—" ? (armorBonus.toString().match(/(\d+)/) || [0, 0]) : [0, 0];

    return {
      name: finalName, path: path, type: bp.type, slot: bp.slot || "—",
      rarity: rarity, description: finalDescription, damage: damage,
      armorBonus: armorBonus, characteristics: characteristics,
      statBonuses: statBonuses, armorValue: parseInt(armorMatch[1], 10) || 0,
      weaponStats: weaponStats, // v7.10: строка статов оружия для карточек NPC
      _baseName: bp.name // v7.2: имя базы для сквозного антидубликата usedBases
    };
  } catch (e) { return null; }
}

