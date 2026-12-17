// npc-core4.js — дословные вырезки из монолита v8.62 (Код_gs_исправленный.txt):
// полный генератор NPC — pickNPCFallbackBase, pickNPCDbBase, isRangedWeapon, applyWeaponBonus, rollRarityByLevel, rollRandomRarity (монолит 7237–7346 дословно).
// Листовое UI (панель «Генератор NPC», сундуки, карточки HtmlService) вырезано;
// чтение листов в вебе выполняет npc-web.js (моки листов над сидами).

// ═══ монолит v8.62, строки 7237–7346 ═══
function pickNPCFallbackBase(npcPath, typeFilter, slotFilter, typeExclude, excludeNames) {
  let pool = NPC_FALLBACK_BASES.filter(function(b) {
    if (b[3] !== npcPath) return false;
    if (typeFilter && b[4] !== typeFilter) return false;
    if (typeExclude && typeExclude.length > 0 && typeExclude.indexOf(b[4]) !== -1) return false;
    if (slotFilter && b[2] !== slotFilter && !slotMatches(b[2], slotFilter)) return false;
    return true;
  });
  if (excludeNames && excludeNames.length > 0) {
    const fresh = pool.filter(function(b) { return excludeNames.indexOf(String(b[0]).toLowerCase()) === -1; });
    if (fresh.length > 0) pool = fresh;
  }
  if (pool.length === 0) return null;
  const b = pool[Math.floor(Math.random() * pool.length)];
  return {
    id: "встроенный", name: b[0], gender: b[1], type: b[4], slot: b[2], path: b[3],
    desc: b[6], stat: b[5], stat2: "", mechanicType: "", baseVal: b[7], universalProp: ""
  };
}

// v7.2: выбор основы из «Справочника» вынесен отдельной функцией — rollNPCItem
// теперь пробует Справочник, а при пустом результате берёт встроенный фолбэк.
function pickNPCDbBase(dbSheet, npcPath, typeFilter, slotFilter, typeExclude, excludeNames) {
  const itemsData = dbSheet.getRange(2, 1, dbSheet.getLastRow() - 1, 12).getValues().filter(function(r) { return r[1] !== "" && !itForbiddenName(r[1]); }); // v8.40: «Стимулятор восприятия» — мимо
  if (itemsData.length === 0) return null;

  let pool = itemsData.filter(function(r) {
    const p = r[5] ? r[5].toString().trim().toLowerCase() : "";
    return p === "" || p.indexOf("универсаль") === 0 || p === npcPath.toLowerCase();
  });
  if (pool.length === 0) return null;

  if (slotFilter) {
    const bySlot = pool.filter(function(r) { return slotMatches(r[4], slotFilter); });
    if (bySlot.length === 0) return null;
    pool = bySlot;
  }
  if (typeFilter) {
    const typed = pool.filter(function(r) { return r[3] && r[3].toString().trim() === typeFilter; });
    if (typed.length === 0) return null;
    pool = typed;
  }
  // Исключение типов (v6: рюкзак без оружия/брони)
  if (typeExclude && typeExclude.length > 0) {
    const kept = pool.filter(function(r) {
      const t = r[3] ? r[3].toString().trim() : "";
      return typeExclude.indexOf(t) === -1;
    });
    if (kept.length === 0) return null;
    pool = kept;
  }
  // v7.2: мягкий антидубликат — перескипать уже выданные базы, если есть чем
  if (excludeNames && excludeNames.length > 0) {
    const fresh = pool.filter(function(r) { return excludeNames.indexOf(String(r[1]).toLowerCase()) === -1; });
    if (fresh.length > 0) pool = fresh;
  }

  const bpRaw = pool[Math.floor(Math.random() * pool.length)];
  return {
    id: bpRaw[0], name: bpRaw[1], gender: bpRaw[2], type: bpRaw[3], slot: bpRaw[4],
    path: bpRaw[5], desc: bpRaw[6], stat: bpRaw[7], stat2: bpRaw[8],
    mechanicType: bpRaw[9], baseVal: bpRaw[10], universalProp: bpRaw[11]
  };
}


function isRangedWeapon(item) {
  const text = ((item.name || "") + " " + (item.slot || "") + " " + (item.description || "")).toLowerCase();
  const rangedKeywords = ["пистолет", "винтовк", "дробовик", "автомат", "пулемет", "ружь", "лук", "арбалет", "снайпер", "пневмат", "аркебуз", "мушкет", "рогатк", "метательн", "огнестрел", "револьвер", "излучател", "эмиттер", "пушк", "гранатомёт", "гранатомет"];
  return rangedKeywords.some(function(k) { return text.indexOf(k) !== -1; });
}

function applyWeaponBonus(dmgStr, b) {
  if (!b) return dmgStr;
  const modRegex = /([+-])\s*(\d+)/;
  const match = dmgStr.match(modRegex);
  if (match) {
    const baseVal = match[1] === "+" ? parseInt(match[2], 10) : -parseInt(match[2], 10);
    const newVal = baseVal + b;
    if (newVal === 0) return dmgStr.replace(modRegex, "");
    return dmgStr.replace(modRegex, (newVal > 0 ? "+ " : "- ") + Math.abs(newVal));
  }
  if (b < 0) return dmgStr;
  const diceRegex = /(\d+к\d+|\d+)/;
  const diceMatch = dmgStr.match(diceRegex);
  if (diceMatch) return dmgStr.replace(diceMatch[0], diceMatch[0] + " + " + b);
  return dmgStr + " + " + b;
}

function rollRarityByLevel(level) {
  const r = Math.random() * 100;
  if (level >= 76) { if (r < 20) return "Уникальная"; if (r < 60) return "Легендарная"; return "Эпическая"; }
  if (level >= 51) { if (r < 4) return "Уникальная"; if (r < 24) return "Легендарная"; if (r < 64) return "Эпическая"; return "Редкая"; }
  if (level >= 26) { if (r < 0.5) return "Уникальная"; if (r < 5) return "Легендарная"; if (r < 25) return "Эпическая"; if (r < 65) return "Редкая"; return "Необычная"; }
  if (level >= 11) { if (r < 2) return "Эпическая"; if (r < 15) return "Редкая"; if (r < 50) return "Необычная"; return "Обычная"; }
  if (r < 7) return "Редкая";
  if (r < 30) return "Необычная";
  return "Обычная";
}

function rollRandomRarity() {
  const r = Math.random() * 100;
  if (r < 0.1) return "Уникальная";
  if (r < 0.3) return "Легендарная";
  if (r < 2.0) return "Эпическая";
  if (r < 7.0) return "Редкая";
  if (r < 25.0) return "Необычная";
  return "Обычная";
}

