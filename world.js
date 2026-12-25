// world.js — вкладка «🌍 Мир»: генераторы ЛОКАЦИЙ · СОБЫТИЙ · ИНГРЕДИЕНТОВ · ЛУТА
// (v9.7, roadmap «Локации, События, Ингредиенты, Лут — по мере экспорта данных»).
// Ядро чистое (работает в Node-тестах), карточки — единый стиль zcard, как у
// зомби/животных/NPC: бейдж, имя, подстрока уровня/редкости, описание-конструктор,
// секции .section-title, шкалы .res-track где уместно, кнопка PNG.
// Опора на загруженные данные мира: BEAST_ELEMENTS (24 стихии), BEAST_SPECIES_SEED
// (1000 видов — источники ингредиентов и обитатели), ITEMS_ROLL_WEB (951 база — лут).
// v10.1: переработан текстовый слой (правка хозяина «очень плохо написаный
// генератор в вкладке мир»): имена связные и согласованы по роду («Ночной
// рынок, заросший мхом» / «Затопленная автомойка»), описание собирается
// конструктором из 3 живых предложений (возраст + особенность, фон стихии,
// поведение обитателей) без повторов секций карточки, обитатели — с ролями
// и осмысленными подписями типов зомби. Только к6/к10.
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
  function pluralRu(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  // v10.1: родительный падеж имени вида («Клык тигра», «Перо пламенной кобры»)
  // — эвристика по окончанию последнего слова + прилагательное в первом слове.
  const GEN_EXCEPTIONS = { "мышь": "мыши", "рысь": "рыси", "лошадь": "лошади", "лошад": null };
  function genitiveLast(w) {
    const low = w.toLowerCase();
    if (GEN_EXCEPTIONS[low]) return GEN_EXCEPTIONS[low];
    if (/[ь]$/.test(w)) return w.slice(0, -1) + "я";
    if (/[ая]$/.test(w)) {
      if (/[кгх]а$/.test(w)) return w.slice(0, -1) + "и";   // белка → белки
      if (/[ц]а$/.test(w)) return w.slice(0, -1) + "ы";     // волчица → волчицы
      return w.slice(0, -1) + (/[а]$/.test(w) ? "ы" : "и"); // кобра → кобры, куница → куницы
    }
    if (/[йё]$/.test(w)) return w.slice(0, -1) + "я" + (/[ё]$/.test(w) ? "а" : "");
    if (/[о]$/.test(w)) return w.slice(0, -1) + "а";
    return w + "а";                                        // волк → волка, сапсан → сапсана
  }
  function genitiveRu(name) {
    const parts = String(name || "").trim().split(/\s+/);
    if (parts.length === 0 || !parts[0]) return String(name || "");
    if (parts.length > 1) {
      // «Пламенная кобра» → «Пламенной кобры» (прилагательное + существительное)
      if (/ая$/.test(parts[0])) parts[0] = parts[0].slice(0, -2) + "ой";
      else if (/ый$/.test(parts[0])) parts[0] = parts[0].slice(0, -2) + "ого";
      else if (/ий$/.test(parts[0])) parts[0] = parts[0].slice(0, -2) + "его";
    }
    parts[parts.length - 1] = genitiveLast(parts[parts.length - 1]);
    return parts.join(" ");
  }

  // ── словари мира (лексика монолита: Система, некрозаряды, ОР, Жемчуг) ──
  // v10.1: типы с РОДОМ (м/ж/мн) — состояния согласуются, а не приклеиваются
  const LOC_TYPES = [
    { t: "метробункер", g: "м" }, { t: "туннель метро", g: "м" }, { t: "автомойка", g: "ж" },
    { t: "небоскрёб", g: "м" }, { t: "торговый центр", g: "м" }, { t: "склад-распределитель", g: "м" },
    { t: "завод-конвейер", g: "м" }, { t: "поликлиника", g: "ж" }, { t: "школа", g: "ж" },
    { t: "стадион", g: "м" }, { t: "заброшенный парк", g: "м" }, { t: "трасса-эстакада", g: "ж" },
    { t: "заправка", g: "ж" }, { t: "храм", g: "м" }, { t: "узел связи", g: "м" },
    { t: "теплицы-кооператив", g: "мн" }, { t: "ферма", g: "ж" }, { t: "ночной рынок", g: "м" },
    { t: "морг", g: "м" }, { t: "бункер Системы", g: "м" }
  ];
  // состояния — тройки форм: { м: …, ж: …, мн: … }
  const LOC_STATES = [
    { м: "затопленный", ж: "затопленная", мн: "затопленные" },
    { м: "заросший мхом", ж: "заросшая мхом", мн: "заросшие мхом" },
    { м: "оплавленный", ж: "оплавленная", мн: "оплавленные" },
    { м: "замёрзший", ж: "замёрзшая", мн: "замёрзшие" },
    { м: "щетинящийся шипами", ж: "щетинящаяся шипами", мн: "щетинящиеся шипами" },
    { м: "покрытый пеплом", ж: "покрытая пеплом", мн: "покрытые пеплом" },
    { м: "обвитый лианами", ж: "обвитая лианами", мн: "обвитые лианами" },
    { м: "затянутый туманом", ж: "затянутая туманом", мн: "затянутые туманом" },
    { м: "залитый неоном", ж: "залитая неоном", мн: "залитые неоном" },
    { м: "разграбленный", ж: "разграбленная", мн: "разграбленные" },
    { м: "запечатанный Системой", ж: "запечатанная Системой", мн: "запечатанные Системой" },
    { м: "провалившийся под землю", ж: "провалившаяся под землю", мн: "провалившиеся под землю" }
  ];
  // особенности — { label: подпись секции, clause: фраза вплетается в описание }
  const LOC_FEATURES = [
    { label: "гнездовье летающих мутантов", clause: "под потолком обосновалось гнездовье летающих мутантов" },
    { label: "конденсат некрозарядов на стенах", clause: "стены покрыты конденсатом некрозарядов — металл шипит при касании" },
    { label: "живые громкоговорители Системы", clause: "громкоговорители Системы здесь живые: они повторяют имена вошедших" },
    { label: "кислотные лужи в обходе", clause: "пол пробит кислотными лужами, и обходить их приходится каждый раз заново" },
    { label: "плантация светящихся грибов", clause: "в глубине разбита плантация светящихся грибов — единственный источник света на километры" },
    { label: "сбитый дрон-обзор", clause: "у входа ржавеет сбитый дрон-обзор — кто-то здесь не хочет свидетелей" },
    { label: "громила-отшельник в глубине", clause: "в глубине обосновался громила-отшельник, не любящий гостей" },
    { label: "обратная гравитация в шахте лифта", clause: "в шахте лифта — обратная гравитация: всё упавшее улетает вверх" },
    { label: "эхо старых трансляций", clause: "коридоры ловят эхо старых трансляций Системы" },
    { label: "кокон некрорастительности", clause: "центральный зал стянут коконом некрорастительности" },
    { label: "сейф с неопознанным грузом", clause: "в подсобке стоит сейф с неопознанным грузом — и замок на нём целехонький" },
    { label: "водосток, полный рыб-мутантов", clause: "водосток забит рыбой-мутантом — живой, шевелящейся" }
  ];
  // открывашки описания, линии стихии и поведение обитателей (описание-конструктор)
  const LOC_OPENERS = ["Место вымерло", "Здесь всё остановилось", "Огни здесь погасли", "Последние жители ушли", "Место опустело"];
  const LOC_ELEMENT_LINES = [
    "{El} здесь не фон, а хозяин этого места — в стенах, в воздухе и в каждом угле.",
    "Этот угол мира принадлежит стихии: {el} здесь в трещинах, в конденсате и в ошибках датчиков.",
    "Фон этого места — {el}, и это чувствуется на каждом шагу.",
    "Место давно сменило хозяина: теперь здесь правит {el}."
  ];
  const LOC_CLOSERS = [
    "Обитатели держатся тени, но уже знают о гостях.",
    "Шум группы отсюда слышно на квартал — у обитателей есть время подготовиться.",
    "Обитатели подпускают чужаков близко. Слишком близко.",
    "Днём здесь тихо; всё движение начинается с сумерками.",
    "Место сменило хозяина не раз, и нынешние обитатели не намерены уступать.",
    "Кто-то пытался сюда вернуться — их вещи так и остались у входа."
  ];
  const LOC_ROLES = ["у входа", "в глубине", "на верхних ярусах", "в подвале", "среди руин", "у старых складов", "на стенах", "в вентиляционных ходах"];
  // подписи типов зомби (согласованы с метками-умениями листа зомби)
  const ZOMBIE_TAGS = { P: "силач", D: "рывок", I: "хитрый", H: "жирный", S: "плевун", V: "пожиратель", E: "неутомимый", N: "зачинщик орды" };

  const EV_TYPES = [
    { t: "Засада", d: "Из укрытий выскакивают твари — они ждали, пока группа пройдёт мимо.", m: "Каждый враг проходит Инициативу; группа без Проверки Восприятия ТН {tn} теряет первый раунд.", r: "ОР за зачистку + лут с тел" },
    { t: "Бродячий торговец", d: "Пустынный вагончик с брезентом: торговец меняет хабар на ОР и Жемчуг.", m: "Проверка Харизмы ТН {tn}: успех — цены на 25% ниже, провал — на 25% выше.", r: "2–4 предмета по уровню, редкость по роли" },
    { t: "Неопознанная находка", d: "Среди обломков — герметичный кейс с маркировкой Системы.", m: "Проверка Интеллекта ТН {tn}: прочитать стикер и понять, что внутри.", r: "1 предмет Эпической редкости или ингредиент-загадка" },
    { t: "Ловушка мародёров", d: "Натянутая леска, звон деталей — сверху свисает сеть.", m: "Восприятие ТН {tn} заранее или Ловкость ТН {tn} на уклонение, иначе обездвиживание 1 раунд.", r: "лут мародёров у их лагеря" },
    { t: "Аномалия стихии", d: "Пространство искажено: стихия здесь течёт в обратную сторону.", m: "Проверка Стойкости ТН {tn} при контакте; рядом рождается зверь {el} стихии.", r: "жила стихии: ингредиент уровня" },
    { t: "Облава Системы", d: "Дроны сканируют улицы и фиксируют движения живых.", m: "Скрытность группы ТН {tn}; обнаружение — бой с дронами (TN {tn} по технике).", r: "детали дронов: редкий ингредиент" },
    { t: "Кислотный дождь", d: "Облака идут низко, капли шипят на броне.", m: "Без укрытия — 1к6 урона каждые 2 раунда; Стойкость ТН {tn} держит урон до 1.", r: "сбор конденсата: 2–4 ингредиента" },
    { t: "Трансляция-отголосок", d: "Из мёртвых громкоговорителей идёт старый список выживших.", m: "Слух ТН {tn}: разобрать имена; риск привлечь слушателей.", r: "координаты тайника (событие «Находка» в след. раз)" },
    { t: "Карантинный пост", d: "Последний живой пост раздаёт дозы и сканит кровь.", m: "Харизма ТН {tn} — пройти без укола; укол бьёт по Мудрости (низкой у мертвецов).", r: "аптечка + 1 ингредиент" },
    { t: "Стая на перегонах", d: "Миграция: поток зверей несётся через маршрут.", m: "Восприятие ТН {tn} — уйти с пути; иначе таран массой (урон по уровню).", r: "перья/щетина в потоке: ингредиенты" },
    { t: "Голодный мор", d: "Мелкая живность идёт волной: сотни голодных тварей сметают всё съедобное на своём пути.", m: "Стойкость группы ТН {tn} каждый раунд волны; при провале — 1к6 урона и рассыпанный инвентарь.", r: "после волны: 2–3 ингредиента с тел" },
    { t: "Обвал", d: "Потолок не выдержал — проход назад завален, впереди темнеет никем не тронутый сектор.", m: "Ловкость ТН {tn} каждому при обвале, иначе 1к6 урона и придавлен (выбраться — Атлетика ТН {tn}); путь назад закрыт.", r: "в новом секторе: предмет по уровню + ингредиент" }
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
    const name = part + " " + genitiveRu(src.toLowerCase());
    return {
      kind: "Ингредиент", name: name, rarity: rarity, level: level,
      source: "источник: " + src,
      effect: ING_EFFECTS[rarity],
      price: Math.max(1, Math.round(level * 0.5 * mult)) + " ОР",
      mult: mult
    };
  }

  // v10.1: связное имя локации — согласование состояния с родом типа
  function locName(typeRec, stateRec) {
    const st = stateRec[typeRec.g] || stateRec["м"];
    // 60%: «Тип, состояние» — самый естественный русский оборот
    if (Math.random() < 0.6) return cap(typeRec.t) + ", " + st;
    return cap(st) + " " + typeRec.t;
  }

  function rollLocation(opts) {
    const rr = rollRarity(opts && opts.rarity);
    const rarity = rr.rarity, mult = RAR_MULT[rarity];
    const level = clampLvl(opts && opts.level);
    const els = elementsList();
    const element = pick(els);
    const tn = tnFor(level);
    // обитатели: 1–3 строки — звери/зомби/NPC уровня места, у каждого РОЛЬ
    const inhabitants = [];
    const n = rnd(1, 3);
    for (let i = 0; i < n; i++) {
      const kindRoll = Math.random();
      const lvl2 = Math.max(1, level + rnd(-3, 3));
      const role = " — ур. " + lvl2 + ", " + pick(LOC_ROLES);
      if (kindRoll < 0.5) inhabitants.push("Зверь «" + pick(SPECIES) + "»" + role);
      else if (kindRoll < 0.8) {
        const L = pick(["P", "D", "I", "H", "S", "V", "E", "N"]);
        inhabitants.push("Зомби типа " + L + " («" + ZOMBIE_TAGS[L] + "»)" + role);
      } else inhabitants.push("NPC (" + pick(["Магический", "Технологический", "Генетический"]) + " путь)" + role);
    }
    // находка: мини-лут (1 валюта + 1 предмет)
    const loot = rollLootRow(level, mult).slice(0, 2);
    const typeRec = pick(LOC_TYPES);
    const stateRec = pick(LOC_STATES);
    const feat = pick(LOC_FEATURES);
    const ageYears = rnd(2, 40);
    // v10.1: описание-конструктор — три живых предложения без повторов секций
    const desc = cap(pick(LOC_OPENERS) + " " + ageYears + " " + pluralRu(ageYears, "год", "года", "лет") + " назад: " +
      feat.clause + ". ") +
      pick(LOC_ELEMENT_LINES).replace(/\{el\}/g, element.toLowerCase()).replace(/\{El\}/g, cap(element)) + " " +
      pick(LOC_CLOSERS);
    return {
      kind: "Локация", name: locName(typeRec, stateRec), rarity: rarity, level: level, mult: mult,
      element: element,
      feature: feat.label,
      danger: "рекомендованный уровень " + level + " • ТН проверок " + tn + " • награда: " + Math.max(1, Math.round(level * mult)) + " ОР",
      inhabitants: inhabitants,
      loot: loot,
      desc: desc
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
  globalThis.WORLD_LOC_FEATURES = LOC_FEATURES; // v10.1: для тестов (особенность не противоречит описанию)
})();
