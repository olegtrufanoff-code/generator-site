// art-core4.js — дословные вырезки из монолита v8.62 (Код_gs_исправленный.txt):
// генератор артефактов _pickBase, _rollArtifactCore, _rollArtifact, ART_PATH_META, ART_ABILITY_RARITY_ORDER, _themeScoreText, ART_THEME_GROUPS, _synHitKeys, _themeScoreTextExt, _synFreqMap, _synAllFrequent, _synPickItem, ART_OPPOSE_THEMES, _themeConflicts (монолит 15898–16450 дословно).
// Листовое UI (SpreadsheetApp, панель, сундук) вырезано; чтение листов
// «Справочник»/«Умения»/«Технологии»/«ДНК»/«Синергия» в вебе выполняет art-web.js.

// ═══ монолит v8.62, строки 15898–16450 ═══
function _pickBase(path, slot, abilityText, detected, abilityName) {
  var all = _getArtifactBases();              // v8.8: встроенные + строки «Справочника»
  var cands = [];
  for (var i = 0; i < all.length; i++) {
    if (all[i].path === path) cands.push(all[i]);
  }
  if (!cands.length) cands = all.slice();

  var relaxed = false;
  if (slot) {
    var withSlot = [];
    for (var j = 0; j < cands.length; j++) {
      if (cands[j].slot === slot) withSlot.push(cands[j]);
    }
    if (withSlot.length) cands = withSlot;
    else relaxed = true;                          // у пути нет такого слота — игнорируем выбор
  }
  // v8.18: «НЕПОДХОДЯЩЕЕ СОЧЕТАНИЕ» — в слоте «Руки (Оружие)» база обязана
  // распознаваться как ОРУЖИЕ по названию (профиль ART_WEAPON_CANON).
  // Мутации/симбиозы без оружия в названии («Доминантные Котги мутанта»…)
  // больше не получают слот-оружие и строку урона; нет оружия по названию —
  // работаем как раньше.
  if (_isWeaponSlot(slot)) {
    var wpnOnly = [];
    for (var wi = 0; wi < cands.length; wi++) {
      if (_weaponProfile(cands[wi].name)) wpnOnly.push(cands[wi]);
    }
    if (wpnOnly.length) cands = wpnOnly;
  }

  var best = null, bestScore = -1;
  for (var k = 0; k < cands.length; k++) {
    var b = cands[k];
    var score = 0;
    var hay = (b.name + " " + b.desc).toLowerCase();
    for (var t = 0; t < b.themes.length; t++) {
      if (abilityText.indexOf(b.themes[t]) !== -1) score += 2;
    }
    if (abilityName) {
      var anLow = abilityName.toLowerCase();
      for (var t2 = 0; t2 < b.themes.length; t2++) {
        if (anLow.indexOf(b.themes[t2]) !== -1) score += 3;
      }
    }
    if (b.region && detected && detected.zone === b.region) score += 3 + (detected.score || 0);
    else if (b.region && detected && detected.zone) score -= 1;
    if (score > bestScore) { bestScore = score; best = b; }
  }
  best = best || cands[0] || all[0];
  if (best) best._slotRelaxed = relaxed;
  return best;
}

// ═══ v9.5: minRar — правило v7.16 из предметов («редкость обычная, а винтовка
// сильная»): для слота «Руки (Оружие)» финальная редкость пары не опускается
// ниже minRar профиля оружия; способность перебирается под новый тир — пара
// остаётся синхронной. Роли: «Обычная»=0 «Необычная»=1 «Редкая»=2 «Эпическая»=3
// «Легендарная»=4 «Уникальная»=5.
var ART_RARITY_ORDER = ["Обычная", "Необычная", "Редкая", "Эпическая", "Легендарная", "Уникальная"];
function _artRarIdx(name) {
  var s = String(name || "").split(" (")[0].trim().toLowerCase();
  for (var i = 0; i < ART_RARITY_ORDER.length; i++) {
    if (ART_RARITY_ORDER[i].toLowerCase() === s) return i;
  }
  return 0;
}

function _rollArtifact(reqRarity, reqPath, reqSlot) {
  var inputs = _resolveGenerationInputs(reqRarity, reqPath, reqSlot);

  // ШАГ 1: способность
  var ability = _pickAbilityForArtifact(inputs.path, inputs.rarity, [], inputs.rarityPinned === true);

  // ШАГ 1.5 (v8.16): синергия
  var forcedBase = null;
  try {
    var synPre = ability.found ? _synergyForAbility(ability.name, inputs.path) : "";
    if (synPre) forcedBase = _findBaseByName(synPre, inputs.path);
  } catch (eSynPre) { forcedBase = null; }

  // ШАГ 2: база
  var art = _rollArtifactCore(inputs, ability, forcedBase);
  if (art.abilitySwap) ability = art.abilitySwap;
  if (!ability.found) {
    ability.effect = art.effect;
    ability.panelLine = art.effectLabel;
    ability.chestLine = art.effectLabel + ": " + art.effect;
  }
  art.ability = ability;

  // СИНЕРГИЯ на карточке/в сундуке — финальной способности (v8.16)
  try {
    var synFinal = ability.found ? _synergyForAbility(ability.name, art.path) : "";
    if (synFinal) art.synergyItem = synFinal;
    else if (art.synergyForced) art.synergyItem = forcedBase ? forcedBase.name : "";
  } catch (eSynFin) {}

  return art;
}

