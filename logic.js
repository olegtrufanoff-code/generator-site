// logic.js — дословные вырезки из монолита v8.61 (Код_gs_исправленный.txt)
// Слои: 3117-3222 комбо-умения и описания · 4339-4346 formatDP
// 4393 реестр 24 навыков · 4605-4611 npcShuffle · 4669-4767 навыки зомби

function buildZombieUniqueAbility(typeCode, rarity) {
  const seen = {};
  const leads = [];
  const supports = [];
  for (let ch of String(typeCode)) {
    if (!/[A-Za-z]/.test(ch)) continue;
    const U = ch.toUpperCase();
    if (seen[U]) continue; // повтор буквы (Dd, HHp) — схлопываем
    seen[U] = true;
    if (ch === U) leads.push(U); else supports.push(U);
  }
  if (leads.length === 0 && supports.length === 0) return [];

  // v8.61: у Эпических/Легендарных откат вдвое короче
  const rareCool = function(base) {
    const r = String(rarity || "");
    if (r.indexOf("Эпич") === 0 || r.indexOf("Легендар") === 0) return Math.max(1, Math.floor(base / 2));
    return base;
  };
  const result = [];

  // В коде только буквы поддержки — ослабленная способность первой буквы
  if (leads.length === 0) {
    const single = ZOMBIE_SINGLE_ABILITY[supports[0]];
    if (single) {
      result.push({
        name: "Слабый " + single.name.charAt(0).toLowerCase() + single.name.substring(1),
        cost: 5,
        cooldown: rareCool(5),
        effect: "Ослабленная версия (в коде только буквы поддержки): " + single.effect,
        mut: "метка проявилась лишь контуром: " + single.mut
      });
    }
    return result;
  }

  // 1) Пара ведущих букв — единственное комбинированное умение
  //    (дополнительные буквы стабилизируют откат)
  if (leads.length >= 2) {
    const key = [leads[0], leads[1]].sort().join("");
    const combo = ZOMBIE_COMBO_ABILITIES[key];
    let name, effect, mut;
    if (combo) {
      // v8.61: согласование прилагательного по роду имени умения
      const gen = zombieComboGender(key, combo.name);
      const adj = zombieAdjForm(leads[0], gen);
      name = adj + " " + combo.name.charAt(0).toLowerCase() + combo.name.substring(1);
      effect = combo.effect;
      mut = combo.mut;
    } else {
      name = ZOMBIE_LETTER_INFO[leads[0]].adj + " " + ZOMBIE_LETTER_INFO[leads[1]].adj.toLowerCase() + " напор";
      effect = "Синергия букв " + leads.join(", ") + ": раз в 5 минут совершает комбинированный рывок и серию ударов по всем соседним целям.";
      mut = "плоть сплавила обе метки: суставы под кожей лопаются тусклым серым свечением.";
    }
    effect += zombieExtraMarkText(typeCode);
    const baseCool = leads.length > 2 ? 3 : 5;
    if (leads.length > 2) {
      effect += " Наличие дополнительных букв (" + leads.slice(2).join(", ") + ") стабилизирует умение: откат снижается до " + rareCool(3) + " мин.";
    }
    result.push({ name: name, cost: Math.max(5, leads.length * 5), cooldown: rareCool(baseCool), effect: effect, mut: mut });
    return result;
  }

  // 2) Одна ведущая + строчные — одно умение «ведущая × строчная»
  //    (первая строчная буква, не равная ведущей)
  const C = leads[0];
  for (let z of supports) {
    const sc = ZOMBIE_SUPPORT_COMBOS[C + z.toLowerCase()];
    if (sc) {
      const effect = sc.effect + zombieExtraMarkText(typeCode);
      result.push({ name: sc.name, cost: 5, cooldown: rareCool(5), effect: effect, mut: sc.mut });
      return result;
    }
  }

  return result;
}

