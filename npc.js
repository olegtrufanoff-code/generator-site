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
    // v9.6: содержимое КАЖДОГО слота выбирается из списка: «Случайно»/пусто —
    // случайный добор, «Не используется» — пустой слот, имя — РУЧНАЯ способность
    // (buildManualAbilitySlots npc-core3, v7.5/v7.9). Без выбора — как раньше.
    var slotPicks = Array.isArray(inp.slotPicks)
      ? inp.slotPicks.slice(0, 5).map(function (s) { return String(s == null ? "" : s).trim(); })
      : ["", "", "", "", ""];
    while (slotPicks.length < 5) slotPicks.push("");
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
    if (!npcPath) npcPath = (validPaths.indexOf(pathRaw) !== -1) ? pathRaw : validPaths[Math.floor(Math.random() * 3)];

    // способности роллятся ОДИН раз и ДО выбора класса (v7.1)
    if (!abPools) abPools = loadNPCAbilityPools(null, npcPath, level);
    // v10.2: подпись вехи — всегда по пути NPC. В данных листов встречаются
    // чужие метки («Классовое» на листе ДНК) — на карточке должна быть своя
    // форма: Классовое/Моделевое/Видовое, при достижении N уровня.
    (function () {
      var adj = npcPath === "Магический" ? "Классовое" : (npcPath === "Технологический" ? "Моделевое" : "Видовое");
      ["allPool", "universalPool", "classPool"].forEach(function (pk) {
        ((abPools && abPools[pk]) || []).forEach(function (ab) {
          if (ab.lock && ab.lockNote) ab.lockNote = adj + ", при достижении " + ab.lock + " уровня";
        });
      });
    })();
    var manualAbWarns = [];
    var manualAbPick = buildManualAbilitySlots(abPools, slotPicks.slice(0, abSlotsTotal), abSlotsTotal);
    var abilitySlots = manualAbPick.slots;
    if (manualAbPick.missing.length > 0) {
      manualAbWarns.push("Слоты: на листе «" + (abPools.source || "—") + "» не найдено: " + manualAbPick.missing.join("; ") + " — выдано случайное.");
    }
    if (manualAbPick.dupes.length > 0) {
      manualAbWarns.push("Слоты: дубликат(ы) заменены случайным: " + manualAbPick.dupes.join("; "));
    }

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
    // v10.0: вехи — ЧЕКБОКСЫ порогов «есть / нет» (25/50/100) без выбора
    // умений-вех: inp.milestoneFlags = {25:bool, 50:bool, 100:bool}.
    // Отмеченный порог → mode "auto" (авто-вехи этого порога из пула класса,
    // npcMilestoneAbilities §2), неотмеченный → mode "off" (веха подавлена,
    // классовый слот порога не расходуется — classAbilityCountMs).
    // Без flags — старый разбор строки (npcMilestoneSetting, v8.19).
    var msFlagsIn = (inp.milestoneFlags && typeof inp.milestoneFlags === "object") ? inp.milestoneFlags : null;
    var msFlagCfg = function (T) {
      return (msFlagsIn[T] === true || msFlagsIn[String(T)] === true) ? { mode: "auto" } : { mode: "off" };
    };
    var msSettings = msFlagsIn
      ? { 25: msFlagCfg(25), 50: msFlagCfg(50), 100: msFlagCfg(100) }
      : { 25: npcMilestoneSetting(msRaw), 50: npcMilestoneSetting(msRaw), 100: npcMilestoneSetting(msRaw) };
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
    var classAbFinal = rollNPCClassAbilities(abPools, specName, level, specRarity, msLeft);
    var msAdd = milestones.filter(function (m) {
      return !classAbFinal.some(function (a) { return normAbilityKey(a.name) === normAbilityKey(m.name); });
    });
    if (msAdd.length > 0) classAbFinal = msAdd.concat(classAbFinal);
    var abilities = { label: abPools.label, slots: abilitySlots, classAbilities: classAbFinal, source: abPools.source };

    // v9.9: предметы-синергии («Кристальный фокус (синергия: …)») убраны из
    // выдачи NPC по правке хозяина — лишний шум в экипировке и сундуке.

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
    '.npccard.npc2 .npc2-itemcard { background:var(--card-bg-gradient,#fff); color:#1c1c1f; border:2px solid var(--rarity-color,#d6d6d6); border-radius:14px; box-shadow:0 3px 14px var(--rarity-glow,rgba(0,0,0,.1)); padding:16px 18px; margin-bottom:12px; }',
    '.npccard.npc2 .npc2-itemcard .zname { font-size:1.25rem; margin-bottom:2px; }',
    '.npccard.npc2 .npc2-itemcard .ic-desc { margin-bottom:6px; }',
    '.npccard.npc2 .npc2-itemcard .ic-combat { font-size:.95rem; margin:4px 0; }',
    '.npccard.npc2 .npc2-itemcard .ic-png { margin-top:10px; padding:7px; font-size:.75rem; }',
    '.npccard.npc2 .npc2-line { font-size:1rem; font-weight:bold; color:#b58900; margin:6px 0; }',
    '.npccard.npc2 .npc2-skills { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0 4px 0; }',
    '.npccard.npc2 .npc2-pill { background:#ffffff; border:1px solid #d6d6d6; border-radius:14px; padding:5px 13px; font-size:.9rem; color:#1c1c1f; }',
    '.npccard.npc2 .npc2-pill b { color:#b58900; }',
    '.npccard.npc2 .npc2-deg { color:#8a8a96; font-size:.78rem; }',
    '.npccard.npc2 .npc2-used { color:#0d47a1; font-size:.72rem; }',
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
    '.npccard.npc2 [contenteditable="true"]:focus { outline:1.5px dashed var(--accent); background:rgba(255,255,255,.6); border-radius:4px; }',
    // v10.1: «Лист А4» — компактные строки предметов вместо карточек
    '.npccard.npc2 .a4-item { font-size:.88rem; color:#1c1c1f; padding:7px 2px; border-bottom:1px dotted rgba(0,0,0,.14); line-height:1.4; }',
    '.npccard.npc2 .a4-item b { color:#0d47a1; }',
    '.npccard.npc2 .a4-item .ic-ab-rar { color:#b58900; font-style:italic; }'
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
  globalThis.NPC_ENSURE_CARD_STYLE = ensureNpcCardStyle; // v9.8: зомби/звери подключают CSS листа NPC

  // v9.7: шкала-трекер ресурса — клик по клетке отмечает трату (как у зомби и животных)
  function resTrackHtml(label, pool) {
    var max = Math.max(1, Math.floor(Number(pool) || 0));
    var cells = "";
    for (var i = 1; i <= max; i++) cells += '<span class="rt-cell" data-rt="1">' + i + '</span>';
    return '<div class="res-track"><span class="rt-lbl">' + label + ':</span>' + cells + '</div>';
  }

  // v9.9: пул ресурса — ячейка листа NPC («Пункты выносливости / духа»):
  // подпись, белый бокс с числом (contenteditable) и полоса-трекер вместо
  // шкалы из номеров. Клик по полосе тратит 1, Alt/Shift+клик возвращает.
  function poolCellHtml(label, pool) {
    var max = Math.max(1, Math.floor(Number(pool) || 0));
    return '<div class="pool-cell"><span class="pool-lbl">' + label + '</span>' +
      '<div class="pool-row">' +
      '<span class="pool-val" contenteditable="true" spellcheck="false" data-max="' + max + '">' + max + '</span>' +
      '<span class="pool-track"><span class="pool-fill" style="width:100%"></span></span>' +
      '</div></div>';
  }
  function resGenitive(s) {
    var map = { "Дух": "духа", "Энергия": "энергии", "Биоэнергия": "биоэнергии" };
    return map[s] || ("ресурса (" + s + ")");
  }

  function renderCard(d, opts) {
    ensureNpcCardStyle();
    // v10.1: opts.a4 — «Лист А4»: предметы компактными строками вместо карточек
    var a4Mode = !!(opts && opts.a4);
    // v9.6: подпись характеристики — как в системе: «Дух» (без листовой аббревиатуры)
    function stLbl(s) { return s; }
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
    // v9.9: раскладка листа NPC — боевые параметры ПЕРВОЙ строкой, затем
    // статы двумя строками по 5 ячеек, затем пулы строкой ячеек (не шкалой):
    //   1: Хиты · ПЗ · Скорость · Инициатива
    //   2: Живучесть · Стойкость · Восприятие · Ловкость · Мудрость
    //   3: Сила · Выносливость · Интеллект · ресурс пути (Дух/…) · Харизма
    //   4: Пункты выносливости · Пункты духа (ячейки с полосой, как на листе)
    function statCellHtml(s) {
      var eq = d.statBonus[s] || 0;
      var m = npcStatMod(d.totalStats[s]);
      return '<div class="stat"><div class="stat-name">' + esc(s) + '</div>' +
        '<div class="stat-val"' + CE + '>' + (m >= 0 ? "+" : "−") + Math.abs(m) + '</div>' +
        '<div class="stat-mod"' + CE + '>' + d.totalStats[s] +
        (eq > 0 ? ' (' + (d.totalStats[s] - eq) + '+' + eq + ' экз.)' : '') + '</div>' +
        '</div>';
    }
    h += '<div class="vitals">';
    h += '<div class="vital"><span class="v-label">❤️ Хиты</span><span class="v-val"' + CE + '>' + d.hp + '</span></div>';
    h += '<div class="vital"><span class="v-label">🛡️ ПЗ</span><span class="v-val"' + CE + '>' + d.totalPz + '</span></div>';
    h += '<div class="vital"><span class="v-label">🚶 Скорость</span><span class="v-val"' + CE + '>' + d.speed + ' м/с</span></div>';
    h += '<div class="vital"><span class="v-label">⚡ Инициатива</span><span class="v-val"' + CE + '>+' + d.initMod + '</span></div>';
    // v10.0: пассивное восприятие — ячейкой в первой строке (а не строкой ниже)
    h += '<div class="vital"><span class="v-label">👁 Пассивное восприятие</span><span class="v-val"' + CE + '>' + d.passivePerc + '</span></div>';
    h += '</div>';
    h += '<div class="statgrid">';
    ["Живучесть", "Стойкость", "Восприятие", "Ловкость", "Мудрость"].forEach(function (s) { h += statCellHtml(s); });
    h += '</div>';
    h += '<div class="statgrid" style="margin-bottom:0">';
    ["Сила", "Выносливость", "Интеллект", d.resourceStat, "Харизма"].forEach(function (s) { h += statCellHtml(s); });
    h += '</div>';
    h += '<div class="pool-grid">';
    h += poolCellHtml('Пункты выносливости', d.stamPool);
    h += poolCellHtml('Пункты ' + resGenitive(d.resourceStat), d.resPool);
    h += '</div>';
    h += '<div class="npc2-line"' + CE + '>🗡 Атака: +' + d.attackMod + ' (' + esc(d.attackDetail) + ') • Урон: ' + esc(d.displayDamage) + dmgTag + '</div>';
    // навыки — белые пилюли, бонус золотым
    var skDeg = function (b) { return b >= 15 ? "Эксперт" : (b >= 10 ? "Опытный" : "Обученный"); };
    h += '<div class="npc2-skills">';
    d.skills.forEach(function (s) {
      var used = (s.name === d.combatSkill.name) ? ' <span class="npc2-used">→ в атаке</span>' : "";
      h += '<span class="npc2-pill"' + CE + '>' + esc(s.name) + ' <b>+' + s.bonus + '</b> <span class="npc2-deg">' + skDeg(s.bonus) + '</span>' + used + '</span>';
    });
    h += '</div>';
    // способности: слоты + классовые + пороги
    h += '<div class="npc2-div"></div>';
    h += '<div class="section-title">' + esc(d.abilities.label) + ' (слоты)</div>';
    var sn = 0;
    d.abilities.slots.forEach(function (ab) {
      sn++;
      if (ab._empty) { h += '<div class="npc2-ab empty">' + sn + ': — ' + (ab._reserved ? '(не используется)' : '(пусто)') + '</div>'; return; }
      // v9.9: пометка «✍ вручную» убрана со строк умений (правка хозяина)
      h += '<div class="npc2-ab"><span class="npc2-ab-name">' + esc(ab.name) + '</span> <i class="npc2-ab-rar">(' + esc(ab.rarity) + ')</i>' + abBody(ab) + '</div>';
    });
    h += '<div class="section-title">⭐ Классовые ' + esc(d.abilities.label.toLowerCase()) + '</div>';
    if (d.abilities.classAbilities.length > 0) {
      d.abilities.classAbilities.forEach(function (ab) {
        h += '<div class="npc2-ab class-ab"><span class="npc2-ab-name">' + esc(ab.name) + '</span> <i class="npc2-ab-rar">(' + esc(ab.rarity) + ')</i>' + abBody(ab) + '</div>';
      });
    } else {
      h += '<div class="npc2-ab empty">⭐ ' + (d.level >= 10 ? 'не найдены' : '— (до 10 ур.)') + '</div>';
    }
    if (d.thresholdAb.length > 0) {
      d.thresholdAb.forEach(function (t) {
        h += '<div class="npc2-ab thr-ab">◈ ' + esc(t.stat) + ' ' + t.thr + ' — <b>«' + esc(t.name) + '»</b> <i>(' + esc(t.kind) + ')</i><br><span class="eq-detail">' + esc(t.text) + '</span></div>';
      });
    }
    // снаряжение — карточки предметов в ТОЧНОМ дизайне генератора предметов
    // (items.js renderItemCard / .icard v7.7): бейдж редкости, имя, «Уровень 1»,
    // подстрока «путь • тип • слот», описание, урон/ПЗ, 🧪 эффект, ✨ «Даёт …».
    // v9.8: рендер — самой ITEMS_RENDER_CARD, карточки неотличимы от вкладки
    // «🎒 Предметы»; инвентарь (рюкзак) — такими же карточками.
    function itemCardVars(rarity) {
      var vars = (globalThis.ITEM_RARITY_VARS || {})[String(rarity || "").trim()];
      return vars || "--rarity-color:#7e7e8e;--rarity-glow:rgba(126,126,142,.2);--rarity-bg:#e4e4e9;--rarity-text-color:#4e4e5a;--card-bg-gradient:linear-gradient(135deg,#ffffff 0%,#f4f4f6 100%);";
    }
    function npcIcard(o) {
      var icard = {
        name: o.name, rarity: o.rarity || "Обычная",
        path: o.path || "", type: o.type || "", slot: o.slot || "—",
        level: 1, note: o.desc || "",
        dmg: o.dmg || "", stats: o.stats || "", pz: o.pz || "",
        eff: o.eff || "", bonuses: o.bonuses || []
      };
      if (typeof globalThis.ITEMS_RENDER_CARD === "function") {
        return '<div class="npc-item">' + globalThis.ITEMS_RENDER_CARD(icard) + '</div>';
      }
      // v10.1: «Лист А4» — предметы компактными строками вместо карточек
      if (a4Mode) {
        var bits = [];
        if (o.dmg) bits.push("урон: " + o.dmg);
        if (o.stats) bits.push(o.stats);
        if (o.pz) bits.push("ПЗ: " + o.pz);
        if (o.eff) bits.push(o.eff);
        var bl = (o.bonuses || []).map(function (b) { return "+" + b.v + " " + b.stat; }).join(", ");
        if (bl) bits.push("Даёт " + bl);
        return '<div class="a4-item"><b>' + esc(o.name) + '</b> <i class="ic-ab-rar">[' + esc(o.rarity || "Обычная") + ']</i>' +
          (o.type ? ' — ' + esc(o.type) + (o.slot && o.slot !== "—" ? " (" + esc(o.slot) + ")" : "") : '') +
          (bits.length ? ' • ' + bits.join(" • ") : '') + '</div>';
      }
      // фолбэк (ядро предметов не загрузилось) — компактная карточка
      var c = '<div class="npc2-itemcard" style="' + itemCardVars(o.rarity) + '">';
      c += '<div class="ic-rar">' + esc(o.rarity || "Обычная") + '</div>';
      c += '<div class="zname"' + CE + '>' + esc(o.name) + '</div>';
      if (o.sub) c += '<div class="zsub">' + esc(o.sub) + '</div>';
      c += '<div class="ic-div"></div>';
      if (o.desc) c += '<div class="ic-desc">«' + esc(o.desc) + '»</div>';
      if (o.dmg) c += '<div class="ic-combat"' + CE + '>⚔️ Урон: ' + esc(o.dmg) + '</div>';
      if (o.stats) c += '<div class="ic-stats">📊 ' + esc(o.stats) + '</div>';
      if (o.pz) c += '<div class="ic-combat"' + CE + '>🛡️ Защита (ПЗ): ' + esc(o.pz) + '</div>';
      if (o.eff) c += '<div class="ic-combat"' + CE + '>🧪 ' + esc(o.eff) + '</div>';
      if (o.char) c += '<div class="ic-char"' + CE + '>✨ ' + esc(o.char) + '</div>';
      c += '<button class="ic-png" type="button">📷 PNG</button>';
      c += '</div>';
      return '<div class="npc-item">' + c + '</div>';
    }
    // характеристики «Даёт +X к …» → бонусы карточки предметов; текст эффекта
    // (расходники) — в 🧪-строку. Разбирает npcArtifactStatBonuses (ядро NPC).
    function bonusesOf(it) {
      var list = (it && it.statBonuses && it.statBonuses.length) ? it.statBonuses : null;
      if (!list && it && it.characteristics && it.characteristics !== "—" &&
          typeof npcArtifactStatBonuses === "function") {
        list = npcArtifactStatBonuses(it.characteristics);
      }
      // v9.9: нормализация форм — {stat, val} (npcArtifactStatBonuses) и
      // {stat, v} (items-core) приводятся к {stat, v}; иначе карточка печатает «+undefined»
      var out = list || [];
      return out.map(function (b) {
        if (!b || typeof b !== "object") return { stat: String(b || ""), v: 0 };
        var v = (b.v != null) ? b.v : ((b.val != null) ? b.val : ((b.value != null) ? b.value : (b.bonus != null ? b.bonus : 0)));
        return { stat: b.stat || b.name || "", v: Number(v) || 0 };
      }).filter(function (b) { return b.stat && b.v > 0; });
    }
    function effTextOf(it) {
      if (!it || !it.characteristics || it.characteristics === "—") return "";
      var bonusLike = /^Даёт\b/i.test(String(it.characteristics).trim());
      if (bonusLike) return ""; // уйдёт в «✨ Даёт …» через бонусы
      if (it.type === "Расходник" || bonusesOf(it).length === 0) return String(it.characteristics);
      return "";
    }
    h += '<div class="npc2-div"></div>';
    h += '<div class="section-title">🎒 Экипировка и инвентарь</div>';
    if (d.weapon) {
      h += npcIcard({
        rarity: d.weapon.rarity, name: d.weapon.name,
        path: d.weapon.path || "", type: "Оружие", slot: d.weapon.slot || "—",
        desc: d.weapon.description, dmg: d.displayDamage, stats: d.weapon.weaponStats
      });
    } else {
      h += '<div class="npc2-ab">⚔️ Безоружный (Драка): ' + esc(d.displayDamage) + '</div>';
    }
    if (d.bodyArmor) {
      h += npcIcard({
        rarity: d.bodyArmor.rarity, name: d.bodyArmor.name,
        path: d.bodyArmor.path || "", type: "Броня", slot: d.bodyArmor.slot || "—",
        desc: d.bodyArmor.description, pz: d.bodyArmor.armorBonus,
        bonuses: bonusesOf(d.bodyArmor)
      });
    } else {
      h += '<div class="npc2-ab">🛡️ Без брони</div>';
    }
    d.npcArtifacts.forEach(function (a) {
      var eff = (a.effectLabel ? a.effectLabel + ": " : "") +
        ((a.ability && a.ability.found) ? (a.ability.name + " — " + a.ability.effect) : (a.effect || "—"));
      h += npcIcard({
        rarity: a.rarity, name: a.name,
        path: a.path || "", type: "Артефакт", slot: a.slot || "—",
        desc: a.description, dmg: a.damage && a.damage !== "—" ? a.damage : "",
        eff: eff, bonuses: npcArtifactStatBonuses(a.characteristics || "")
      });
    });
    d.slotEquips.forEach(function (e) {
      h += npcIcard({
        rarity: e.item.rarity, name: e.item.name,
        path: e.item.path || "", type: e.item.type || "", slot: e.item.slot || "—",
        desc: e.item.description,
        dmg: e.item.damage && e.item.damage !== "—" ? e.item.damage : "",
        stats: e.item.weaponStats || "",
        pz: e.item.armorBonus && e.item.armorBonus !== "—" ? e.item.armorBonus : "",
        bonuses: bonusesOf(e.item), eff: effTextOf(e.item)
      });
    });
    d.extras.forEach(function (i) {
      h += npcIcard({
        rarity: i.rarity, name: i.name,
        path: i.path || "", type: i.type || "", slot: i.slot || "—",
        desc: i.description,
        dmg: i.damage && i.damage !== "—" ? i.damage : "",
        stats: i.weaponStats || "",
        pz: i.armorBonus && i.armorBonus !== "—" ? i.armorBonus : "",
        bonuses: bonusesOf(i), eff: effTextOf(i)
      });
    });
    // награда
    h += '<div class="npc2-xp"' + CE + '>💎 Награда: ~' + d.xpReward + ' опыта' + (d.hasPearl ? ' • Жемчуг: ' + esc(d.pearlStr) + ' ОР' : ' • Жемчуга нет (до 10 ур.)') + '</div>';
    h += '<div class="npc2-btns"><button class="ic-col npc2-dl-btn" type="button" title="В коллекцию">★</button><button class="npc2-btn npc2-dl ic-png" type="button">📷 Скачать PNG</button>' +
      '<button class="npc2-btn npc2-a4" type="button">📄 Лист А4 (без предметов)</button></div>';
    h += '</div>';
    return h;
  }

  function pzOf(d) {
    var pz = 0;
    if (d.bodyArmor) pz += d.bodyArmor.armorValue || 0;
    return pz;
  }

  // ---------- v9.6: БАЛАНС СИЛЫ ОРУЖИЯ NPC ----------
  // Тот же механизм, что в генераторе предметов (itSwapWeaponRowForRarity,
  // items-core3): база оружия подбирается ПОД редкость — Обычная = слабое
  // (1к6-2/1к6-1), Легендарная/Уникальная = самое сильное из пула пути.
  // Раньше «Пистолет» мог выпасть Легендарным, а «Плазменная винтовка» —
  // Обычным: разница сводилась к бонусу +0…+6.
  // resolveItemRarity("Ровно N") закрепляет редкость, чтобы подбор базы и
  // сборка предмета гарантированно совпали.
  function npcWeaponBaseForRarity(npcPath, rarityName, excludeNames) {
    if (typeof scLoad !== "function" || typeof itWeaponPowerBand !== "function" ||
        typeof IT_WEAPON_BAND_PREF === "undefined") return null;
    var rIdx = NPC_RARITY_NAMES.indexOf(rarityName);
    if (rIdx < 0) return null;
    var pref = IT_WEAPON_BAND_PREF[rIdx] || [];
    if (pref.length === 0) return null;
    var pool = scLoad().items.filter(function (r) {
      return String(r.type) === "Оружие" && !(typeof itForbiddenName === "function" && itForbiddenName(r.name)) && !r._synth;
    });
    var used = {};
    (excludeNames || []).forEach(function (n) { used[String(n).toLowerCase()] = 1; });
    var samePath = pool.filter(function (r) { return r.path === npcPath; });
    var srcs = [samePath, pool];
    for (var t = 0; t < srcs.length; t++) {
      for (var b = 0; b < pref.length; b++) {
        var hits = srcs[t].filter(function (r) {
          var prof = itWeaponProfile(r.name);
          var band = prof ? itWeaponPowerBand(prof.dmg)
            : itWeaponPowerBand(itCapWildDmg(r.dmgPz || "1к6", 0, r.name + " " + (r.desc || "")));
          if (band !== pref[b]) return false;
          if (prof && prof.minRar && prof.minRar > rIdx) return false;
          if (used[String(r.name).toLowerCase()]) return false;
          return true;
        });
        if (hits.length > 0) {
          var row = hits[Math.floor(Math.random() * hits.length)];
          return {
            id: "seed", name: row.name, gender: row.gender || "м", type: row.type,
            slot: row.slot || "—", path: row.path || "", desc: row.desc || "",
            stat: row.stat || "", stat2: row.stat2 || "",
            mechanicType: row.mech || "", baseVal: row.dmgPz || "", universalProp: row.uni || ""
          };
        }
      }
    }
    return null;
  }
  (function () {
    if (typeof rollNPCItem !== "function" || typeof npcBuildItemFromBase !== "function" ||
        typeof resolveItemRarity !== "function" || typeof itSwapWeaponRowForRarity === "undefined") return;
    var coreRoll = rollNPCItem;
    rollNPCItem = function (raritySetting, npcPath, typeFilter, level, slotFilter, typeExclude, excludeNames) {
      if (typeFilter === "Оружие") {
        try {
          var pinned = resolveItemRarity(raritySetting, level || 1);
          var bp = npcWeaponBaseForRarity(npcPath, pinned, excludeNames);
          if (bp) return npcBuildItemFromBase(bp, "Ровно " + pinned, npcPath, level);
        } catch (e96) { /* фолбэк ниже — обычный ролл */ }
      }
      return coreRoll(raritySetting, npcPath, typeFilter, level, slotFilter, typeExclude, excludeNames);
    };
  })();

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
    var elMilePicker = document.getElementById("npcMilePicker");
    var elSkillsPicker = document.getElementById("npcSkillsPicker");
    var elAbSlotSels = [1, 2, 3, 4, 5].map(function (i) { return document.getElementById("npcAbSlot" + i); });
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

    // ── v9.6: списки для слотов способностей, навыков и вех ──
    // Способности пути (для 5 списков слотов): имена листа, отфильтрованные
    // по уровню (вехи с порогом выше уровня не предлагаются — как в генерации)
    function abilityChoices(path, level) {
      var pools = loadNPCAbilityPools(null, path, level);
      var names = pools.allPool.map(function (a) { return a.name; });
      names.sort(function (a, b) { return a.localeCompare(b, "ru"); });
      return names;
    }
    function fillAbSlotSelects() {
      if (!elAbSlotSels[0]) return;
      var names;
      try { names = abilityChoices(elPath.value || "Магический", parseInt(elLvl.value, 10) || 1); } catch (eAbCh) { return; }
      elAbSlotSels.forEach(function (sel) {
        if (!sel) return;
        var cur = sel.value;
        sel.innerHTML = '<option value="Случайно">🎲 Случайно</option><option value="Не используется">🚫 Не используется</option>';
        names.forEach(function (n) {
          var o = document.createElement("option");
          o.value = n; o.textContent = n;
          sel.appendChild(o);
        });
        sel.value = (cur === "Случайно" || cur === "Не используется" || names.indexOf(cur) !== -1) ? cur : "Случайно";
      });
    }
    // Вехи 25/50/100 — v10.0: ТРИ чекбокса «есть / нет» вместо списка умений.
    // Умение-веха выдаётся автоматически из пула класса того же порога.
    // Чекбокс порога выше уровня не активен (веха выдаётся на уровне порога).
    function fillMilePicker() {
      if (!elMilePicker) return;
      var lvl = parseInt(elLvl.value, 10) || 1;
      var prev = {};
      elMilePicker.querySelectorAll("input[type=checkbox]:checked").forEach(function (cb) { prev[cb.value] = 1; });
      var defs = [
        ["25", "Веха 25 уровня", "первое пороговое умение класса"],
        ["50", "Веха 50 уровня", "второе пороговое умение класса"],
        ["100", "Веха 100 уровня", "третье пороговое умение класса"]
      ];
      var h = "";
      defs.forEach(function (df) {
        var off = lvl < parseInt(df[0], 10);
        h += '<label class="npc-pick-item"><input type="checkbox" value="' + df[0] + '"' + (prev[df[0]] ? " checked" : "") + (off ? " disabled" : "") + '> <span>' + df[1] + '</span> <i>' + (off ? "уровень ниже порога" : df[2]) + '</i></label>';
      });
      elMilePicker.innerHTML = h;
    }
    // 24 навыка реестра (гл. 4.2) — чекбокс + ступень (+5/+10/+15)
    function buildSkillsPicker() {
      if (!elSkillsPicker || typeof NPC_SKILL_LIST === "undefined") return;
      var h = "";
      NPC_SKILL_LIST.forEach(function (s) {
        h += '<label class="npc-pick-item"><input type="checkbox" data-skill="' + esc(s) + '"> <span class="npc-skill-name">' + esc(s) + '</span>' +
          '<select class="npc-skill-bonus" data-for="' + esc(s) + '">' +
          '<option value="5" selected>+5</option><option value="10">+10</option><option value="15">+15</option></select></label>';
      });
      elSkillsPicker.innerHTML = h;
    }
    function refillPickers() {
      fillAbSlotSelects();
      fillMilePicker();
    }
    (globalThis.ABILITY_SEEDS_READY || Promise.resolve()).then(function () {
      try { refillPickers(); } catch (eFill) { /* сиды не готовы — списки появятся при следующем изменении */ }
    });
    buildSkillsPicker();
    if (elPath) elPath.addEventListener("change", refillPickers);
    if (elLvl) elLvl.addEventListener("change", refillPickers);

    // сбор выбора из пикеров
    function collectSlotPicks() {
      return elAbSlotSels.map(function (sel) { return sel ? String(sel.value || "") : ""; });
    }
    // v10.0: сбор вех — чекбоксы порогов {25:bool, 50:bool, 100:bool}
    function collectMilestones() {
      var flags = { 25: false, 50: false, 100: false };
      if (!elMilePicker) return flags;
      elMilePicker.querySelectorAll("input[type=checkbox]").forEach(function (cb) {
        var t = parseInt(cb.value, 10);
        if (t === 25 || t === 50 || t === 100) flags[t] = !!cb.checked;
      });
      return flags;
    }
    function collectSkills() {
      if (!elSkillsPicker) return "";
      var picked = [];
      var boxes = elSkillsPicker.querySelectorAll("input[type=checkbox]:checked");
      for (var i = 0; i < boxes.length; i++) {
        var name = boxes[i].getAttribute("data-skill");
        var sel = elSkillsPicker.querySelector('select.npc-skill-bonus[data-for="' + String(name).replace(/"/g, "\\\"" ) + '"]');
        var bonus = sel ? (parseInt(sel.value, 10) || 5) : 5;
        picked.push(name + " +" + bonus);
      }
      return picked.join("; ");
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
      // v10.2: генерация с сидом из шапки (пусто = честный случайный ролл)
      var d = WITH_SEED(SEED_CURRENT(), function () { return generateNPCWeb({
        level: elLvl.value, path: elPath.value, cls: elCls ? elCls.value : "Случайный",
        specRarity: elSpecRar ? elSpecRar.value : "Случайно",
        equipRarity: elEquipRar ? elEquipRar.value : "Случайно",
        slots: elSlots ? elSlots.value : "3", extras: elExtras ? elExtras.value : "2",
        abSlots: elAbSlots ? elAbSlots.value : "3",
        slotPicks: collectSlotPicks(),
        milestones: "",
        milestoneFlags: collectMilestones(),
        skills: collectSkills(),
        artRarity: elArtRar ? elArtRar.value : "Случайно",
        artCount: elArtCount ? elArtCount.value : "1",
        preferredStat: elPref ? elPref.value : "Случайная"
      }); });
      elCard.innerHTML = renderCard(d);
      elCard.hidden = false;
      // PNG (главная кнопка — в блоке .npc2-btns; у под-карточек предметов свои .npc2-item-png)
      var btnPng = elCard.querySelector(".npc2-btns .ic-png");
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
          window.html2canvas(cardEl, {ignoreElements: function (el) { return el && el.tagName === "BUTTON"; },  backgroundColor: null, scale: 2, // v9.5: кнопки сохранения не попадают в PNG — удаляем их в клоне карточки
            onclone: function (doc) { var b5 = doc.querySelectorAll("button"); for (var i5 = 0; i5 < b5.length; i5++) { if (b5[i5].parentNode) b5[i5].parentNode.removeChild(b5[i5]); } } }).then(function (canvas) {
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
      // v10.1: «Лист А4» — PNG карточки БЕЗ карточек предметов (лист персонажа:
      // предметы и инвентарь — компактными строками; ширина 794px = А4 при 96 dpi)
      var btnA4 = elCard.querySelector(".npc2-btn.npc2-a4");
      if (btnA4) {
        btnA4.addEventListener("click", function () {
          if (typeof window.html2canvas === "undefined") {
            elStatus.textContent = "Библиотека PNG ещё не загрузилась — проверь интернет и обнови страницу.";
            return;
          }
          var holder = document.createElement("div");
          holder.className = "card-slot";
          holder.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;";
          holder.innerHTML = renderCard(d, { a4: true });
          document.body.appendChild(holder);
          var a4El = holder.querySelector(".zcard");
          if (!a4El) { document.body.removeChild(holder); return; }
          btnA4.disabled = true;
          var oldA4 = btnA4.textContent;
          btnA4.textContent = "Готовим PNG…";
          window.html2canvas(a4El, {ignoreElements: function (el) { return el && el.tagName === "BUTTON"; },  backgroundColor: null, scale: 2,
            onclone: function (doc) { var b5 = doc.querySelectorAll("button"); for (var i5 = 0; i5 < b5.length; i5++) { if (b5[i5].parentNode) b5[i5].parentNode.removeChild(b5[i5]); } } }).then(function (canvas) {
            var link = document.createElement("a");
            link.download = (d.npcName || "npc").replace(/["'«»]/g, "") + "-A4.png";
            link.href = canvas.toDataURL("image/png");
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }).finally(function () {
            btnA4.disabled = false;
            btnA4.textContent = oldA4;
            if (holder.parentNode) holder.parentNode.removeChild(holder);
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

    // PNG у каждой карточки предмета/артефакта (делегирование — как в гугл-генераторе).
    // v9.8: карточки предметов = .zcard из ITEMS_RENDER_CARD; главный PNG карточки
    // NPC живёт в .npc2-btns — его этот обработчик не трогает.
    if (elCard) {
      elCard.addEventListener("click", function (ev) {
        var btn = ev.target.closest("button.ic-png");
        if (!btn || btn.closest(".npc2-btns")) return;
        var cardEl = btn.closest(".zcard");
        if (!cardEl) return;
        if (typeof window.html2canvas === "undefined") {
          elStatus.textContent = "Библиотека PNG ещё не загрузилась — проверь интернет и обнови страницу.";
          return;
        }
        btn.disabled = true;
        var old = btn.textContent;
        btn.textContent = "Готовим PNG…";
        var nameEl = cardEl.querySelector(".zname") || cardEl.querySelector(".npc2-ab-name");
        var fname = ((nameEl ? nameEl.textContent : "предмет") || "предмет").replace(/["'«»]/g, "") + ".png";
        window.html2canvas(cardEl, {ignoreElements: function (el) { return el && el.tagName === "BUTTON"; },  backgroundColor: null, scale: 2, // v9.5: кнопка сохранения не попадает в PNG — удаляем её в клоне карточки
          onclone: function (doc) { var b5 = doc.querySelectorAll("button"); for (var i5 = 0; i5 < b5.length; i5++) { if (b5[i5].parentNode) b5[i5].parentNode.removeChild(b5[i5]); } } }).then(function (canvas) {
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
