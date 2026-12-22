// npc.js — вкладка «🧑 NPC»: веб-оркестрация ПОЛНОГО генератора NPC v8.62.
// Ядро — дословные вырезки монолита (npc-core*.js) + веб-моки листов (npc-web.js).
// Поток генерации повторяет generateNPC (монолит 4965–5945) шаг за шагом:
// способности → класс → характеристики → артефакты → экипировка → пороги →
// навыки → атака → вехи/классовые → синергии → результат/сундук/карточка.
(function () {
  "use strict";

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function rarColor(r) { try { return npcRarColor(r); } catch (e) { return "#121214"; } }

  // ---------- полный поток generateNPC (веб) ----------
  function generateNPCWeb(inp) {
    var warns = [];
    var validPaths = ["Магический", "Технологический", "Генетический"];

    var levelRaw = String(inp.level || "").trim();
    var pathRaw = String(inp.path || "").trim();
    var classRaw = String(inp.cls || "").trim();
    var specRarRaw = String(inp.specRarity || "").trim();
    var equipRarRaw = String(inp.equipRarity || "").trim();
    var slotRaw = parseInt(inp.slots, 10);
    var extraRaw = parseInt(inp.extras, 10);
    var abTotalRaw = parseInt(inp.abSlots, 10);
    var msRaw = String(inp.milestones || "").trim();          // «Случайно»/пусто = вехи не выдаются (v8.19)
    var manualSkillsRaw = String(inp.skills || "").trim();
    var artRarSetting = String(inp.artRarity || "").trim();
    var artCountRaw = parseInt(inp.artCount, 10);

    var abSlotsTotal = isNaN(abTotalRaw) ? NPC_RULES.ABILITY_SLOTS : Math.max(1, Math.min(5, abTotalRaw));
    // веб-упрощение: слоты способностей не задаются поимённо — «Случайно»
    var abSlotRaw = ["", "", "", "", ""];
    var manualAbMode = false;
    var maxPlaces = NPC_EQUIP_SLOTS.reduce(function (sum, s) { return sum + (s === NPC_BODY_SLOT ? 0 : (NPC_SLOT_LIMITS[s] || 1)); }, 0);
    var slotCount = isNaN(slotRaw) ? 3 : Math.max(0, Math.min(maxPlaces, slotRaw));
    var extraCount = isNaN(extraRaw) ? 2 : Math.max(0, Math.min(10, extraRaw));

    var level;
    if (levelRaw === "" || levelRaw.toLowerCase() === "случайный" || isNaN(parseInt(levelRaw, 10))) {
      level = Math.floor(Math.pow(Math.random(), 1.3) * 35) + 1;
    } else {
      level = Math.max(1, Math.min(100, parseInt(levelRaw, 10)));
    }

    var specs = getNPCSpecializations();
    var npcPath = null, specName = null, specRarity = null, specRarityManual = false;
    var manualRarity = NPC_RARITY_NAMES.indexOf(specRarRaw) !== -1 ? specRarRaw : null;
    var byLevelRarity = specRarRaw === "По уровню";
    var manualClass = classRaw !== "" && classRaw !== "Случайный";

    if (level >= NPC_RULES.SPEC_LEVEL) {
      if (manualClass) {
        for (var i0 = 0; i0 < validPaths.length; i0++) {
          if (specs[validPaths[i0]].indexOf(classRaw) !== -1) { npcPath = validPaths[i0]; specName = classRaw; break; }
        }
        if (!specName) warns.push("«" + classRaw + "» не найден (листы «Умения»/«Технологии»/«ДНК», колонка C) — выбран случайный.");
      }
    } else if (manualClass) {
      warns.push("Класс/Модель/Вид открывается только с 10-го уровня (гл. 7, 16).\nNPC создан без специализации.");
    }

    var abPools = null;
    if (!npcPath && manualAbMode && false) { /* ручной режим слотов в вебе отключён */ }
    if (!npcPath) npcPath = (validPaths.indexOf(pathRaw) !== -1) ? pathRaw : validPaths[Math.floor(Math.random() * 3)];

    // способности роллятся ОДИН раз и ДО выбора класса (v7.1)
    if (!abPools) abPools = loadNPCAbilityPools(null, npcPath, level);
    var slotPlan = [];
    for (var iPlan = 0; iPlan < abSlotsTotal; iPlan++) slotPlan.push({ rnd: true });
    var manualAbPlan = null;
    var manualClassPlan = null;
    var manualAbWarns = [];
    var abilitySlots = rollNPCAbilitySlots(abPools, abSlotsTotal, slotPlan);

    if (level >= NPC_RULES.SPEC_LEVEL && !specName) {
      var sh = abPools.sheet;
      if (manualRarity) {
        var list = (NPC_SPEC_RARITY[npcPath] || {})[manualRarity] || [];
        if (list.length > 0) specName = list[Math.floor(Math.random() * list.length)];
        else specName = pickRandomSpec(specs[npcPath], level, npcPath, sh);
        specRarity = manualRarity;
        specRarityManual = true;
      } else if (!byLevelRarity) {
        var rarest = rarestAbilityIdx(abilitySlots.filter(function (a) { return !a._empty; }));
        if (rarest >= 0) {
          specName = pickSpecOfRarity(specs[npcPath], npcPath, rarest, sh);
          if (specName) specRarity = NPC_RARITY_NAMES[rarest];
        }
        if (!specName) {
          specName = pickRandomSpec(specs[npcPath], level, npcPath, sh);
          specRarity = NPC_RARITY_NAMES[getSpecTierIdx(npcPath, specName, getSpecMaxRarityMap(sh))];
        }
      } else {
        specName = pickRandomSpec(specs[npcPath], level, npcPath, sh);
        specRarity = NPC_RARITY_NAMES[getSpecTierIdx(npcPath, specName, getSpecMaxRarityMap(sh))];
      }
    } else if (specName) {
      var sh2 = abPools.sheet;
      specRarity = NPC_RARITY_NAMES[getSpecTierIdx(npcPath, specName, getSpecMaxRarityMap(sh2))];
      if (manualRarity && manualRarity !== specRarity) { specRarity = manualRarity; specRarityManual = true; }
    }

    var typeLabel = npcPath === "Магический" ? "Класс" : (npcPath === "Технологический" ? "Модель" : "Вид");
    var typeLabelAdj = npcPath === "Магический" ? "Классовое" : (npcPath === "Технологический" ? "Модельное" : "Видовое");
    var resourceStat = npcPath === "Магический" ? "Дух" : (npcPath === "Технологический" ? "Энергия" : "Биоэнергия");

    var preferredStat = (String(inp.preferredStat || "").trim() === "" || String(inp.preferredStat || "").toLowerCase().indexOf("случай") === 0) ? null : String(inp.preferredStat).trim();
    var bundle = buildNPCStats(level, npcPath, specRarity, preferredStat);
    // v9.3: Харизма и Мудрость возвращены в карточку (10 атрибутов, по 5 в ряд);
    // в системе v8.50 их нет — база 10…12, экипировка на них не влияет.
    ["Харизма", "Мудрость"].forEach(function (s2) {
      if (bundle.order.indexOf(s2) === -1) {
        bundle.order.push(s2);
        bundle.stats[s2] = 10 + Math.floor(Math.random() * 3);
      }
    });
    var statOrder = bundle.order;
    var baseStats = bundle.stats;

    // ── экипировка и артефакты (дословный блок монолита) ──
    var weapon = null, bodyArmor = null;
    var slotEquips = [], filledSlotCount = {}, extras = [], usedBases = [];
    var takeItem = function (raritySetting, pathArg, typeFilter, lvl, slotF, typeEx) {
      var it = rollNPCItem(raritySetting, pathArg, typeFilter, lvl, slotF, typeEx, usedBases);
      if (it && it._baseName) usedBases.push(String(it._baseName).toLowerCase());
      return it;
    };
    var npcArtifacts = [];
    var artCount = isNaN(artCountRaw) ? 1 : Math.max(1, Math.min(5, artCountRaw));
    var artWant = artRarSetting !== "" && artRarSetting.toLowerCase() !== "не создавать" && artRarSetting.toLowerCase() !== "нет";
    if (artWant) {
      for (var iArt = 0; iArt < artCount; iArt++) {
        var artN = null;
        try { artN = npcRollArtifact(artRarSetting, npcPath); } catch (eArtN) { artN = null; }
        if (!artN || !artN.name) break;
        npcArtifacts.push(artN);
      }
    }
    if (!weapon) weapon = takeItem(equipRarRaw, npcPath, "Оружие", level, null);
    if (!bodyArmor) bodyArmor = takeItem(equipRarRaw, npcPath, "Броня", level, NPC_BODY_SLOT)
      || takeItem(equipRarRaw, npcPath, null, level, NPC_BODY_SLOT);
    if (!bodyArmor) {
      var cand = takeItem(equipRarRaw, npcPath, "Броня", level, null);
      if (cand) {
        var claimedSlot = NPC_EQUIP_SLOTS.filter(function (s) {
          return s !== NPC_BODY_SLOT && slotMatches(cand.slot, s);
        })[0] || null;
        if (claimedSlot) {
          slotEquips.push({ slot: claimedSlot, item: cand });
          filledSlotCount[claimedSlot] = (filledSlotCount[claimedSlot] || 0) + 1;
        } else { bodyArmor = cand; }
      }
    }
    var slotPool = [];
    NPC_EQUIP_SLOTS.forEach(function (s) {
      if (s === NPC_BODY_SLOT) return;
      var places = NPC_SLOT_LIMITS[s] || 1;
      var already = filledSlotCount[s] || 0;
      for (var i = already; i < places; i++) slotPool.push(s);
    });
    npcShuffle(slotPool);
    var slotsToFill = Math.min(slotCount, slotPool.length);
    for (var iF = 0; iF < slotsToFill; iF++) {
      var sF = slotPool[iF];
      var itF = takeItem(equipRarRaw, npcPath, null, level, sF);
      if (itF) {
        slotEquips.push({ slot: sF, item: itF });
        filledSlotCount[sF] = (filledSlotCount[sF] || 0) + 1;
      }
    }
    for (var iE = 0; iE < extraCount; iE++) {
      var itE = takeItem(equipRarRaw, npcPath, null, level, null, ["Оружие", "Броня"]);
      if (itE) extras.push(itE);
    }

    var equippedItems = [bodyArmor].concat(slotEquips.map(function (e) { return e.item; })).filter(function (it) { return it !== null; });
    var allItems = [weapon].concat(equippedItems).concat(extras).filter(function (it) { return it !== null; });

    // бонусы только с надетого + артефактов (v6/v8.35)
    var statBonus = {}, pzFromArmor = 0;
    equippedItems.forEach(function (it) {
      (it.statBonuses || []).forEach(function (b) { statBonus[b.stat] = (statBonus[b.stat] || 0) + b.val; });
      pzFromArmor += it.armorValue || 0;
    });
    npcArtifacts.forEach(function (a) {
      npcArtifactStatBonuses(a.characteristics).forEach(function (b) { statBonus[b.stat] = (statBonus[b.stat] || 0) + b.val; });
    });
    var totalStats = {};
    statOrder.forEach(function (s) { totalStats[s] = baseStats[s] + (statBonus[s] || 0); });
    Object.keys(statBonus).forEach(function (s) {
      if (totalStats[s] === undefined) { totalStats[s] = 10 + statBonus[s]; statOrder.push(s); }
    });
    var thresholdAb = npcThresholdAbilities(totalStats, resourceStat);

    // ручные навыки (B22) — «Навык +N» поддерживается
    var manualSkillWarns = [], manualSkills = [];
    {
      var seenSk = {};
      manualSkillsRaw.split(/[;\n]+/).forEach(function (sRaw) {
        var s = String(sRaw).replace(/[«»]/g, "").trim();
        if (s === "" || s.toLowerCase() === "случайно" || s === "✕ Очистить") return;
        var skName = s, skBonus = null;
        var mSk = s.match(/^(.+?)\s*[+:]\s*(\d+)$/);
        if (mSk) {
          skName = mSk[1].trim();
          var bSk = parseInt(mSk[2], 10);
          if (bSk >= 15) skBonus = 15; else if (bSk >= 10) skBonus = 10; else skBonus = 5;
        }
        var canon = npcCanonSkillName(skName);
        if (!canon) { manualSkillWarns.push("«" + skName + "» — такого навыка нет в реестре 24 навыков (гл. 4.2) — пропущен."); return; }
        if (seenSk[canon]) return;
        seenSk[canon] = 1;
        manualSkills.push({ name: canon, bonus: skBonus });
      });
      if (manualSkills.length > 14) manualSkills.length = 14;
    }
    var skills = getNPCSkills(npcPath, specName, level, specRarity, manualSkills);

    var hp = totalStats["Живучесть"] + level;
    var totalPz = NPC_RULES.BASE_PZ + npcStatMod(totalStats["Стойкость"]) + pzFromArmor;
    var speed = NPC_RULES.BASE_SPEED + npcStatMod(totalStats["Ловкость"]);
    var initMod = Math.max(npcStatMod(totalStats["Ловкость"]), npcStatMod(totalStats["Интеллект"]), npcStatMod(totalStats["Восприятие"]));
    var stamPool = totalStats["Выносливость"];
    var resPool = totalStats[resourceStat];
    var resistDC = 18 + npcStatMod(resPool);
    var passivePerc = 18 + npcStatMod(totalStats["Восприятие"]);

    var attackStat = "Сила", ranged = false;
    var displayDamage = applyWeaponBonus("1к3", npcStatMod(totalStats["Сила"]));
    if (weapon) {
      ranged = isRangedWeapon(weapon);
      attackStat = ranged ? "Ловкость" : "Сила";
      var mainDmg = weapon.damage.split(" (универсальное")[0];
      var univ = weapon.damage.indexOf(" (универсальное") !== -1 ? weapon.damage.substring(weapon.damage.indexOf(" (универсальное")) : "";
      displayDamage = ranged ? weapon.damage : (applyWeaponBonus(mainDmg, npcStatMod(totalStats["Сила"])) + univ);
    }
    var combatSkill = getCombatSkillBonus(skills, ranged);
    var attackMod = npcStatMod(totalStats[attackStat]) + combatSkill.bonus;
    var attackDetail = attackStat + (combatSkill.name ? " + " + combatSkill.name + " +" + combatSkill.bonus : " (без владения)");

    var xpReward = Math.round((50 * level * (1 + (level - 1) / 25)) / 10) * 10;
    var hasPearl = level >= NPC_RULES.PEARL_LEVEL;
    var pearlStr = formatDP(calcNPCPearlDP(level, specRarity));
    var npcName = globalThis.NPC_ROLL_NAME(npcPath, level);
    var descText = getNPCDescription(npcPath, specName, level);

    // вехи и классовые (v7.7/v7.9)
    var msSettings = { 25: npcMilestoneSetting(msRaw), 50: npcMilestoneSetting(msRaw), 100: npcMilestoneSetting(msRaw) };
    var usedSlotKeys = {};
    abilitySlots.forEach(function (a) { if (!a._empty) usedSlotKeys[normAbilityKey(a.name)] = 1; });
    var msWarns = [];
    var milestones = (level >= 25) ? npcMilestoneAbilities(abPools, specName, level, msSettings, msWarns, usedSlotKeys) : [];
    milestones.forEach(function (m) { if (m.lock) m._milestone = true; else m._manual = true; });
    var msLeft = Math.max(0, classAbilityCountMs(level, msSettings) - milestones.length);
    milestones.forEach(function (m) {
      var ci = abPools.classPool.indexOf(m);
      if (ci !== -1) abPools.classPool.splice(ci, 1);
    });
    var classAbFinal;
    if (manualClassPlan) {
      classAbFinal = rollNPCClassAbilities(abPools, specName, level, specRarity, msLeft);
    } else {
      classAbFinal = rollNPCClassAbilities(abPools, specName, level, specRarity, msLeft);
    }
    var msAdd = milestones.filter(function (m) {
      return !classAbFinal.some(function (a) { return normAbilityKey(a.name) === normAbilityKey(m.name); });
    });
    if (msAdd.length > 0) classAbFinal = msAdd.concat(classAbFinal);
    var abilities = { label: abPools.label, slots: abilitySlots, classAbilities: classAbFinal, source: abPools.source };

    // синергии (v7.10) — пары «способность → предмет» на лету
    var synAbilityNames = abilitySlots.filter(function (a) { return a && !a._empty; }).map(function (a) { return a.name; })
      .concat(classAbFinal.map(function (a) { return a.name; }));
    var synergyExtras = npcSynergyItems(null, synAbilityNames, npcPath);
    if (synergyExtras.length > 0) extras.push.apply(extras, synergyExtras);

    if (msWarns.length > 0) manualAbWarns.push(msWarns.join("\n"));
    if (manualAbWarns.length > 0) warns.push("Ручной подбор способностей:\n" + manualAbWarns.join("\n\n"));
    if (manualSkillWarns.length > 0) warns.push("Ручной подбор навыков:\n" + manualSkillWarns.join("\n"));

    // строка «Сундука NPC» (26 колонок, v8.38)
    var skillsString = skills.map(function (s) { return s.name + " +" + s.bonus; }).join("; ");
    var slotNamesResult = abilities.slots.filter(function (a) { return !a._empty; }).map(function (a) { return a.name; });
    var statsString = statOrder.map(function (s) {
      var eq = statBonus[s] || 0;
      var m = npcStatMod(totalStats[s]);
      return s + " " + totalStats[s] + " (" + (m >= 0 ? "+" : "") + m + ")" + (eq > 0 ? " [" + (totalStats[s] - eq) + "+" + eq + " эк.]" : "");
    }).join("; ");
    var slotsString = (function () {
      var real = abilities.slots.filter(function (a) { return !a._empty; });
      return real.length > 0 ? real.map(function (a) { return a.name + " [" + a.rarity + (a._manual ? ",вручную" : "") + "]"; }).join("; ") : "— (не используется)";
    })();
    var classAbString = abilities.classAbilities.length > 0 ? abilities.classAbilities.map(function (a) { return a.name + " [" + a.rarity + (a._milestone ? ",веха " + a.lock + " ур." : (a._manual ? ",вручную" : "")) + "]"; }).join("; ") : (level >= 10 ? "не найдены" : "— (до 10 ур.)");
    var equipStrings = slotEquips.map(function (e) { return e.slot + ": " + e.item.name + " [" + e.item.rarity + "]"; });
    var invString = equipStrings.concat(extras.map(function (i) { return i.name + " [" + i.rarity + "]"; })).join("; ") || "—";
    var artChestString = npcArtifacts.length > 0 ? npcArtifacts.map(function (a) { return a.name + " [" + a.rarity + "]"; }).join("; ") : "—";
    var thrAbString = thresholdAb.length > 0 ? thresholdAb.map(function (t) { return t.name + " (" + t.stat + " " + t.thr + ")"; }).join("; ") : "—";

    var chestRec = {
      ts: new Date().toISOString().slice(0, 16).replace("T", " "),
      name: npcName, path: npcPath,
      spec: specName ? specName + " (" + typeLabel + ")" : "— (до 10 ур.)",
      specRarity: specRarity ? specRarity + (specRarityManual ? " (вручную)" : "") : "—",
      level: level, hp: hp, pz: totalPz, speed: speed,
      init: "+" + initMod, dc: resistDC, passive: passivePerc,
      attack: "+" + attackMod + " (" + attackDetail + ")", damage: displayDamage,
      skillsString: skillsString, statsString: statsString,
      slotsString: slotsString, classAbString: classAbString,
      weapon: weapon ? weapon.name + " [" + weapon.rarity + "] " + displayDamage : "—",
      armor: bodyArmor ? bodyArmor.name + " [" + bodyArmor.rarity + "] " + bodyArmor.armorBonus : "—",
      inventory: invString, xp: xpReward,
      pearl: hasPearl ? pearlStr + " ОР" : "—",
      artChestString: artChestString, thrAbString: thrAbString
    };
    NPC_CHEST.push(chestRec);

    return {
      warns: warns,
      chest: chestRec,
      npcName: npcName, npcPath: npcPath, specName: specName, specRarity: specRarity,
      specRarityManual: specRarityManual, typeLabel: typeLabel, typeLabelAdj: typeLabelAdj,
      level: level, statOrder: statOrder, baseStats: baseStats, totalStats: totalStats,
      statBonus: statBonus, hp: hp, totalPz: totalPz, speed: speed, initMod: initMod,
      stamPool: stamPool, resPool: resPool, resourceStat: resourceStat,
      resistDC: resistDC, passivePerc: passivePerc,
      attackStat: attackStat, attackMod: attackMod, attackDetail: attackDetail,
      displayDamage: displayDamage, ranged: ranged, combatSkill: combatSkill,
      skills: skills, abilities: abilities, milestones: milestones, thresholdAb: thresholdAb,
      weapon: weapon, bodyArmor: bodyArmor, slotEquips: slotEquips, extras: extras,
      npcArtifacts: npcArtifacts, allItems: allItems,
      xpReward: xpReward, hasPearl: hasPearl, pearlStr: pearlStr, descText: descText,
      bundle: bundle, pointsPerLevel: bundle.pointsPerLevel
    };
  }

  // ---------- карточка NPC (веб-версия карточки монолита) ----------
  function themeVarsFor(path) {
    if (path === "Магический") return "--accent:#7b1fa2;--accent-bg:#f3e5f5;--accent-text:#4a148c;--card-bg-gradient:linear-gradient(135deg,#ffffff 70%,#f6ecfb 100%);";
    if (path === "Технологический") return "--accent:#0277bd;--accent-bg:#e1f5fe;--accent-text:#01579b;--card-bg-gradient:linear-gradient(135deg,#ffffff 70%,#eaf6fd 100%);";
    return "--accent:#2e7d32;--accent-bg:#e8f5e9;--accent-text:#1b5e20;--card-bg-gradient:linear-gradient(135deg,#ffffff 70%,#ecf7ee 100%);";
  }

  function abBody(ab) {
    var h = "";
    if (ab.lockNote) h += ' <span class="ab-lock">(' + esc(ab.lockNote) + ')</span>';
    if (ab.explanation && ab.explanation !== "") h += '<br><span class="ab-exp"><b>Пояснение:</b> ' + esc(ab.explanation) + '</span>';
    if (ab.effect && ab.effect !== "") h += '<br><span class="eq-detail"><b>Эффект:</b> ' + esc(ab.effect) + '</span>';
    if (ab.activation && ab.activation !== "—") h += '<br><span class="ab-det">Активация: ' + esc(ab.activation) + '</span>';
    if (ab.duration && ab.duration !== "—") h += '<br><span class="ab-det">Длительность действия: ' + esc(ab.duration) + '</span>';
    if (ab.cast && ab.cast !== "—") h += '<br><span class="ab-det">Время каста: ' + esc(ab.cast) + '</span>';
    if (ab.cooldown && ab.cooldown !== "—") h += '<br><span class="ab-det">Откат: ' + esc(ab.cooldown) + '</span>';
    return h;
  }

  // ---------- CSS карточки (дизайн — точная копия карточки из гугл-генератора) ----------
  var NPC_CARD_CSS = [
    '.npccard.npc2 { background:var(--card-bg-gradient,#fff); color:#1c1c1f; border:2px solid var(--accent,#7b1fa2); box-shadow:0 4px 20px var(--accent-glow,rgba(123,31,162,.35)); border-radius:14px; padding:24px 28px; }',
    '.npccard.npc2 .npc2-badge { background:var(--accent-bg); color:var(--accent-text); border:1px solid var(--accent); padding:5px 10px; font-size:.78rem; font-weight:bold; border-radius:4px; text-transform:uppercase; display:inline-block; margin-bottom:10px; }',
    '.npccard.npc2 .npc2-name { font-size:1.7rem; font-weight:bold; color:#121214; margin:0 0 5px 0; line-height:1.2; }',
    '.npccard.npc2 .npc2-sub { font-size:.9rem; color:#5e5e6e; margin-bottom:6px; }',
    '.npccard.npc2 .npc2-note { font-size:.74rem; color:#8a8a96; font-style:italic; margin:0 0 4px 0; }',
    '.npccard.npc2 .npc2-div { height:1px; background:rgba(0,0,0,.08); margin:14px 0; }',
    '.npccard.npc2 .npc2-desc { font-style:italic; color:#5e5e6e; font-size:.95rem; margin-bottom:14px; line-height:1.45; }',
    '.npccard.npc2 .npc2-stats { display:grid; grid-template-columns:repeat(5,1fr); gap:10px; }',
    '.npccard.npc2 .npc2-vitals { display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin-top:12px; }',
    '@media (max-width:720px) { .npccard.npc2 .npc2-stats, .npccard.npc2 .npc2-vitals { grid-template-columns:repeat(3,1fr); } }',
    '@media (max-width:460px) { .npccard.npc2 .npc2-stats, .npccard.npc2 .npc2-vitals { grid-template-columns:repeat(2,1fr); } }',
    '.npccard.npc2 .npc2-stat { background:#f4f4f4; border:1px solid #d6d6d6; border-radius:10px; padding:9px 10px; min-width:0; }',
    '.npccard.npc2 .npc2-st-lbl { font-size:.66rem; text-transform:uppercase; color:#8a8a96; font-weight:bold; letter-spacing:.3px; }',
    '.npccard.npc2 .npc2-st-val { font-size:1.08rem; font-weight:bold; color:#121214; margin-top:2px; }',
    '.npccard.npc2 .npc2-st-mod { color:var(--accent-text); }',
    '.npccard.npc2 .npc2-st-ex { font-size:.74rem; color:#5e5e6e; margin-top:2px; }',
    '.npccard.npc2 .npc2-itemcard { background:#ffffff; border:2px solid #d6d6d6; border-radius:12px; padding:12px 14px; margin-bottom:10px; box-shadow:0 2px 10px rgba(0,0,0,.05); }',
    '.npccard.npc2 .npc2-dl-btn { display:block; width:100%; background:var(--accent-bg); color:var(--accent-text); border:1px solid var(--accent); padding:7px; margin-top:8px; border-radius:6px; font-size:.75rem; font-weight:bold; cursor:pointer; }',
    '.npccard.npc2 .npc2-dl-btn:hover { filter:brightness(.97); }',
    '.npccard.npc2 .npc2-line { font-size:1rem; font-weight:bold; color:#b58900; margin:6px 0; }',
    '.npccard.npc2 .npc2-skills { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0 4px 0; }',
    '.npccard.npc2 .npc2-pill { background:#ffffff; border:1px solid #d6d6d6; border-radius:14px; padding:5px 13px; font-size:.9rem; color:#1c1c1f; }',
    '.npccard.npc2 .npc2-pill b { color:#b58900; }',
    '.npccard.npc2 .npc2-deg { color:#8a8a96; font-size:.78rem; }',
    '.npccard.npc2 .npc2-used { color:#0d47a1; font-size:.72rem; }',
    '.npccard.npc2 .npc2-skline { font-size:.84rem; color:#1c1c1f; margin:6px 0 0 0; }',
    '.npccard.npc2 .npc2-ab-title { font-weight:bold; color:var(--accent-text); font-size:.95rem; margin:12px 0 8px 0; }',
    '.npccard.npc2 .npc2-ab { background:#f6f6f6; border-radius:10px; padding:10px 12px; margin-bottom:8px; font-size:.86rem; line-height:1.45; color:#1c1c1f; }',
    '.npccard.npc2 .npc2-ab-name { color:#0d47a1; font-weight:bold; }',
    '.npccard.npc2 .npc2-ab-rar { color:#b58900; font-style:italic; }',
    '.npccard.npc2 .npc2-ab.class-ab { border-left:3px solid #e65100; }',
    '.npccard.npc2 .npc2-ab.thr-ab { border-left:3px solid #b58900; background:rgba(181,137,0,.06); }',
    '.npccard.npc2 .npc2-ab.empty { color:#8a8a96; font-style:italic; }',
    '.npccard.npc2 .eq-detail, .npccard.npc2 .ab-det { color:#5e5e6e; font-size:.8rem; }',
    '.npccard.npc2 .ab-exp { color:#45454f; font-size:.8rem; }',
    '.npccard.npc2 .ab-exp b { color:#33333a; }',
    '.npccard.npc2 .ab-lock { color:#e65100; font-size:.72rem; font-weight:bold; }',
    '.npccard.npc2 .ab-man { color:#8a8a96; font-size:.72rem; font-style:italic; }',
    '.npccard.npc2 .npc2-xp { margin-top:12px; text-align:center; font-weight:bold; color:var(--accent-text); background:var(--accent-bg); border:1px dashed var(--accent); border-radius:6px; padding:9px; font-size:.95rem; }',
    '.npccard.npc2 .npc2-btns { display:flex; gap:10px; margin-top:15px; }',
    '.npccard.npc2 .npc2-btn { flex:1; background:#f4f4f6; border:1px solid rgba(0,0,0,.08); color:#5e5e6e; padding:10px; border-radius:6px; font-size:.85rem; font-weight:bold; cursor:pointer; text-align:center; }',
    '.npccard.npc2 .npc2-btn.npc2-dl { background:var(--accent-bg); color:var(--accent-text); border:1px solid var(--accent); }',
    '.npccard.npc2 .npc2-btn:hover { filter:brightness(.97); }',
    '.npccard.npc2 [contenteditable="true"]:hover { outline:1px dotted var(--accent); cursor:text; }',
    '.npccard.npc2 [contenteditable="true"]:focus { outline:1.5px dashed var(--accent); background:rgba(255,255,255,.6); border-radius:4px; }'
  ].join('\n');

  function ensureNpcCardStyle() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("npc2-card-style")) return;
    var st = document.createElement("style");
    st.id = "npc2-card-style";
    st.textContent = NPC_CARD_CSS;
    document.head.appendChild(st);
  }
  globalThis.NPC_CARD_CSS = NPC_CARD_CSS;

  function renderCard(d) {
    ensureNpcCardStyle();
    // «Дух» в листе подписан «ДХВ» — как на карточке гугл-генератора
    function stLbl(s) { return s === "Дух" ? "ДХВ" : s; }
    var dmgTag = "";
    if (d.weapon && d.weapon.weaponStats) {
      var mw = /(метательное|дальнобойное|ближнее)/i.exec(String(d.weapon.weaponStats));
      if (mw) dmgTag = " • " + mw[1].toLowerCase();
    }
    var CE = ' contenteditable="true" spellcheck="false"';
    var h = '<div class="zcard npccard npc2" style="' + themeVarsFor(d.npcPath) + '">';
    h += '<div class="npc2-badge">' + esc(d.npcPath) + ' путь • Уровень ' + d.level + '</div>';
    h += '<div class="npc2-name"' + CE + '>' + esc(d.npcName) + '</div>';
    h += '<div class="npc2-sub"' + CE + '>' + (d.specName ? esc(d.typeLabel) + ': ' + esc(d.specName) + ' <span style="color:' + rarColor(d.specRarity) + '">[' + esc(d.specRarity) + ']</span>' : 'без специализации (с 10 ур.)') + '</div>';
    h += '<div class="npc2-div"></div>';
    h += '<div class="npc2-desc"' + CE + '>«' + esc(d.descText) + '»</div>';
    // стат-боксы: подпись сверху, значение с модом, серая строка «база+бонус экз.»
    h += '<div class="npc2-stats">';
    d.statOrder.forEach(function (s) {
      var eq = d.statBonus[s] || 0;
      var m = npcStatMod(d.totalStats[s]);
      h += '<div class="npc2-stat"><div class="npc2-st-lbl">' + esc(stLbl(s)) + '</div>' +
        '<div class="npc2-st-val"' + CE + '>' + d.totalStats[s] + ' <span class="npc2-st-mod">(' + (m >= 0 ? "+" : "") + m + ')</span></div>' +
        (eq > 0 ? '<div class="npc2-st-ex">(' + (d.totalStats[s] - eq) + '+' + eq + ' экз.)</div>' : '') +
        '</div>';
    });
    h += '</div>';
    // боевые параметры — отдельные плашки
    h += '<div class="npc2-vitals">';
    h += '<div class="npc2-stat"><div class="npc2-st-lbl">❤️ Хиты</div><div class="npc2-st-val"' + CE + '>' + d.hp + '</div><div class="npc2-st-ex">Живучесть+Ур.</div></div>';
    h += '<div class="npc2-stat"><div class="npc2-st-lbl">🛡️ ПЗ</div><div class="npc2-st-val"' + CE + '>' + d.totalPz + '</div><div class="npc2-st-ex">18 + мод.Стойк.' + (pzOf(d) ? " + броня " + pzOf(d) : "") + '</div></div>';
    h += '<div class="npc2-stat"><div class="npc2-st-lbl">⚡ Инициатива</div><div class="npc2-st-val"' + CE + '>+' + d.initMod + '</div><div class="npc2-st-ex">Скорость: ' + d.speed + ' м/с</div></div>';
    h += '<div class="npc2-stat"><div class="npc2-st-lbl">🟢 ' + esc(d.resourceStat) + '</div><div class="npc2-st-val"' + CE + '>' + d.resPool + '</div><div class="npc2-st-ex">СС: ' + d.resistDC + '</div></div>';
    h += '<div class="npc2-stat"><div class="npc2-st-lbl">💪 Выносливость</div><div class="npc2-st-val"' + CE + '>' + d.stamPool + '</div><div class="npc2-st-ex">&nbsp;</div></div>';
    h += '</div>';
    h += '<div class="npc2-line"' + CE + '>🗡 Атака: +' + d.attackMod + ' (' + esc(d.attackDetail) + ') • Урон: ' + esc(d.displayDamage) + dmgTag + '</div>';
    h += '<div class="npc2-line"' + CE + '>👁 Пассивное восприятие: ' + d.passivePerc + '</div>';
    // навыки — белые пилюли, бонус золотым
    var skDeg = function (b) { return b >= 15 ? "Эксперт" : (b >= 10 ? "Опытный" : "Обученный"); };
    h += '<div class="npc2-skills">';
    d.skills.forEach(function (s) {
      var used = (s.name === d.combatSkill.name) ? ' <span class="npc2-used">→ в атаке</span>' : "";
      h += '<span class="npc2-pill"' + CE + '>' + esc(s.name) + ' <b>+' + s.bonus + '</b> <span class="npc2-deg">' + skDeg(s.bonus) + '</span>' + used + '</span>';
    });
    h += '</div>';
    h += '<div class="npc2-skline"' + CE + '>🎒 Навыков: ' + npcSkillCount(d.level) + ' • бюджет гл. 5.3: ' + npcSkillBudget(d.level) + ' очк.</div>';
    // способности: слоты + классовые + пороги
    h += '<div class="npc2-div"></div>';
    h += '<div class="npc2-ab-title">' + esc(d.abilities.label) + ' (слоты)</div>';
    var sn = 0;
    d.abilities.slots.forEach(function (ab) {
      sn++;
      if (ab._empty) { h += '<div class="npc2-ab empty">' + sn + ': — ' + (ab._reserved ? '(не используется)' : '(пусто)') + '</div>'; return; }
      h += '<div class="npc2-ab"><span class="npc2-ab-name">' + esc(ab.name) + '</span> <i class="npc2-ab-rar">(' + esc(ab.rarity) + ')</i>' + abBody(ab) + '</div>';
    });
    h += '<div class="npc2-ab-title">⭐ Классовые ' + esc(d.abilities.label.toLowerCase()) + '</div>';
    if (d.abilities.classAbilities.length > 0) {
      d.abilities.classAbilities.forEach(function (ab) {
        var man = ab._manual && !ab._milestone ? ' <span class="ab-man">✍ вручную</span>' : "";
        h += '<div class="npc2-ab class-ab"><span class="npc2-ab-name">' + esc(ab.name) + '</span> <i class="npc2-ab-rar">(' + esc(ab.rarity) + ')</i>' + man + abBody(ab) + '</div>';
      });
    } else {
      h += '<div class="npc2-ab empty">⭐ ' + (d.level >= 10 ? 'не найдены' : '— (до 10 ур.)') + '</div>';
    }
    if (d.thresholdAb.length > 0) {
      d.thresholdAb.forEach(function (t) {
        h += '<div class="npc2-ab thr-ab">◈ ' + esc(t.stat) + ' ' + t.thr + ' — <b>«' + esc(t.name) + '»</b> <i>(' + esc(t.kind) + ')</i><br><span class="eq-detail">' + esc(t.text) + '</span></div>';
      });
    }
    // снаряжение — карточки предметов с кнопкой PNG (как в гугл-генераторе)
    h += '<div class="npc2-div"></div>';
    h += '<div class="npc2-ab-title">🎒 Экипировка и инвентарь</div>';
    if (d.weapon) {
      h += '<div class="npc2-itemcard" style="border-color:' + rarColor(d.weapon.rarity) + '">' +
        '⚔️ <span class="npc2-ab-name">' + esc(d.weapon.name) + '</span> <i class="npc2-ab-rar">(' + esc(d.weapon.rarity) + ')</i> — ' + esc(d.displayDamage) +
        (d.weapon.weaponStats ? '<br><span class="eq-detail">' + esc(d.weapon.weaponStats) + '</span>' : "") +
        '<button class="npc2-dl-btn" type="button">📷 PNG</button></div>';
    } else {
      h += '<div class="npc2-ab">⚔️ Безоружный (Драка): ' + esc(d.displayDamage) + '</div>';
    }
    if (d.bodyArmor) {
      h += '<div class="npc2-itemcard" style="border-color:' + rarColor(d.bodyArmor.rarity) + '">' +
        '🛡️ <span class="npc2-ab-name">' + esc(d.bodyArmor.name) + '</span> <i class="npc2-ab-rar">(' + esc(d.bodyArmor.rarity) + ')</i> — ' + esc(d.bodyArmor.armorBonus) +
        '<button class="npc2-dl-btn" type="button">📷 PNG</button></div>';
    } else {
      h += '<div class="npc2-ab">🛡️ Без брони</div>';
    }
    if (d.npcArtifacts.length > 0) {
      d.npcArtifacts.forEach(function (a) {
        h += '<div class="npc2-itemcard" style="border-color:' + rarColor(a.rarity) + '">' +
          '✨ <span class="npc2-ab-name">' + esc(a.name) + '</span> <i class="npc2-ab-rar">(' + esc(a.rarity) + ', ' + esc(a.slot || "—") + ')</i>' +
          '<br><span class="eq-detail">' + esc(a.effectLabel) + ': ' + esc((a.ability && a.ability.found) ? (a.ability.name + ' — ' + a.ability.effect) : (a.effect || "—")) + '</span>' +
          (a.damage ? '<br><span class="eq-detail">Урон: ' + esc(a.damage) + '</span>' : (a.characteristics && a.characteristics !== "—" ? '<br><span class="eq-detail">' + esc(a.characteristics) + '</span>' : "")) +
          '<button class="npc2-dl-btn" type="button">📷 PNG</button></div>';
      });
    }
    d.slotEquips.forEach(function (e) {
      h += '<div class="npc2-itemcard" style="border-color:' + rarColor(e.item.rarity) + '">' +
        '• <b>' + esc(e.slot) + ':</b> <span style="color:' + rarColor(e.item.rarity) + '">' + esc(e.item.name) + '</span> <i class="npc2-ab-rar">(' + esc(e.item.rarity) + ')</i>' +
        (e.item.characteristics && e.item.characteristics !== "—" ? '<br><span class="eq-detail">' + esc(e.item.characteristics) + '</span>' : "") +
        '<button class="npc2-dl-btn" type="button">📷 PNG</button></div>';
    });
    if (d.extras.length > 0) {
      h += '<div class="npc2-ab">🎒 Инвентарь: ' + d.extras.map(function (i) { return esc(i.name) + ' <i>(' + esc(i.rarity) + ')</i>'; }).join("; ") + '</div>';
    }
    // награда
    h += '<div class="npc2-xp"' + CE + '>💎 Награда: ~' + d.xpReward + ' опыта' + (d.hasPearl ? ' • Жемчуг: ' + esc(d.pearlStr) + ' ОР' : ' • Жемчуга нет (до 10 ур.)') + '</div>';
    h += '<div class="npc2-btns"><button class="npc2-btn npc2-dl ic-png" type="button">📷 Скачать PNG</button></div>';
    h += '</div>';
    return h;
  }

  function pzOf(d) {
    var pz = 0;
    if (d.bodyArmor) pz += d.bodyArmor.armorValue || 0;
    return pz;
  }

  // ---------- UI ----------
  if (typeof document !== "undefined" && document.getElementById) {
    var elPath = document.getElementById("npcPath");
    var elLvl = document.getElementById("npcLvl");
    var elCls = document.getElementById("npcClass");
    var elSpecRar = document.getElementById("npcSpecRar");
    var elEquipRar = document.getElementById("npcEquipRar");
    var elSlots = document.getElementById("npcSlots");
    var elExtras = document.getElementById("npcExtras");
    var elAbSlots = document.getElementById("npcAbSlots");
    var elArtRar = document.getElementById("npcArtRar");
    var elArtCount = document.getElementById("npcArtCount");
    var elMs = document.getElementById("npcMilestones");
    var elSkills = document.getElementById("npcSkillsIn");
    var elPref = document.getElementById("npcPrefStat");
    var elCard = document.getElementById("npcCardSlot");
    var elStatus = document.getElementById("npcStatus");
    var elChest = document.getElementById("npcChestList");
    var btnGo = document.getElementById("btnNpcFull");
    // кнопку имени btnNpcName обслуживает npc-names.js — здесь не дублируем.

    // классы/модели/виды — из листов + реестра (после распаковки сидов)
    if (elCls) {
      var fillCls = function () {
        var specs;
        try { specs = getNPCSpecializations(); } catch (eSpecs) { return; }
        var cur = elPath.value || "Магический";
        elCls.innerHTML = '<option value="Случайный">Случайный</option>';
        (specs[cur] || []).forEach(function (c) {
          var o = document.createElement("option");
          o.value = c; o.textContent = c;
          elCls.appendChild(o);
        });
      };
      (globalThis.ABILITY_SEEDS_READY || Promise.resolve()).then(fillCls);
      elPath.addEventListener("change", fillCls);
    }

    function generate() {
      var ready = globalThis.ABILITY_SEEDS_READY || Promise.resolve();
      ready.then(function () {
        if (globalThis.ABILITY_SEEDS_ERROR) {
          elStatus.textContent = "Ошибка распаковки листов способностей: " + globalThis.ABILITY_SEEDS_ERROR;
          return;
        }
        if (!globalThis.UM_ABILITY_SEED || !globalThis.TECH_ABILITY_SEED || !globalThis.DNA_ABILITY_SEED) {
          elStatus.textContent = "Листы способностей (ability-*.js) не загрузились — обнови страницу.";
          return;
        }
        generateNow();
      });
    }

    function generateNow() {
      var d = generateNPCWeb({
        level: elLvl.value, path: elPath.value, cls: elCls ? elCls.value : "Случайный",
        specRarity: elSpecRar ? elSpecRar.value : "Случайно",
        equipRarity: elEquipRar ? elEquipRar.value : "Случайно",
        slots: elSlots ? elSlots.value : "3", extras: elExtras ? elExtras.value : "2",
        abSlots: elAbSlots ? elAbSlots.value : "3",
        milestones: elMs ? elMs.value : "Случайно",
        skills: elSkills ? elSkills.value : "",
        artRarity: elArtRar ? elArtRar.value : "Случайно",
        artCount: elArtCount ? elArtCount.value : "1",
        preferredStat: elPref ? elPref.value : "Случайная"
      });
      elCard.innerHTML = renderCard(d);
      elCard.hidden = false;
      // PNG
      var btnPng = elCard.querySelector(".ic-png");
      if (btnPng) {
        btnPng.addEventListener("click", function () {
          if (typeof window.html2canvas === "undefined") {
            elStatus.textContent = "Библиотека PNG ещё не загрузилась — проверь интернет и обнови страницу.";
            return;
          }
          var cardEl = elCard.querySelector(".zcard");
          if (!cardEl) return;
          btnPng.disabled = true;
          var old = btnPng.textContent;
          btnPng.textContent = "Готовим PNG…";
          window.html2canvas(cardEl, { backgroundColor: null, scale: 2, // v9.5: кнопки сохранения не попадают в PNG — удаляем их в клоне карточки
            onclone: function (doc) { var b5 = doc.querySelectorAll("button.ic-png, button.npc2-dl-btn"); for (var i5 = 0; i5 < b5.length; i5++) { var w5 = b5[i5].closest(".npc2-btns") || b5[i5]; if (w5 && w5.parentNode) w5.parentNode.removeChild(w5); } } }).then(function (canvas) {
            var link = document.createElement("a");
            link.download = (d.npcName || "npc").replace(/["'«»]/g, "") + ".png";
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
      // сундук (последние 20 записей)
      if (elChest) {
        var ch = "";
        for (var c = NPC_CHEST.length - 1; c >= Math.max(0, NPC_CHEST.length - 20); c--) {
          var r = NPC_CHEST[c];
          ch += '<li><b>' + esc(r.name) + '</b> — ' + esc(r.path) + ' • ' + esc(r.spec) + ' • ур. ' + r.level +
                ' • Хиты ' + r.hp + ' • ПЗ ' + r.pz + ' • ' + esc(r.specRarity) + '</li>';
        }
        elChest.innerHTML = ch;
      }
      var warnText = d.warns.length ? " • ⚠ " + d.warns.join(" | ").replace(/\n/g, " ") : "";
      elStatus.textContent = "Готово: " + d.npcName + " • " + d.npcPath + " путь • ур. " + d.level +
        " • способностей: " + (d.abilities.slots.filter(function (a) { return !a._empty; }).length + d.abilities.classAbilities.length) +
        " • предметов: " + d.allItems.length + " • артефактов: " + d.npcArtifacts.length + warnText;
      elCard.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    // PNG у каждой карточки предмета/артефакта (делегирование — как в гугл-генераторе)
    if (elCard) {
      elCard.addEventListener("click", function (ev) {
        var btn = ev.target.closest(".npc2-dl-btn");
        if (!btn) return;
        var cardEl = btn.closest(".npc2-itemcard");
        if (!cardEl) return;
        if (typeof window.html2canvas === "undefined") {
          elStatus.textContent = "Библиотека PNG ещё не загрузилась — проверь интернет и обнови страницу.";
          return;
        }
        btn.disabled = true;
        var old = btn.textContent;
        btn.textContent = "Готовим PNG…";
        var nameEl = cardEl.querySelector(".npc2-ab-name");
        var fname = ((nameEl ? nameEl.textContent : "предмет") || "предмет").replace(/["'«»]/g, "") + ".png";
        window.html2canvas(cardEl, { backgroundColor: null, scale: 2, // v9.5: кнопка сохранения не попадает в PNG — удаляем её в клоне карточки
          onclone: function (doc) { var b5 = doc.querySelectorAll("button.ic-png, button.npc2-dl-btn"); for (var i5 = 0; i5 < b5.length; i5++) { var w5 = b5[i5].closest(".npc2-btns") || b5[i5]; if (w5 && w5.parentNode) w5.parentNode.removeChild(w5); } } }).then(function (canvas) {
          var link = document.createElement("a");
          link.download = fname;
          link.href = canvas.toDataURL("image/png");
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }).finally(function () {
          btn.disabled = false;
          btn.textContent = old;
        });
      });
    }

    if (btnGo) btnGo.addEventListener("click", generate);
  }

  globalThis.NPC_GENERATE_WEB = generateNPCWeb;
  globalThis.NPC_RENDER_CARD = renderCard;
})();
