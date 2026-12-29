// art.js — вкладка «✨ Артефакты»: веб-UI генератора артефактов v8.62.
// Ядро — дословные вырезки монолита (art-core*.js) + веб-адаптация листов
// (art-web.js). Поток генерации — дословно _generateArtifactV8 (монолит
// 14645–14760): способность → синергия → база → карточка → сундук.
// v9.5 (веб): (1) УНИКАЛЬНЫЕ АРТЕФАКТЫ — пул ART_UNIQUE_POOL из 9 предметов
// в единственном экземпляре («Кубик Рубика» и др.), чья способность взята
// НЕ из листов «Умения»/«Технологии»/«ДНК», а прописана персонально;
// закреплённая редкость «Уникальная» всегда даёт артефакт из пула, на
// «Любой» — шанс 8% (редкость результата — «Уникальная»). (2) Редкость
// оружия-артефакта не опускается ниже minRar профиля (перенос v7.16 из
// предметов: «редкость обычная, а винтовка сильная») — см. art-core4.js.
(function () {
  "use strict";

  function esc(s) { return artEsc(String(s == null ? "" : s)); }

  // ═══ v9.5: УНИКАЛЬНЫЕ АРТЕФАКТЫ — способность НЕ из листов ═══
  // Обсуждение с хозяином («кубик Рубика»): часть артефактов — предметы в
  // единственном экземпляре, чья способность взята НЕ из листов «Умения»/
  // «Технологии»/«ДНК», а прописана персонально. Правила попадания в пул:
  //  • закрепили редкость «Уникальная» → артефакт ВСЕГДА из этого пула
  //    (уникальный тир = способность вне списков);
  //  • редкость «Любая»/«Случайная» → шанс 8% на генерацию (редкость
  //    результата — «Уникальная»);
  //  • закреплённая другая редкость → пул не работает, честный ролл листов;
  //  • закреплённые путь/слот уважаются: пул фильтруется, нет совпадений —
  //    обычный ролл. Способности пула не синхронизируются с «Синергией».
  var ART_UNIQUE_POOL = [
    {
      base: "Кубик Рубика", path: "Магический", slot: "Амулеты",
      desc: "Пластиковая головоломка 3×3 из старого мира: наклейки облезли, одна грань туго не поворачивается. Собрать его не сумел ни один из нашедших — кубик сам возвращает себе случайную конфигурацию, стоит отвести взгляд. Внутри что-то едва слышно перекатывается, хотя полость пуста. На ярлыке выцветшая надпись: «Развивает пространственное мышление».",
      characteristics: "+38 к Восприятию.",
      ability: {
        name: "Грань реальности",
        explanation: "Пояснение: поворот грани кубика «пересобирает» небольшой кусок пространства — два предмета меняются местами, как грани головоломки.",
        effect: "Носитель поворачивает любую грань кубика — два неодушевлённых предмета (каждый не крупнее человека) в пределах видимости меняются местами вместе с тем, что на них лежало. Живое и неживое, в которого кто-то смотрит в упор, не переносится.",
        activation: "Потребляет 15 Духа",
        cooldown: "Раз в бой",
        cast: "1 действие",
        duration: "Мгновенно"
      }
    },
    {
      base: "Часы без стрелок", path: "Магический", slot: "Браслеты",
      desc: "Массивные наручные часы с идеально гладким циферблатом: стрелок нет, но тиканье продолжается. Раз в несколько минут часы тикают в обратную сторону — и на секунду у всех вокруг появляется растерянность человека, забывшего, что собирался сказать. Стекло не бьётся, корпус не царапается, ремешок не изнашивается.",
      characteristics: "+32 к Интеллекту.",
      ability: {
        name: "Украденная секунда",
        explanation: "Пояснение: часы отматывают мгновение назад — неудача ещё не случилась, и бросок можно сделать заново.",
        effect: "Когда носитель или союзник в 10 м терпит провал любой проверки, носитель отматывает секунду: проверка перебрасывается, и принимается новый результат. На переброс состояния «критично» не действует — перебрасывается обычный провал.",
        activation: "1 реакция",
        cooldown: "Раз в бой",
        cast: "—",
        duration: "Мгновенно"
      }
    },
    {
      base: "Погнутая ложка", path: "Магический", slot: "Кольца",
      desc: "Обычная столовая ложка, согнутая почти под прямым углом и надетая на палец вместо кольца. Гнётся дальше усилием воли, но к утру всегда возвращает исходную форму — будто помнит, какой была. Металл остаётся холодным даже в костре. Никто из нашедших не смог не погнуть её снова.",
      characteristics: "+29 к Стойкости.",
      ability: {
        name: "Убедительный изгиб",
        explanation: "Пояснение: воля носителя «гнёт» намерение цели так же легко, как ложку.",
        effect: "Одно существо в 5 м с Интеллектом 3+ до конца своего следующего хода не может атаковать носителя: изгиб ложки «согнул» его намерение. Существо действует в остальном свободно. На нежить без разума — зомби-массу — не действует.",
        activation: "Потребляет 10 Духа",
        cooldown: "Раз в бой",
        cast: "1 действие",
        duration: "До конца следующего хода цели"
      }
    },
    {
      base: "Кассетный плеер", path: "Технологический", slot: "Пояс",
      desc: "Кассетный плеер с одной застрявшей кассетой без подписи. Работает без батареек и всегда играет трек, который «нужен именно сейчас»: перед засадой — бодрый, на привале — колыбельную. Кассету нельзя достать: крышка открывается в пустоту. Динамик хрипит ровно настолько, чтобы было понятно — играет.",
      characteristics: "+34 к Выносливости.",
      ability: {
        name: "Плейлист судьбы",
        explanation: "Пояснение: музыка подбирается сама — и она всегда в тему моменту.",
        effect: "Пока плеер играет, носитель и союзники в 10 м получают +2 к проверкам против страха и морали, а зомби в 5 м от носителя поворачиваются на источник звука — проверки Скрытности носителя против них идут с преимуществом. Остановить музыку нельзя, только выключить плеер целиком.",
        activation: "Включить: 1 действие",
        cooldown: "Плеер снова доступен после часа тишины",
        cast: "—",
        duration: "До конца боя"
      }
    },
    {
      base: "Телефон без сети", path: "Технологический", slot: "Амулеты",
      desc: "Старый смартфон в треснувшем чехле на шнурке. Сети нет, заряда нет, но экран светится: на нём иногда появляются сообщения от абонента «НЕИЗВЕСТНЫЙ». Все попытки перезвонить обрываются тишиной ровно на третьем гудке. Сообщения приходят только когда телефон носят в кармане у груди.",
      characteristics: "+31 к Восприятию.",
      ability: {
        name: "Сигнал из ниоткуда",
        explanation: "Пояснение: кто-то — или что-то — предупреждает носителя. Отвечать нельзя.",
        effect: "Раз в день носитель получает короткое сообщение от «НЕИЗВЕСТНОГО»: одна честная подсказка о ближайшей опасности (засада, ловушка, заражённая вода) или направление к укрытию в пределах суток пути. Сообщение не отвечает на вопросы и не повторяется.",
        activation: "—",
        cooldown: "Раз в день",
        cast: "—",
        duration: "Мгновенно"
      }
    },
    {
      base: "Калькулятор «Электроника»", path: "Технологический", slot: "Браслеты",
      desc: "Наручный инженерный калькулятор с солнечной батареей. На экране всегда висит уравнение, которое никто не вводил: результат каждый раз разный — и всегда совпадает с числом чего-то ближайшего: патронов в магазине, зомби на улице, шагов до укрытия. Кнопки нажимаются сами, когда решение «созрело».",
      characteristics: "+30 к Интеллекту.",
      ability: {
        name: "Пересчёт вероятности",
        explanation: "Пояснение: калькулятор «досчитывает» бросок до более удачного исхода.",
        effect: "Носитель вводит любое уравнение: один свой бросок кубика в этом раунде перебрасывается, и принимается лучший из двух результатов. На броски союзников и противников не действует.",
        activation: "1 реакция",
        cooldown: "Раз в бой",
        cast: "—",
        duration: "Мгновенно"
      }
    },
    {
      base: "Семенная сумка", path: "Генетический", slot: "Пояс",
      desc: "Живой нарост на поясе, похожий на плоский кожаный мешочек: под полупрозрачной плёнкой видно дюжину чёрных семян, которые медленно ворочаются, будто дышат. Мешочек тёплый на ощупь в любой мороз. На коже вокруг выцвела татуировка: «НЕ СЕЯТЬ ПОСЛЕ ЗАКАТА». Семена не кончаются: к рассвету в мешочке снова дюжина.",
      characteristics: "+33 к Живучести.",
      ability: {
        name: "Быстрая лиана",
        explanation: "Пояснение: семя прорастает за секунды — лианы тянутся к теплу и держат всё живое.",
        effect: "Носитель бросает семя: в указанной точке в 10 м мгновенно вырастает стена лиан 3×3 м (труднопроходимая помеха, даёт укрытие). Зомби и звери, пробивающиеся сквозь стену, тратят дополнительное движение. На носителя и союзников лианы не реагируют.",
        activation: "Потребляет 10 Биоэнергии",
        cooldown: "Раз в бой",
        cast: "1 действие",
        duration: "До конца боя"
      }
    },
    {
      base: "Хамелеонья чешуйка", path: "Генетический", slot: "Перчатки",
      desc: "Прямоугольная чешуйка неизвестной твари, вживлённая в кожаную перчатку. Поверхность перчатки медленно переливается цветами окружения, и если смотреть долго, на мгновение кажется, что рука исчезла. Чешуйка время от времени сжимается, как будто дышит. Отрезать не пытался никто дважды.",
      characteristics: "+35 к Ловкости.",
      ability: {
        name: "Чужая кожа",
        explanation: "Пояснение: чешуйка перекрашивает носителя под окружение — глаза и нос обмануть проще простого.",
        effect: "До конца следующего хода носитель сливается с окружением: проверки Скрытности идут с преимуществом, а зомби и звери не чуют носителя по запаху. Атака или другое активное действие снимает эффект немедленно.",
        activation: "Потребляет 10 Биоэнергии",
        cooldown: "Раз в бой",
        cast: "1 действие",
        duration: "До конца следующего хода"
      }
    },
    {
      base: "Окаменевшее сердце ящера", path: "Генетический", slot: "Амулеты",
      desc: "Окаменевшее сердце крупного ящера размером с кулак: тяжёлое, холодное, но при приближении хищников в нём чувствуется едва заметный стук. Носители жалуются на ровное спокойное биение вместо собственного учащённого — страх отступает, а с ним и запах ужаса.",
      characteristics: "+36 к Силе.",
      ability: {
        name: "Стылая кровь",
        explanation: "Пояснение: сердце носителя на миг останавливается — для чутья хищников носитель «мёртв».",
        effect: "До конца раунда носитель «не живой» для чутья: зомби и звери теряют его из восприятия по запаху и теплу (зрение и звук работают как обычно). Хищники, потерявшие след, уходят прочь, если не видят носителя глазами.",
        activation: "Потребляет 15 Биоэнергии",
        cooldown: "Раз в бой",
        cast: "1 реакция",
        duration: "До конца раунда"
      }
    }
  ];

  function buildUniqueArtifact(entry) {
    var ability = {
      found: true,
      title: "Уникальная способность",
      effectLabel: "Уникальная способность",
      itemType: "Уникальный артефакт",
      name: entry.ability.name,
      rarity: "Уникальная",
      classLabel: "Классы",
      classValue: "—",
      explanation: entry.ability.explanation,
      effect: entry.ability.effect,
      activation: entry.ability.activation,
      duration: entry.ability.duration,
      cast: entry.ability.cast,
      cooldown: entry.ability.cooldown,
      panelLine: "Уникальная способность: «" + entry.ability.name + "» (" + entry.ability.effect + ")",
      chestLine: "Уникальная способность: " + entry.ability.name + ": " + entry.ability.effect
    };
    return {
      name: entry.base,
      baseName: entry.base,
      themes: entry.themes || [],
      region: entry.region || "",
      path: entry.path,
      slot: entry.slot,
      slotRelaxed: false,
      rarity: "Уникальная",
      description: entry.desc,
      effectLabel: "Уникальная способность",
      effect: entry.ability.effect,
      characteristics: entry.characteristics || "",
      damage: "",
      weaponStats: "",
      isWeapon: false,
      hands: 1,
      synergyForced: false,
      abilitySwap: null,
      ability: ability,
      unique: true
    };
  }

  function pickUniqueArtifact(inputs) {
    try {
      var pinned = inputs && inputs.rarityPinned === true;
      if (pinned && inputs.rarity !== "Уникальная") return null;   // чужой тир — честный ролл
      if (!pinned && Math.random() >= 0.08) return null;           // редкий сюрприз на «Любой»
      var pool = ART_UNIQUE_POOL.filter(function (u) {
        return (!inputs.path || u.path === inputs.path) &&
               (!inputs.slot || u.slot === inputs.slot);
      });
      if (!pool.length) return null;
      return buildUniqueArtifact(pool[Math.floor(Math.random() * pool.length)]);
    } catch (eUniq) { return null; }
  }

  // ---------- генерация одного артефакта (дословный поток монолита) ----------
  function generateOne(reqRarity, reqPath, reqSlot) {
    var inputs = _resolveGenerationInputs(reqRarity, reqPath, reqSlot);

    // ШАГ 0 (v9.5): УНИКАЛЬНЫЕ АРТЕФАКТЫ — способность не из листов
    var uniq = pickUniqueArtifact(inputs);
    if (uniq) return uniq;

    // ШАГ 1: бросаем СПОСОБНОСТЬ (при закреплённой редкости — строго этот тир)
    // v10.2: слот виден УЖЕ на первом пике (базы ещё нет — передаём псевдо-базу
    // со слотом): браслет/кольцо/амулет не получают оружейных атак типа
    // «Кругового удара»
    var ability = _pickAbilityForArtifact(inputs.path, inputs.rarity, [], inputs.rarityPinned === true, { slot: inputs.slot });

    // ШАГ 1.5 (v8.16): СИНЕРГИЯ — «способность → предмет» ставит базу принудительно
    var forcedBase = null;
    try {
      var synPre = ability.found ? _synergyForAbility(ability.name, inputs.path) : "";
      if (synPre) forcedBase = _findBaseByName(synPre, inputs.path);
    } catch (eSynPre) { forcedBase = null; }

    // ШАГ 2: под способность подбираем базу (ядро v8.62 дословно)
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

  function chestLine(art) {
    return "«" + art.name + "»: " + art.path + " путь • " + art.slot +
           " • " + art.rarity +
           (art.synergyItem ? " • Синергия: " + art.synergyItem : "");
  }

  function varColorsFor(rarity) {
    var v = "--rarity-color: #d84315; --rarity-glow: rgba(216,67,21,.3); --rarity-bg: #fbe9e7; --rarity-text-color: #bf360c; --card-bg-gradient: linear-gradient(135deg,#ffffff 65%,#fbe9e7 100%);";
    if (rarity === "Обычная")          v = "--rarity-color: #7e7e8e; --rarity-glow: rgba(126,126,142,.2); --rarity-bg: #e4e4e9; --rarity-text-color: #4e4e5a; --card-bg-gradient: linear-gradient(135deg,#ffffff 0%,#f4f4f6 100%);";
    else if (rarity === "Необычная")   v = "--rarity-color: #2e7d32; --rarity-glow: rgba(46,125,50,.2); --rarity-bg: #e8f5e9; --rarity-text-color: #1b5e20; --card-bg-gradient: linear-gradient(135deg,#ffffff 75%,#edf7ed 100%);";
    else if (rarity === "Редкая")      v = "--rarity-color: #0288d1; --rarity-glow: rgba(2,136,209,.2); --rarity-bg: #e1f5fe; --rarity-text-color: #01579b; --card-bg-gradient: linear-gradient(135deg,#ffffff 75%,#e1f5fe 100%);";
    else if (rarity === "Эпическая")   v = "--rarity-color: #8e24aa; --rarity-glow: rgba(142,36,170,.25); --rarity-bg: #f3e5f5; --rarity-text-color: #4a148c; --card-bg-gradient: linear-gradient(135deg,#ffffff 70%,#f3e8fd 100%);";
    else if (rarity === "Легендарная") v = "--rarity-color: #e65100; --rarity-glow: rgba(230,81,0,.3); --rarity-bg: #fff3e0; --rarity-text-color: #e65100; --card-bg-gradient: linear-gradient(135deg,#ffffff 65%,#fff3e0 100%);";
    else if (rarity === "Уникальная")  v = "--rarity-color: #c62828; --rarity-glow: rgba(198,40,40,.35); --rarity-bg: #ffe3e0; --rarity-text-color: #8e0000; --card-bg-gradient: linear-gradient(135deg,#ffffff 60%,#ffe3e0 100%);";
    return v;
  }

  function renderCard(art) {
    var h = '<div class="zcard artcard" style="' + varColorsFor(art.rarity) + '">';
    h += '<div class="ic-rar" style="color:var(--rarity-text-color);background:var(--rarity-bg)">Артефакт • ' + esc(art.rarity) + '</div>';
    h += '<div class="zname">' + esc(art.name) + '</div>';
    h += '<div class="zsub">' + esc(art.path) + ' путь • Слот: ' + esc(art.slot) + '</div>';
    h += '<div class="ic-div"></div>';
    h += '<div class="ic-desc">«' + esc(art.description) + '»</div>';
    var ab = art.ability;
    if (ab && ab.found) {
      h += '<div class="ic-ab">💡 <b>' + esc(ab.title) + ' «' + esc(ab.name) + '»</b>' +
           (ab.rarity && ab.rarity !== "—" ? ' <span class="ic-ab-rar">(' + esc(ab.rarity) + ')</span>' : '') +
           '<br>' + esc(ab.effect) + '</div>';
      h += '<div class="ic-meta">';
      h += '<div><span>⚡ Активация</span>' + esc(ab.activation) + '</div>';
      h += '<div><span>⏳ Откат</span>' + esc(ab.cooldown) + '</div>';
      h += '<div><span>🎯 Каст</span>' + esc(ab.cast) + '</div>';
      h += '<div><span>🔄 Длительность</span>' + esc(ab.duration) + '</div>';
      h += '</div>';
    } else if (ab && ab.effect && ab.effect !== "—") {
      h += '<div class="ic-ab">💡 <b>' + esc(art.effectLabel) + ':</b> ' + esc(ab.effect) + '</div>';
    }
    if (art.damage) {
      h += '<div class="ic-combat">⚔️ Урон: ' + esc(art.damage) + '</div>';
      if (art.weaponStats) h += '<div class="ic-stats">📊 ' + esc(art.weaponStats) + '</div>';
    } else if (art.characteristics && art.characteristics !== "—") {
      h += '<div class="ic-char">✨ Даёт: ' + esc(art.characteristics) + '</div>';
    }
    // v9.7: строка «Синергия: …» с карточки убрана (осталась в строке Сундука)
    h += '<button class="ic-col npc2-dl-btn" type="button" title="В коллекцию">★</button><button class="ic-png" type="button">📷 PNG</button>';
    h += '</div>';
    return h;
  }

  // ---------- UI ----------
  if (typeof document !== "undefined" && document.getElementById) {
    var elRar = document.getElementById("aRar");
    var elPath = document.getElementById("aPath");
    var elSlot = document.getElementById("aSlot");
    var elCount = document.getElementById("aCount");
    var elCard = document.getElementById("artCardSlot");
    var elStatus = document.getElementById("artStatus");
    var elChest = document.getElementById("artChestList");
    var btnGo = document.getElementById("btnArtGo");

    // слоты — из самих баз (как список панели таблицы)
    if (elSlot) {
      try {
        var bases = ART_WEB.getArtifactBases();
        var slots = [];
        for (var i = 0; i < bases.length; i++) {
          var s = bases[i].slot;
          if (s && s !== "—" && slots.indexOf(s) === -1) slots.push(s);
        }
        slots.sort(function (a, b) { return a.localeCompare(b, "ru"); });
        for (var j = 0; j < slots.length; j++) {
          var opt = document.createElement("option");
          opt.value = slots[j]; opt.textContent = slots[j];
          elSlot.appendChild(opt);
        }
      } catch (eSlots) {}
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
      var rar = elRar.value, path = elPath.value, slot = elSlot.value;
      var count = parseInt(elCount.value, 10) || 1;
      count = Math.max(1, Math.min(10, count));
      var made = [];
      for (var i = 0; i < count; i++) {
        // v10.2: генерация с сидом из шапки — у каждого артефакта под-сид «сид:N»
        var art = WITH_SEED(SEED_CURRENT() ? SEED_CURRENT() + ":" + i : "", function () {
          return generateOne(count === 1 ? rar : "Любая", path, slot);
        });
        made.push(art);
        ART_CHEST.push({ name: art.name, path: art.path, slot: art.slot, rarity: art.rarity,
                         text: chestLine(art), ts: new Date().toISOString().slice(0, 16).replace("T", " ") });
      }
      var h = "";
      for (var k = 0; k < made.length; k++) h += renderCard(made[k]);
      elCard.innerHTML = h;
      elCard.hidden = false;
      // PNG у каждой карточки
      var btns = elCard.querySelectorAll(".ic-png");
      for (var bi = 0; bi < btns.length; bi++) {
        (function (btn, idx) {
          btn.addEventListener("click", function () {
            if (typeof window.html2canvas === "undefined") {
              elStatus.textContent = "Библиотека PNG ещё не загрузилась — проверь интернет и обнови страницу.";
              return;
            }
            var cardEl = btn.closest(".zcard");
            if (!cardEl) return;
            btn.disabled = true;
            var old = btn.textContent;
            btn.textContent = "Готовим PNG…";
            window.html2canvas(cardEl, {ignoreElements: function (el) { return el && el.tagName === "BUTTON"; },  backgroundColor: null, scale: 2, // v9.5: кнопка сохранения не попадает в PNG — удаляем её в клоне карточки
              onclone: function (doc) { var b5 = doc.querySelectorAll("button"); for (var i5 = 0; i5 < b5.length; i5++) { if (b5[i5].parentNode) b5[i5].parentNode.removeChild(b5[i5]); } } }).then(function (canvas) {
              var link = document.createElement("a");
              link.download = (made[idx].name || "артефакт").replace(/["'«»]/g, "") + ".png";
              link.href = canvas.toDataURL("image/png");
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }).finally(function () {
              btn.disabled = false;
              btn.textContent = old;
            });
          });
        })(btns[bi], bi);
      }
      // сундук (последние записи сверху, как лист)
      var ch = "";
      for (var c = ART_CHEST.length - 1; c >= Math.max(0, ART_CHEST.length - 30); c--) {
        ch += '<li><b>' + esc(ART_CHEST[c].name) + '</b> — ' + esc(ART_CHEST[c].text) + '</li>';
      }
      if (elChest) elChest.innerHTML = ch;
      elStatus.textContent = "Готово: " + made.length + " артефакт" + (made.length === 1 ? "" : "ов") +
                             " • баз в пуле: " + ART_WEB.getArtifactBases().length;
      elCard.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    if (btnGo) btnGo.addEventListener("click", generate);
  }

  globalThis.ART_GENERATE_ONE = generateOne;
  globalThis.ART_UNIQUE_POOL = ART_UNIQUE_POOL;
  globalThis.ART_GENERATE_UNIQUE = buildUniqueArtifact;
})();
