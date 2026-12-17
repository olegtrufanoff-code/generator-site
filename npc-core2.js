// npc-core2.js — дословные вырезки из монолита v8.62 (Код_gs_исправленный.txt):
// полный генератор NPC — npcCanonSkillName, getNPCSkills, getCombatSkillBonus, npcRollArtifact, npcArtifactStatBonuses (монолит 4780–4936 дословно).
// Листовое UI (панель «Генератор NPC», сундуки, карточки HtmlService) вырезано;
// чтение листов в вебе выполняет npc-web.js (моки листов над сидами).

// ═══ монолит v8.62, строки 4780–4936 ═══
function npcCanonSkillName(raw) {
  const q = String(raw || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!q) return null;
  for (let i = 0; i < NPC_SKILL_LIST.length; i++) {
    if (NPC_SKILL_LIST[i].toLowerCase() === q) return NPC_SKILL_LIST[i];
  }
  return null;
}

function getNPCSkills(path, specName, level, specRarity, manualSkills) {
  var tierCap = level >= 12 ? 15 : (level >= 5 ? 10 : 5); // мастеру нужно время
  var count = npcSkillCount(level);
  var experts = Math.min(npcExpertCount(level, specRarity), count);
  var experienced = Math.min(2 + Math.floor(level / 10), count - experts);

  // 1) Приоритетные навыки. v8.34: РУЧНОЙ ВЫБОР (B22) важнее всего — выбранные
  // навыки идут ПЕРВЫМИ (получают высшие ступени: Эксперты с 12 ур. и т.д.),
  // остальное добирается случайно до обычного количества (шаг 2).
  // v8.50: manualSkills — массив {name, bonus|null}; bonus задаёт ступень вручную.
  // Без ручного выбора — старое поведение: ключевые слова специализации + путь.
  var keys = []; // {name, bonus, manual}
  if (manualSkills && manualSkills.length > 0) {
    manualSkills.forEach(function(ms) {
      const dup = keys.some(function(k) { return k.name.toLowerCase() === String(ms.name).toLowerCase(); });
      if (!dup) keys.push({ name: ms.name, bonus: (ms.bonus === undefined ? null : ms.bonus), manual: true });
    });
  } else {
  var kwNames = [];
  var haystack = ((specName || "") + " " + path).toLowerCase();
  NPC_SPEC_SKILL_KEYWORDS.forEach(function(k) {
    if (k.re.test(haystack)) k.skills.forEach(function(s) { if (kwNames.indexOf(s) === -1) kwNames.push(s); });
  });
  if (kwNames.length === 0) {
    var defaults = { "Магический": ["Наука", "История", "Анализ"], "Технологический": ["Механизмы", "Электроника", "Наука"], "Генетический": ["Выживание", "Природа", "Атлетика"] };
    (defaults[path] || ["Выживание"]).forEach(function(s) { kwNames.push(s); });
  }
  kwNames.forEach(function(s) { keys.push({ name: s, bonus: null, manual: false }); });
  }

  // 2) Добираем до нужного количества из ПОЛНОГО реестра 24 навыков (гл. 4.2)
  var existingNames = keys.map(function(k) { return k.name; });
  var pool = NPC_SKILL_LIST.filter(function(s) { return existingNames.indexOf(s) === -1; });
  npcShuffle(pool);
  while (keys.length < count && pool.length > 0) keys.push({ name: pool.pop(), bonus: null, manual: false });
  keys = keys.slice(0, count);

  // 3) Ступени по приоритету: ручной бонус — если указан (clamp к tierCap);
  // иначе авто — приоритетные высшие, добор Обученные (+5)
  var skills = [];
  for (var i = 0; i < keys.length; i++) {
    var bonus;
    var isManual = keys[i].manual && keys[i].bonus !== null && keys[i].bonus !== undefined;
    if (isManual) {
      bonus = keys[i].bonus;
    } else {
      bonus = 5;
      if (i < experts) bonus = 15;
      else if (i < experts + experienced) bonus = 10;
    }
    if (bonus > tierCap) bonus = tierCap;
    skills.push({ name: keys[i].name, bonus: bonus, manual: isManual });
  }

  // 4) Контроль бюджета (гл. 5.3): если очков не хватает — срезаем ступени
  // только у АВТО-навыков (manual=false); ручные бонусы уважаются всегда
  var budget = npcSkillBudget(level);
  var spent = skills.reduce(function(sum, s) { return sum + npcSkillCost(s.bonus); }, 0);
  var guard = 0;
  while (spent > budget && guard < 100) {
    guard++;
    var idx = -1;
    for (var d = skills.length - 1; d >= 0; d--) { if (!skills[d].manual && skills[d].bonus > 5) { idx = d; break; } }
    if (idx === -1) break;
    spent -= npcSkillCost(skills[idx].bonus);
    skills[idx].bonus -= 5;
    spent += npcSkillCost(skills[idx].bonus);
  }
  return skills;
}