// Уникальное ОПИСАНИЕ под комбинацию букв
function getZombieDescription(subGroup, typeCode) {
  const leads = zLeadSeq(typeCode);
  const supports = zSupportSeq(typeCode);
  let core;
  if (leads.length >= 2) {
    const key = [leads[0], leads[1]].sort().join("");
    const combo = ZOMBIE_COMBO_ABILITIES[key];
    core = combo ? combo.flavor : "Плоть сплавила в себе сразу несколько меток Системы.";
    if (leads.length > 2) {
      const extraNames = leads.slice(2).map(function(l) { return ZOMBIE_LETTER_INFO[l] ? ZOMBIE_LETTER_INFO[l].name.toLowerCase() : l; });
      core += " Дополнительные метки (" + extraNames.join(", ") + ") лишь усугубляют картину.";
    }
  } else if (leads.length === 1) {
    const sc = supports.length > 0 ? ZOMBIE_SUPPORT_COMBOS[leads[0] + supports[0]] : null;
    core = sc ? sc.flavor : ZOMBIE_SINGLE_ABILITY[leads[0]].flavor;
  } else if (supports.length > 0) {
    core = "Метка Системы в нём еле теплится — но и её хватает, чтобы убивать.";
  } else {
    core = "Простейший обращённый: Система прошла сквозь него, не оставив меток.";
  }
  const sub = subGroup === "Магический" ? "При жизни успел встать на Магический путь — вирус сожёг Дух, оставив в венах дымящуюся Некроэнергию."
    : subGroup === "Технологический" ? "Довоенные импланты до сих пор дёргаются в мёртвой плоти, питаясь чужой смертью."
    : subGroup === "Генетический" ? "Мутагены срослись с вирусом: то, что шло к эволюции, обратилось в разложение."
    : "Естественник, обращённый вирусом до выбора Пути.";
  return sub + " " + core;
}


function formatDP(v) {
  const r = Math.round(v * 10) / 10;
  return (r === Math.floor(r)) ? String(r) : String(r).replace(".", ",");
}

// ---------- v7.10: СИНЕРГИЯ — предметы-синергии способностей NPC ----------
// Лист «Синергия» (создаётся меню «Синергия: лист „способность → предмет“»):
// A=Способность, B=Синергичный предмет, C=Путь, D=Примечание.

const NPC_SKILL_LIST = ["Акробатика","Анализ","Атлетика","Выживание","Выступление","Драка","История","Ловкость рук","Медицина","Механизмы","Наука","Обман","Природа","Проницательность","Ремесло","Скрытность","Транспорт","Убеждение","Уход за животными","Электроника","Запугивание","Холодное оружие","Огнестрельное оружие","Дальнобойное оружие"];

function npcShuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

function npcSkillBudget(level) {
  // v7.6.1: очки навыков — не каждый уровень, а раз в 10 уровней
  // (старт 15 + 1 на уровнях 10, 20, 30…; кап 60 оставлен как предохранитель)
  return Math.min(15 + Math.floor(Math.max(0, level) / 10), 60);
}
function npcSkillCount(level) {
  return Math.min(3 + Math.floor(level / 4), 14);
}
// Эксперты (+15) — v9.9: «Экспертность — это уровень чемпионов мира и
// олимпийских чемпионов», поэтому ОЧЕНЬ редка: только с 25 уровня и с шансом
// 5% (Эпическая/Легендарная специализация — 10%, Уникальная — 15%), максимум 1.
// До 25 уровня Экспертов нет вовсе; ручной выбор навыка игроком остаётся возможен.
function npcExpertCount(level, specRarity) {
  if (level < 25) return 0;
  var r = (specRarity || "").toString();
  var chance = 0.05;
  if (r.indexOf("Эпич") === 0 || r.indexOf("Легендар") === 0) chance = 0.10;
  else if (r.indexOf("Уникаль") === 0) chance = 0.15;
  return Math.random() < chance ? 1 : 0;
}
// Цена ступени в очках (гл. 5.3): +5=1, +10=3, +15=5
function npcSkillCost(bonus) {
  if (bonus >= 15) return 5;
  if (bonus >= 10) return 3;
  return 1;
}

