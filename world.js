// world.js — вкладка «🌍 Мир»: генераторы ЛОКАЦИЙ · СОБЫТИЙ · ИНГРЕДИЕНТОВ · ЛУТА
// (v9.7, roadmap «Локации, События, Ингредиенты, Лут — по мере экспорта данных»).
// Ядро чистое (работает в Node-тестах), карточки — единый стиль zcard, как у
// зомби/животных/NPC: бейдж, имя, подстрока уровня/редкости, описание-конструктор,
// секции .section-title, шкалы .res-track где уместно, кнопка PNG.
// Опора на загруженные данные мира: BEAST_ELEMENTS (24 стихии), BEAST_SPECIES_SEED
// (1000 видов — источники ингредиентов и обитатели), ITEMS_ROLL_WEB (951 база — лут).
(function () {
  "use strict";

  const KINDS = ["Локация", "Событие", "Ингредиент", "Лут"];
  const RARS = ["Обычная", "Необычная", "Редкая", "Эпическая", "Легендарная"];
  const RAR_MULT = { "Обычная": 1, "Необычная": 1.5, "Редкая": 2.5, "Эпическая": 5, "Легендарная": 7.5 };

  function rnd(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clampLvl(v) {
    let n = Math.floor(Number(v));
    if (isNaN(n)) n = rnd(1, 15);
    return Math.max(1, Math.min(100, n));
  }
  function rollRarity(wish) {
    const s = String(wish || "Случайная");
    if (RARS.indexOf(s) !== -1) return { rarity: s, pinned: true };
    // веса: обычные часты, легендарные редки
    const w = [55, 25, 13, 5, 2];
    let total = 100, roll = Math.random() * total;
    for (let i = 0; i < RARS.length; i++) {
      if (roll < w[i]) return { rarity: RARS[i], pinned: false };
      roll -= w[i];
    }
    return { rarity: "Обычная", pinned: false };
  }
  const tnFor = (lvl) => (lvl >= 25 ? 18 : 15);
  const fMod = (m) => (m >= 0 ? "+" + m : String(m));

  // ── словари мира (лексика монолита: Система, некрозаряды, ОР, Жемчуг) ──
  const LOC_TYPES = ["метробункер", "туннель метро", "автомойка", "небоскрёб", "торговый центр", "склад-распределитель", "завод-конвейер", "поликлиника", "школа", "стадион", "заброшенный парк", "трасса-эстакада", "заправка", "храм", "узел связи", "теплицы-кооператив", "ферма", "ночной рынок", "морг", "бункер Системы"];
  const LOC_STATES = ["затопленный", "заросший мхом", "оплавленный", "замёрзший", "щетинящийся шипами", "покрытый пеплом", "обвитый лианами", "затянутый туманом", "залитый неоном", "разграбленный", "запечатанный Системой", "провалившийся под землю"];
  const LOC_FEATURES = ["гнездовье летающих мутантов", "конденсат некрозарядов на стенах", "живые громкоговорители Системы", "кислотные лужи в обходе", "плантация светящихся грибов", "сбитый дрон-обзор", "громила-отшельник в глубине", "обратная гравитация в шахте лифта", "эхо старых трансляций", "кокон некрорастительности", "сейф с неопознанным грузом", "водосток, полный рыб-мутантов"];

  const EV_TYPES = [
    { t: "Засада", d: "Из укрытий выскакивают твари — они ждали, пока группа пройдёт мимо.", m: "Каждый враг проходит Инициативу; группа без Проверки Восприятия ТН {tn} теряет первый раунд.", r: "ОР за зачистку + лут с тел" },
    { t: "Бродячий торговец", d: "Пустынный вагончик с брезентом: торговец меняет хабар на ОР и Жемчуг.", m: "Проверка Харизмы ТН {tn}: успех — цены на 25% ниже, провал — на 25% выше.", r: "2–4 предмета по уровню, редкость по роли" },
    { t: "Неопознанная находка", d: "Среди обломков — герметичный кейс с маркировкой Системы.", m: "Проверка Интеллекта ТН {tn}: прочитать стикер и понять, что внутри.", r: "1 предмет Эпической редкости или ингредиент-загадка" },
    { t: "Ловушка мародёров", d: "Натянутая леска, звон деталей — сверху свисает сеть.", m: "Восприятие ТН {tn} заранее или Ловкость ТН {tn} на уклонение, иначе обездвиживание 1 раунд.", r: "лут мародёров у их лагеря" },
    { t: "Аномалия стихии", d: "Пространство искажено: стихия здесь течёт в обратную сторону.", m: "Проверка Стойкости ТН {tn} при контакте; рядом рождается зверь {el} стихии.", r: "жила стихии: ингредиент уровня" },
    { t: "Облава Системы", d: "Дроны сканируют улицы и фиксируют движения живых.", m: "Скрытность группы ТН {tn}; обнаружение — бой с дронами (TN {tn} по технике).", r: " детали дронов: редкий ингредиент" },
    { t: "Кислотный дождь", d: "Облака идут низко, капли шипят на броне.", m: "Без укрытия — 1к6 урона каждые 2 раунда; Стойкость ТН {tn} держит урон до 1.", r: "сбор конденсата: 1д ингредиентов" },
    { t: "Трансяция-отголосок", d: "Из мёртвых громкоговорителей идёт старый список выживших.", m: "Слух ТН {tn}: разобрать имена; риск привлечь слушателей.", r: "координаты тайника (событие «Находка» в след. раз)" },
    { t: "Карантинный пост", d: "Последний живой пост раздаёт дозы и сканит кровь.", m: "Харизма ТН {tn} — пройти без укола; укол бьёт по Мудрости (низкой у мертвецов).", r: "аптечка + 1 ингредиент" },
    { t: "Стая на перегонах", d: "Миграция: поток зверей несётся через маршрут.", m: "Восприятие ТН {tn} — уйти с пути; иначе таран массой (урон по уровню).", r: "перья/щетина в потоке: ингредиенты" }
  ];

  const ING_GROUPS = [
    { re: /ор[её]л|сокол|сапсан|ястреб|коршун|ворон|вороб|синиц|снегир|сов|филин|сыч|чайк|утк|гус|лебед|журавл|цапл|аист|ласточ|стриж|кукуш|дятел|солов|сквор|галк|сорок|гриф|кондор|пеликан|фламинго|попуга|канар|пингвин|страус|казуар|сова|тукан|птиц|иволг|щегол/, parts: ["Перо", "Пух", "Клюв"] },
    { re: /волк|лис|медвед|тигр|лев|львиц|рысь|барс|гиен|росомах|куниц|норк|выдр|шакал|койот|динго|гепард|ягуар|пум|пантер|собак|енот|фенек/, parts: ["Клык", "Шкура", "Жила", "Сердце"] },
    { re: /олень|лос|косул|зубр|бизон|антилоп|баран|овц|коз|коров|бык|жираф|зебр|носорог|бегемот|кабан|вепр|свин|мул|осёл|осел|конь|лошад/, parts: ["Рог", "Кость", "Сухожилие"] },
    { re: /мыш|крыс|белк|хомяк|кролик|заяц|зайч|еж|крот|землерой|бурундук|сурок|бобр|шиншил/, parts: ["Хвост", "Мех", "Слюна"] },
    { re: /ящер|ящур|зме|кобр|гадюк|питон|удав|крокод|аллигат|черепах|варан|геккон|хамелеон|игуан/, parts: ["Чешуя", "Ядовитый мешок", "Кожа"] },
    { re: /лягуш|жаб|тритон|саламандр|аксолотл|квакш/, parts: ["Вязкая кожа", "Икра"] },
    { re: /акул|скат|угорь|сом|щук|лосось|лосос|окун|судак|карп|тунец|треск|меч-рыб|пила-рыб|рыба-|анчоус|сельд|миног|камбал|палтус|кефаль|сардин/, parts: ["Плавник", "Икра", "Чешуя"] },
    { re: /паук|скорпи|сколопендр|мурав|термит|жук|пчел|ос(а|ы|ов)|шершн|бабочк|мотыл|мух|комар|стрекоз|кузнечик|таракан|вошь|клещ|краб|рак|кревет|омар|лангуст|цикад|светляк/, parts: ["Хитин", "Ядовитая железа", "Крылышки"] },
    { re: /осьминог|кальмар|медуз|улитк|слизень|слизн|червь|пиявк|мидия|устриц|морской огурец|немертин/, parts: ["Чернила", "Раковина", "Щупальце"] },
    { re: /кит|дельфин|касатк|тюлен|морж|нарвал|мантен/, parts: ["Ус", "Жир", "Кость"] },
    { re: /человек|гуманоид|пират|бандит|мародер|рейдер|культист|бродяг|отшельн/, parts: ["Кровь", "Образец ткани", "Жетон"] }
  ];
  const ING_PARTS_DEFAULT = ["Кость", "Жила", "Кусок шкуры"];
  const ING_EFFECTS = {
    "Обычная": "Основа зелий: восполняет 5 Выносливости при варке.",
    "Необычная": "Катализатор: +1 к проверкам стихии до конца дня.",
    "Редкая": "Крафт: +1 ПЗ к броне при вшивании (один предмет).",
    "Эпическая": "Экстракт: 1 раз снимает «отравление» и «страх» мгновенно.",
    "Легендарная": "Ядро мутации: при крафте артефакта даёт +5 к одному стату носителя."
  };

  function speciesNames() {
    const out = [];
    String(globalThis.BEAST_SPECIES_SEED || "").split("\n").forEach(function (l) {
      const n = String(l).split("|")[0].trim();
      if (n) out.push(n);
    });
    return out.length ? out : ["Волк"];
  }
  const SPECIES = (typeof globalThis.BEAST_SPECIES_SEED === "string") ? speciesNames() : ["Волк"];

  function elementsList() {
    if (globalThis.BEAST_ELEMENTS_KEYS && globalThis.BEAST_ELEMENTS_KEYS.length) return globalThis.BEAST_ELEMENTS_KEYS.slice();
    return ["Огонь", "Вода", "Земля", "Воздух"];
  }

  // ── ЛУТ: предметы из 951 базы «Справочника» + ОР/Жемчуг + ингредиенты ──
  function rollLootRow(level, mult) {
    const out = [];
    const orSum = Math.max(1, Math.round(level * mult * (1 + Math.random() * 2)));
    out.push(["Валюта", orSum + " ОР в жетонах", "Обычная"]);
    let items = [];
    try {
      if (typeof globalThis.ITEMS_ROLL_WEB === "function") {
        const n = rnd(2, 4);
        const d = globalThis.ITEMS_ROLL_WEB({ level: level, rarity: "Случайная", count: n });
        items = (d && d.items || []).slice();
      }
    } catch (eIt) { items = []; }
    items.forEach(function (it) {
      out.push(["Предмет", String(it.name || "предмет") + (it.slot && it.slot !== "—" ? " (" + it.slot + ")" : ""), String(it.rarity || "Обычная")]);
    });
    if (Math.random() < 0.45) {
      const ing = rollIngredient({ level: level, rarity: "Случайная" });
      out.push(["Ингредиент", ing.name, ing.rarity]);
    }
    if (level >= 10) out.push(["Жемчуг Развития", Math.max(1, Math.round(level * mult)) + " ОР", "Необычная"]);
    return out;
  }

  function rollIngredient(opts) {
    const rr = rollRarity(opts && opts.rarity);
    const rarity = rr.rarity, mult = RAR_MULT[rarity];
    const level = clampLvl(opts && opts.level);
    // источник подбирается под ЧАСТЬ: перья — птицы, чешуя — рептилии/рыбы…
    const grp = pick(ING_GROUPS);
    const part = pick(grp.parts);
    // вид из той же группы: пробегаем species, ловим совпадение с группой
    let src = null;
    for (let i = 0; i < 40; i++) {
      const cand = pick(SPECIES);
      if (grp.re.test(cand.toLowerCase())) { src = cand; break; }
    }
    if (!src) src = pick(SPECIES);
    const name = part + " " + src.toLowerCase();
    return {
      kind: "Ингредиент", name: name, rarity: rarity, level: level,
      source: "источник: " + src,
      effect: ING_EFFECTS[rarity],
      price: Math.max(1, Math.round(level * 0.5 * mult)) + " ОР",
      mult: mult
    };
  }

  function rollLocation(opts) {
    const rr = rollRarity(opts && opts.rarity);
    const rarity = rr.rarity, mult = RAR_MULT[rarity];
    const level = clampLvl(opts && opts.level);
    const els = elementsList();
    const element = pick(els);
    const tn = tnFor(level);
    // обитатели: 1–3 строки — звери того же уровня (имена из 1000 видов)
    const inhabitants = [];
    const n = rnd(1, 3);
    for (let i = 0; i < n; i++) {
      const kindRoll = Math.random();
      const lvl2 = Math.max(1, level + rnd(-3, 3));
      if (kindRoll < 0.5) inhabitants.push("Зверь «" + pick(SPECIES) + "» — ур. " + lvl2);
      else if (kindRoll < 0.8) inhabitants.push("Зомби типа " + pick(["P", "D", "I", "H", "S", "V", "E", "N"]) + " — ур. " + lvl2);
      else inhabitants.push("NPC (" + pick(["Магический", "Технологический", "Генетический"]) + " путь) — ур. " + lvl2);
    }
    // находка: мини-лут (1 валюта + 1 предмет)
    const loot = rollLootRow(level, mult).slice(0, 2);
    const name = pick(LOC_STATES) + " " + pick(LOC_TYPES);
    return {
      kind: "Локация", name: name, rarity: rarity, level: level, mult: mult,
      element: element,
      feature: pick(LOC_FEATURES),
      danger: "рекомендованный уровень " + level + " • ТН проверок " + tn + " • награда: " + Math.max(1, Math.round(level * mult)) + " ОР",
      inhabitants: inhabitants,
      loot: loot,
      desc: "Место замерло " + rnd(2, 40) + " лет назад. Фон стихии — " + element.toLowerCase() +
        ". Внутри: " + pick(LOC_FEATURES) + ". Группа входит на уровне " + level + " — обитатели уже заметили шум."
    };
  }

  function rollEvent(opts) {
    const rr = rollRarity(opts && opts.rarity);
    const rarity = rr.rarity, mult = RAR_MULT[rarity];
    const level = clampLvl(opts && opts.level);
    const tn = tnFor(level);
    const t = pick(EV_TYPES);
    const els = elementsList();
    return {
      kind: "Событие", name: t.t, rarity: rarity, level: level, mult: mult,
      element: pick(els),
      desc: t.d,
      mechanic: t.m.replace(/\{tn\}/g, String(tn)).replace(/\{el\}/g, pick(els).toLowerCase()),
      reward: t.r,
      danger: "уровень события " + level + " • ТН " + tn + " • награда: " + Math.max(1, Math.round(level * mult)) + " ОР"
    };
  }

  function rollWorld(opts) {
    const kind = KINDS.indexOf(opts && opts.kind) !== -1 ? opts.kind : "Локация";
    if (kind === "Локация") return rollLocation(opts);
    if (kind === "Событие") return rollEvent(opts);
    if (kind === "Ингредиент") return rollIngredient(opts);
    const rr = rollRarity(opts && opts.rarity);
    const level = clampLvl(opts && opts.level);
    return {
      kind: "Лут", name: "Добыча (" + pick(["на теле вожака", "в запертом ящике", "в аптечке", "в рюкзаке мародёра", "в схроне Системы", "под завалом"]) + ")",
      rarity: rr.rarity, level: level, mult: RAR_MULT[rr.rarity],
      rows: rollLootRow(level, RAR_MULT[rr.rarity])
    };
  }

  // ---------- РЕНДЕР КАРТОЧКИ (единый стиль) ----------
  function varColorsFor(rarity) {
    let v = "--rarity-color: #7e7e8e; --rarity-glow: rgba(126,126,142,.2); --rarity-bg: #e4e4e9; --rarity-text-color: #4e4e5a; --card-bg-gradient: linear-gradient(135deg,#ffffff 0%,#f4f4f6 100%);";
    if (rarity === "Необычная") v = "--rarity-color: #2e7d32; --rarity-glow: rgba(46,125,50,.2); --rarity-bg: #e8f5e9; --rarity-text-color: #1b5e20; --card-bg-gradient: linear-gradient(135deg,#ffffff 75%,#edf7ed 100%);";
    else if (rarity === "Редкая") v = "--rarity-color: #0288d1; --rarity-glow: rgba(2,136,209,.2); --rarity-bg: #e1f5fe; --rarity-text-color: #01579b; --card-bg-gradient: linear-gradient(135deg,#ffffff 75%,#e1f5fe 100%);";
    else if (rarity === "Эпическая") v = "--rarity-color: #8e24aa; --rarity-glow: rgba(142,36,170,.25); --rarity-bg: #f3e5f5; --rarity-text-color: #4a148c; --card-bg-gradient: linear-gradient(135deg,#ffffff 70%,#f3e8fd 100%);";
    else if (rarity === "Легендарная") v = "--rarity-color: #e65100; --rarity-glow: rgba(230,81,0,.3); --rarity-bg: #fff3e0; --rarity-text-color: #e65100; --card-bg-gradient: linear-gradient(135deg,#ffffff 65%,#fff3e0 100%);";
    return v;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function renderCard(rec) {
    const CE = ' contenteditable="true" spellcheck="false"';
    let h = '<div class="zcard worldcard" style="' + varColorsFor(rec.rarity) + '">';
    h += '<div class="ic-rar">🌍 ' + esc(rec.kind) + ' • ' + esc(rec.rarity) + '</div>';
    h += '<div class="zname">' + esc(rec.name) + '</div>';
    h += '<div class="zsub">' + esc(rec.danger || ("уровень " + rec.level)) + '</div>';
    h += '<div class="ic-div"></div>';
    if (rec.kind === "Локация") {
      h += '<div class="ic-desc"' + CE + '>«' + esc(rec.desc) + '»</div>';
      h += '<div class="section-title">⚠ Особенность</div>';
      h += '<div class="abilities"' + CE + '>' + esc(rec.feature) + '</div>';
      h += '<div class="section-title">👥 Обитатели</div>';
      h += '<div class="abilities"' + CE + '>' + rec.inhabitants.map(function (x) { return "• " + esc(x); }).join("<br>") + '</div>';
      h += '<div class="section-title">💰 Находки</div>';
      h += '<div class="abilities"' + CE + '>' + rec.loot.map(function (x) { return "• " + esc(x[0]) + ": " + esc(x[1]); }).join("<br>") + '</div>';
    } else if (rec.kind === "Событие") {
      h += '<div class="ic-desc"' + CE + '>«' + esc(rec.desc) + '»</div>';
      h += '<div class="section-title">⚙ Механика</div>';
      h += '<div class="abilities"' + CE + '>' + esc(rec.mechanic) + '</div>';
      h += '<div class="section-title">🎁 Награда</div>';
      h += '<div class="abilities"' + CE + '>' + esc(rec.reward) + '</div>';
    } else if (rec.kind === "Ингредиент") {
      h += '<div class="ic-desc"' + CE + '>' + esc(rec.source) + ' • цена: ' + esc(rec.price) + '</div>';
      h += '<div class="section-title">⚗ Применение</div>';
      h += '<div class="abilities"' + CE + '>' + esc(rec.effect) + '</div>';
    } else {
      h += '<div class="abilities"' + CE + '>' + rec.rows.map(function (x) {
        return "• <b>" + esc(x[0]) + ":</b> " + esc(x[1]) + ' <i class="ic-ab-rar">(' + esc(x[2]) + ')</i>';
      }).join("<br>") + '</div>';
    }
    h += '<button class="ic-png" type="button">📷 Скачать PNG</button>';
    h += '</div>';
    return h;
  }

  // ---------- UI ----------
  if (typeof document !== "undefined" && document.getElementById) {
    const elKind = document.getElementById("wKind");
    const elLvl = document.getElementById("wLvl");
    const elRar = document.getElementById("wRar");
    const elCount = document.getElementById("wCount");
    const elCard = document.getElementById("wCardSlot");
    const elStatus = document.getElementById("wStatus");
    const elChest = document.getElementById("wChest");
    const btnGo = document.getElementById("btnWorldGo");
    const W_CHEST = [];

    function pushChest(rec) {
      rec.ts = new Date().toISOString().slice(0, 16).replace("T", " ");
      W_CHEST.push(rec);
      if (elChest) {
        const li = document.createElement("div");
        li.className = "chest-line";
        li.textContent = rec.ts + " • " + rec.kind + ": " + rec.name + " (" + rec.rarity + ", ур. " + rec.level + ")";
        elChest.appendChild(li);
      }
    }

    function showCards(recs) {
      if (!elCard) return;
      elCard.innerHTML = recs.map(renderCard).join('<div style="height:14px"></div>');
      elCard.hidden = false; // v9.9: контейнер в разметке hidden — без этого карточки не видны
    }

    if (btnGo) btnGo.addEventListener("click", function () {
      const kind = elKind ? elKind.value : "Локация";
      const count = Math.max(1, Math.min(10, parseInt(elCount && elCount.value, 10) || 1));
      const made = [];
      for (let i = 0; i < count; i++) {
        made.push(rollWorld({
          kind: kind,
          level: elLvl ? elLvl.value : 15,
          rarity: elRar ? elRar.value : "Случайная"
        }));
      }
      made.forEach(pushChest);
      showCards(made);
      if (elStatus) elStatus.textContent = "Готово: " + made.length + " × «" + kind + "» • в сундуке: " + W_CHEST.length;
      if (elCard) elCard.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    // PNG — как у всех вкладок (html2canvas по карточке)
    if (elCard) elCard.addEventListener("click", function (ev) {
      const t = ev.target;
      if (!t || !t.closest || !t.closest("button.ic-png")) return;
      if (typeof window.html2canvas === "undefined") {
        if (elStatus) elStatus.textContent = "html2canvas не загрузился — проверь сеть.";
        return;
      }
      const card = t.closest(".zcard");
      if (!card) return;
      const btn = t.closest("button.ic-png");
      btn.disabled = true;
      window.html2canvas(card, { scale: 2, backgroundColor: null, useCORS: true }).then(function (canvas) {
        const a = document.createElement("a");
        a.download = "world-" + Date.now() + ".png";
        a.href = canvas.toDataURL("image/png");
        a.click();
        btn.disabled = false;
      }).catch(function () { btn.disabled = false; });
    });
  }

  // ---------- экспорты ----------
  globalThis.WORLD_KINDS = KINDS;
  globalThis.WORLD_ROLL_WEB = rollWorld;
  globalThis.WORLD_RENDER_CARD = renderCard;
})();