function getCombatSkillBonus(skills, ranged) {
  const wanted = ranged ? ["Огнестрельное оружие", "Дальнобойное оружие"] : ["Холодное оружие", "Драка"];
  let best = 0, bestName = null;
  (skills || []).forEach(function(s) {
    if (wanted.indexOf(s.name) !== -1 && s.bonus > best) { best = s.bonus; bestName = s.name; }
  });
  return { bonus: best, name: bestName };
}

// ---------- РЕДКОСТЬ ЭКИПИРОВКИ ----------
function rollRarityCapped(capIdx) {
  const w = NPC_RARITY_WEIGHTS.slice(0, capIdx + 1);
  const total = w.reduce(function(a, b) { return a + b; }, 0);
  let r = Math.random() * total;
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return NPC_RARITY_NAMES[i]; }
  return NPC_RARITY_NAMES[0];
}

function resolveItemRarity(setting, level) {
  const s = (setting || "").toString().trim();
  if (s.indexOf("До ") === 0) {
    const idx = NPC_RARITY_NAMES.indexOf(s.substring(3).trim());
    if (idx >= 1) return rollRarityCapped(idx);
    return rollRarityByLevel(level || 1);
  }
  if (s.indexOf("Ровно ") === 0) {
    const r = s.substring(6).trim();
    if (NPC_RARITY_NAMES.indexOf(r) !== -1) return r;
  }
  if (NPC_RARITY_NAMES.indexOf(s) !== -1) return s;
  if (s === "Случайная") return rollRandomRarity();
  return rollRarityByLevel(level || 1);
}

// ═════════════════════════════════════════════════════════════════
// v8.35: АРТЕФАКТЫ ДЛЯ NPC — ядро «Генератора артефактов» без UI.
// npcRollArtifact: один артефакт заданной редкости (панель/карточка/тосты
// не создаются — только объект). raritySetting: точный тир («Редкая»…)
// закрепляется СТРОГО (exactOnly), «Случайно»/мусор — свободный бросок,
// редкость следует за вложенной способностью (v8.10).
// ═════════════════════════════════════════════════════════════════
function npcRollArtifact(raritySetting, npcPath) {
  const inputs = _resolveGenerationInputs(raritySetting, npcPath, "");
  let ability = null;
  try { ability = _pickAbilityForArtifact(inputs.path, inputs.rarity, [], inputs.rarityPinned === true); }
  catch (eAbN) { ability = null; }
  const art = _rollArtifactCore(inputs, ability, null);
  art.ability = ability || null;
  if (ability && ability.found) {
    art.chestEffect = ability.chestLine || (art.effectLabel + ": " + (ability.effect || "—"));
  } else {
    art.chestEffect = art.effectLabel + ": " + (art.effect || "—");
  }
  return art;
}

// v8.35: разбор строки характеристик артефакта в бонусы статов NPC.
// «+26 к Ловкости и +12 к Силе.» → [{stat:"Ловкость", val:26}, {stat:"Сила", val:12}]
// Дательный падеж → именительный через обратную карту ARTIFACT_STAT_DATIVE.
function npcArtifactStatBonuses(characteristics) {
  const out = [];
  const s = String(characteristics || "");
  if (!s) return out;
  const rev = {};
  Object.keys(ARTIFACT_STAT_DATIVE || {}).forEach(function(k) {
    rev[String(ARTIFACT_STAT_DATIVE[k]).toLowerCase()] = k;
  });
  const re = /\+\s*(\d+)\s*к\s+([А-ЯЁ][а-яё]+)/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    const st = rev[String(m[2]).toLowerCase()];
    if (st) out.push({ stat: st, val: parseInt(m[1], 10) || 0 });
  }
  return out;
}

// v8.35: «Сундук Артефактов» — найти/создать (заголовок как у генератора артефактов)