// ---------- НАВЫКИ ЗОМБИ (v8.61 — по принципу NPC) ----------
// Правка хозяина: «навыки должны быть не у всех или сделаны по тому же
// принципу как у нпс, также у зомби с буквами P и D должно быть владение
// навыком драка, но не слишком высокая, а то будут слишком сильными» и
// «мне нравится P→Атлетика, D→Скрытность, S→Проницательность,
// H/V→Выживание, N→Запугивание, E→Атлетика … но надо исправить и добавить
// к навыкам и от интеллекта». Принцип NPC (гл. 4.1/4.2/5.3): бюджет очков
// (15 + 1 за каждые 10 уровней), количество (3 + ур./4, кап 14), ступени
// +5/+10/+15, Эксперты с 12 ур., лимит ступени по уровню (5/10/15).
// Приоритет — навыки от ЗАГЛАВНЫХ букв кода (без дублей; строчные и
// повторные буквы навыков не дают):
//   P→Атлетика, D→Скрытность, S→Проницательность, H→Выживание,
//   V→Выживание, N→Запугивание, E→Атлетика, I→Анализ (интеллект).
// Драка: ТОЛЬКО у зомби с заглавной P (Сила) или D (Ловкость) — и растёт
// ступенями по уровню КАК У NPC (v10.0, «подними навыки как у НПС под атаки»):
// Обученный +5 (до 4 ур.), Опытный +10 (с 5 ур.), Эксперт +15 (с 12 ур.) —
// именно этот навык идёт в параметр Атаки. Остальным зомби Драка не выдаётся
// даже случайно (исключена из пула добора).
function zombieSkillsText(skills) {
  return skills.map(function(s) {
    const tier = s.bonus >= 15 ? "Эксперт" : (s.bonus >= 10 ? "Опытный" : "Обученный");
    return s.name + " +" + s.bonus + " (" + tier + ")";
  }).join("; ");
}
const ZOMBIE_LETTER_SKILLS = { P: "Атлетика", D: "Скрытность", S: "Проницательность", H: "Выживание", V: "Выживание", N: "Запугивание", E: "Атлетика", I: "Анализ" };
function buildZombieSkills(occCapital, levelVal, rarity) {
  const count = npcSkillCount(levelVal); // 3 + ур./4 (кап 14) — как у NPC
  const tierCap = levelVal >= 12 ? 15 : (levelVal >= 5 ? 10 : 5);
  // 1) Приоритетные навыки от букв кода (в порядке ZOMBIE_LETTERS_LIST)
  const priority = [];
  for (let l of ZOMBIE_LETTERS_LIST) {
    const name = ZOMBIE_LETTER_SKILLS[l];
    if (name && (occCapital[l] || 0) > 0 && priority.indexOf(name) === -1) priority.push(name);
  }
  // 2) Драка — только у P/D; ступень растёт по уровню как у NPC (под атаки)
  const hasBrawl = (occCapital.P > 0 || occCapital.D > 0);
  const slots = hasBrawl ? count - 1 : count; // Драка занимает один слот
  // 3) Добор случайными навыками из реестра 24 (без Драки и уже взятых)
  const pool = NPC_SKILL_LIST.filter(function(s) {
    return s !== "Драка" && priority.indexOf(s) === -1;
  });
  npcShuffle(pool);
  const names = priority.slice(0, Math.max(0, slots));
  while (names.length < slots && pool.length > 0) names.push(pool.pop());
  // 4) Ступени по принципу NPC: Эксперты с 12 ур. (+ редкость метки),
  //    затем Опытные (+2 + ур./10), остальные Обученные
  const experts = Math.min(npcExpertCount(levelVal, rarity), names.length);
  const experienced = Math.min(2 + Math.floor(levelVal / 10), Math.max(0, names.length - experts));
  const skills = [];
  for (let i = 0; i < names.length; i++) {
    let bonus = 5;
    if (i < experts) bonus = 15;
    else if (i < experts + experienced) bonus = 10;
    if (bonus > tierCap) bonus = tierCap;
    skills.push({ name: names[i], bonus: bonus, manual: false });
  }
  // v10.0: Драка — боевой навык зомби (в параметре Атаки), ступень по уровню;
  // участвует в бюджете как авто-навык, но режется последней (первая в списке)
  if (hasBrawl) skills.unshift({ name: "Драка", bonus: tierCap, manual: false });
  // 5) Контроль бюджета (гл. 5.3) — как у NPC: срезаем ступени у АВТО-навыков
  //    С КОНЦА списка (приоритетные навыки и Драка в начале режутся последними)
  let budget = npcSkillBudget(levelVal);
  let spent = skills.reduce(function(sum, s) { return sum + npcSkillCost(s.bonus); }, 0);
  let guard = 0;
  while (spent > budget && guard < 100) {
    guard++;
    let idx = -1;
    for (let i = skills.length - 1; i >= 0; i--) {
      if (!skills[i].manual && skills[i].bonus > 5) { idx = i; break; }
    }
    if (idx === -1) break;
    skills[idx].bonus = skills[idx].bonus === 15 ? 10 : 5;
    spent = skills.reduce(function(sum, s) { return sum + npcSkillCost(s.bonus); }, 0);
  }
  return skills;
}
