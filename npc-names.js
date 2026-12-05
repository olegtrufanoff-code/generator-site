// npc-names.js — дословный порт generateNPCName из монолита v8.62
// (имена NPC по путям: Технологический / Генетический / остальные) + виджет.
(function () {
  "use strict";

  // Дословно из монолита (v8.x): имена по путям
  function rollNPCName(path, level) {
    if (path === "Технологический") {
      const calls = ["Вектор", "Омега", "Спектр", "Нексус", "Аргус", "Циркон", "Фантом", "Реле", "Кобальт", "Дельта", "Гермес", "Ирис", "Сапфир", "Титан"];
      const serial = Math.floor(Math.random() * 89) + 10;
      const mk = Math.max(1, Math.min(10, Math.ceil(level / 10)));
      return "«" + calls[Math.floor(Math.random() * calls.length)] + "-" + serial + "» Mk." + mk;
    } else if (path === "Генетический") {
      const firsts = ["Клык", "Грыж", "Храп", "Шип", "Мох", "Уррха", "Скрежет", "Плющ", "Гнил", "Роух", "Вьюн", "Цветь", "Игла", "Слизень"];
      const epithets = ["Гнилостный", "Ядовитый", "Дикий", "Мшистый", "Костяной", "Слизкий", "Слепой", "Трёхлапый", "Вывернутый", "Колючий", "Бешеный", "Тихий"];
      return epithets[Math.floor(Math.random() * epithets.length)] + " " + firsts[Math.floor(Math.random() * firsts.length)];
    } else {
      const firsts = ["Морвен", "Азра", "Ксандер", "Лиара", "Тобиас", "Селена", "Каэль", "Дамира", "Дориан", "Эстер", "Роуэн", "Вивиан", "Кассий", "Ниара", "Альден", "Мейра"];
      const places = ["Пепельных Топей", "Гнилых Пустошей", "Тихого Леса", "Каменных Слёз", "Забытых Песков", "Сумеречных Троп", "Стеклянной Пустоши", "Ржавых Холмов", "Мёртвых Топей", "Слепых Туманов"];
      return firsts[Math.floor(Math.random() * firsts.length)] + " из " + places[Math.floor(Math.random() * places.length)];
    }
  }

  // ---------- UI ----------
  if (typeof document !== "undefined" && document.getElementById) {
    const elPath = document.getElementById("npcPath");
    const elLevel = document.getElementById("npcLvl");
    const elList = document.getElementById("npcNameList");
    const btnGo = document.getElementById("btnNpcName");

    if (btnGo && elList) {
      btnGo.addEventListener("click", function () {
        const level = Math.max(1, Math.min(100, Math.floor(Number(elLevel && elLevel.value) || 1)));
        const name = rollNPCName(elPath.value, level);
        const div = document.createElement("div");
        div.className = "npc-name-item";
        div.textContent = name;
        elList.prepend(div);
        while (elList.children.length > 8) elList.removeChild(elList.lastChild);
      });
    }
  }

  globalThis.NPC_ROLL_NAME = rollNPCName;
})();