// ═══ монолит v8.62, строки 16020–16450: _rollArtifactCore ═══
function _rollArtifactCore(inputs, ability, forcedBase) {
  var path = inputs.path, slot = inputs.slot, rarity = inputs.rarity;
  var abilityText = (ability.explanation + " " + ability.effect).toLowerCase();
  var detected = _detectRegion(abilityText, ability.name);

  var base = forcedBase;
  if (!base) {
    base = _pickBase(path, slot, abilityText, detected, ability.name);
    if (slot && base.slot !== slot && !_isWeaponSlot(slot)) {
      var alt = _pickBase(path, slot, abilityText, detected, ability.name);
      if (alt && alt.slot === slot) base = alt;
    }
  }
  if (base && base._slotRelaxed) {
    inputs.slot = base.slot;          // у пути нет слота из запроса — работаем со слотом базы
    inputs.slotRelaxed = true;
  }

  var isWeapon = false, wpn = null;
  if (inputs.slot && _isWeaponSlot(inputs.slot)) {
    wpn = _weaponProfile(base.name);
    isWeapon = !!wpn;
  }

  // v9.5: minRar — сильное оружие не бывает Обычным (правило предметов v7.16).
  // Финальная редкость = max(запрошенная, minRar профиля); при повышении тира
  // способность перебирается под новый тир — пара остаётся синхронной.
  var finalRarity = rarity;
  if (isWeapon && wpn && typeof wpn.minRar === "string" && wpn.minRar) {
    var wantIdx = _artRarIdx(rarity);
    var minIdx = _artRarIdx(wpn.minRar);
    if (minIdx > wantIdx) {
      finalRarity = ART_RARITY_ORDER[minIdx];
      var upAbility = _pickAbilityForArtifact(path, finalRarity, [], true);
      if (upAbility && upAbility.found) ability = upAbility;
      abilityText = (ability.explanation + " " + ability.effect).toLowerCase();
      detected = _detectRegion(abilityText, ability.name);
    }
  }

  var rarityText = finalRarity + (inputs.rarityPinned ? "" : " (пара: способность + предмет)");

  // название: префикс пути по тиру (род форме) + база; дубли первого слова отфильтрован
  var prefix = _pickPrefix(path, _artRarIdx(finalRarity));
  var name = base.name;
  if (prefix) {
    var firstBase = String(base.name).split(/\s+/)[0].toLowerCase();
    var firstPref = String(prefix).split(/\s+/)[0].toLowerCase();
    if (firstBase !== firstPref) name = prefix + " " + base.name;
  }

  // описание: форма по зоне + атмосфера + привязка к способности
  var desc = _artifactDescription(base, finalRarity, ability, detected);

  // характеристики: стат по зоне тела из пулов артефактов
  var stat = _artifactStatBonus(base, detected);
  var characteristics = stat.text;

  var damage = "", weaponStats = "";
  if (isWeapon && wpn) {
    damage = wpn.dmg;
    weaponStats = wpn.stats;
  }

  var effectLabel = ability.found ? (ability.title || "Вложенная способность") : "Встроенный эффект";
  var effect = ability.found ? ability.effect : _builtinEffectFor(base);

  return {
    name: name, baseName: base.name, themes: base.themes, region: base.region,
    path: path, slot: inputs.slot, slotRelaxed: inputs.slotRelaxed === true,
    rarity: finalRarity, rarityText: rarityText,
    description: desc, effectLabel: effectLabel, effect: effect,
    characteristics: characteristics, damage: damage, weaponStats: weaponStats,
    isWeapon: isWeapon, hands: (isWeapon && wpn && wpn.hands) || 1,
    synergyForced: !!forcedBase,
    abilitySwap: ability !== inputs.ability ? ability : null,
    ability: ability
  };
}

// ═══ ART_PATH_META + ART_ABILITY_RARITY_ORDER (монолит дословно) ═══
var ART_PATH_META = {
  "Магический": {
    label: "Магический путь",
    sheet: "Умения",
    resource: "Дух"
  },
  "Технологический": {
    label: "Технологический путь",
    sheet: "Технологии",
    resource: "Энергия"
  },
  "Генетический": {
    label: "Генетический путь",
    sheet: "ДНК",
    resource: "Биоэнергия"
  }
};

var ART_ABILITY_RARITY_ORDER = ["Обычная", "Необычная", "Редкая", "Эпическая", "Легендарная", "Уникальная"];

// ═══ _themeScoreText + ART_THEME_GROUPS (монолит дословно) ═══
function _themeScoreText(text, themes) {
  var t = String(text || "").toLowerCase();
  var score = 0;
  for (var i = 0; i < themes.length; i++) {
    if (t.indexOf(themes[i]) !== -1) score++;
  }
  return score;
}

var ART_THEME_GROUPS = {
  "глаза": ["глаз", "зрен", "взор", "виден", "видит", "зряч"],
  "слюна": ["слюн", "слю", "кислот", "плев"],
  "прыжок": ["прыж", "бег", "рывок"],
  "броня": ["брон", "защит", "щит", "панцир"],
  "огонь": ["огн", "плам", "жар", "горящ", "пожар"],
  "холод": ["холод", "мороз", "лед", "замерз", "стыл"],
  "молния": ["молни", "электр", "разряд", "ток"],
  "звук": ["звук", "гром", "эхо", "крик", "вой"],
  "яд": ["яд", "токсин", "отрав"],
  "кровь": ["кров", "жил", "артер"],
  "кость": ["кост", "хрящ"],
  "мышцы": ["мыш", "силов", "мощь"],
  "сны": ["сон", "снов", "кошмар", "дремот"],
  "страх": ["страх", "ужас", "паник", "трепет"],
  "лианы": ["лиан", "лоз", "плет", "стебл", "семен", "рост"],
  "невидимость": ["невид", "скрыт", "маскиров", "хамелеон", "слива"],
  "подземелье": ["подзем", "пещер", "тоннел", "грот"],
  "машины": ["машин", "механ", "двигател", "мотор", "турбин", "шестерн"],
  "программы": ["программ", "код", "алгоритм", "вычисл", "калькуляц"],
  "сигнал": ["сигнал", "радио", "частот", "передач", "связь"]
};

// ═══ _synHitKeys, _themeScoreTextExt, _synFreqMap, _synAllFrequent, _synPickItem (v8.37 дословно) ═══
function _synHitKeys(name) {
  var s = String(name || "").toLowerCase();
  var keys = [];
  for (var g in ART_THEME_GROUPS) {
    var stems = ART_THEME_GROUPS[g];
    for (var i = 0; i < stems.length; i++) {
      if (s.indexOf(stems[i]) !== -1) { keys.push(g); break; }
    }
  }
  if (!keys.length) {
    var tokens = s.split(/[^a-zа-яё0-9]+/).filter(function (t) { return t.length >= 4; });
    keys = tokens;
  }
  return keys;
}

function _themeScoreTextExt(text, themes) {
  var t = String(text || "").toLowerCase();
  var score = 0;
  for (var i = 0; i < themes.length; i++) {
    if (t.indexOf(themes[i]) !== -1) score += 2;
  }
  return score;
}

function _synFreqMap(rows) {
  var freq = {};
  (rows || []).forEach(function (r) {
    var keys = _synHitKeys(r.name);
    keys.forEach(function (k) { freq[k] = (freq[k] || 0) + 1; });
  });
  return freq;
}

function _synAllFrequent(freq, threshold) {
  var out = [];
  for (var k in freq) if (freq[k] >= threshold) out.push(k);
  return out;
}

function _synPickItem(keys, path) {
  var bases = _getArtifactBases();
  var best = null, bestScore = -1;
  for (var i = 0; i < bases.length; i++) {
    var b = bases[i];
    if (path && b.path !== path) continue;
    var score = 0;
    for (var k = 0; k < keys.length; k++) {
      if (b.themes.indexOf(keys[k]) !== -1) score += 3;
      if (String(b.name).toLowerCase().indexOf(keys[k]) !== -1) score += 2;
      if (_themeScoreTextExt(b.desc, [keys[k]]) > 0) score++;
    }
    if (score > bestScore) { bestScore = score; best = b; }
  }
  return best ? best.name : "";
}

// ═══ ART_OPPOSE_THEMES + _themeConflicts (v8.9 дословно) ═══
var ART_OPPOSE_THEMES = {
  "огонь": ["холод", "лед", "мороз"],
  "холод": ["огонь", "плам", "жар"],
  "свет": ["тьма", "мгла", "темн"],
  "тьма": ["свет", "луч", "сиян"]
};

function _themeConflicts(abilityText, base) {
  var t = String(abilityText || "").toLowerCase();
  var conflicts = 0;
  for (var g in ART_OPPOSE_THEMES) {
    var stems = ART_OPPOSE_THEMES[g];
    var hasG = false, hasOpp = false;
    for (var i = 0; i < stems.length; i++) {
      if (t.indexOf(stems[i]) !== -1) hasG = true;
      if (base.themes.indexOf(stems[i]) !== -1) hasOpp = true;
    }
    if (hasG && hasOpp) conflicts++;
  }
  return conflicts;
}
