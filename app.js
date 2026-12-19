"use strict";
const $ = (id) => document.getElementById(id),
  dialog = document.querySelector("dialog");
const tg = window.Telegram?.WebApp,
  native = tg && tg.platform !== "unknown" && tg.platform;
const defaults = () => ({
  locations: [],
  categories: [],
  keywords: [],
  exclude_words: [],
  mode: "or",
  phone_only: false,
  min_rating: 0,
  min_price: null,
  max_price: null,
  discount: 0,
});
let settings = defaults(),
  data = {},
  timer,
  confirmAction,
  selected,
  kind;
const normalize = (v) => v.trim().toLowerCase().replaceAll("ё", "е");
function theme(dark) {
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  $("theme")
    .querySelector("use")
    .setAttribute("href", dark ? "#sun" : "#moon");
  const vars = {
    bg: "secondary_bg_color",
    card: "bg_color",
    ink: "text_color",
    muted: "hint_color",
    blue: "button_color",
    on: "button_text_color",
  };
  for (const [k, v] of Object.entries(vars))
    root.style.setProperty(
      "--" + k,
      native && dark === (tg.colorScheme === "dark")
        ? tg.themeParams[v] || ""
        : "",
    );
}
function feedback() {
  if (native && tg.isVersionAtLeast("6.1"))
    tg.HapticFeedback.selectionChanged();
}
function toast(text) {
  clearTimeout(timer);
  $("toast").textContent = text;
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 3500);
}
function modal(title, body, action, button = "Понятно") {
  $("source").hidden = title !== "Помощь" || !!native;
  $("title").textContent = title;
  $("content").textContent = body;
  $("find").hidden = true;
  $("apply").textContent = button;
  confirmAction = action;
  dialog.showModal();
  if (native) tg.MainButton.hide();
}
$("close").onclick = () => dialog.close();
dialog.onclose = () => {
  if (native) tg.MainButton.show();
};
$("apply").onclick = () => {
  dialog.close();
  confirmAction?.();
  feedback();
};
$("faq").onclick = () =>
  modal(
    "Помощь",
    "Укажите регионы, категории и цену. Без выбора поиск идёт по всей Беларуси и всем категориям.\n\nРазделяйте фразы запятыми. «ИЛИ» — хотя бы одна фраза, «И» — все фразы. Минус-слова исключают объявления.\n\nСкидка считается от медианы цен минимум пяти похожих объявлений. Если включён фильтр телефона, рейтинга или скидки, объявления без подтверждённых данных не пройдут.\n\n" +
      (native
        ? "Сохраните настройки, затем отправьте /resume в чате бота."
        : "В браузере настройки сохраняются только на этом устройстве. Для уведомлений откройте «Настройки» в клавиатуре бота и отправьте /resume."),
  );
$("minusHelp").onclick = () =>
  modal(
    "Минус-слова",
    "Объявление будет исключено, если содержит хотя бы одну из указанных фраз. Например: на запчасти, обмен, копия.",
  );
$("theme").onclick = () => {
  const dark = !document.documentElement.classList.contains("dark");
  theme(dark);
  if (!native) localStorage.radarTheme = dark ? "dark" : "light";
};
$("reset").onclick = () =>
  modal(
    "Сбросить все фильтры?",
    "Вернутся исходные значения. Для применения изменений сохраните настройки.",
    () => {
      settings = defaults();
      render();
    },
    "Сбросить",
  );
const names = {};
function chips(key) {
  const box = $(key + "Chips");
  box.replaceChildren();
  const values = settings[key];
  if ($(key + "Value"))
    $(key + "Value").textContent = values.length
      ? "Выбрано: " + values.length
      : key === "locations"
        ? "Вся Беларусь"
        : "Все категории";
  for (const v of values) {
    const btn = document.createElement("button");
    btn.textContent = (key === "locations" ? names[v] : null) || v;
    btn.setAttribute("aria-label", "Удалить: " + btn.textContent);
    btn.onclick = () => {
      settings[key] = values.filter((x) => x !== v);
      chips(key);
      feedback();
    };
    box.append(btn);
  }
}
function mode(value) {
  settings.mode = value;
  document
    .querySelectorAll("[data-mode]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.mode === value)),
    );
}
function render() {
  for (const k of Object.keys(settings)) {
    if (Array.isArray(settings[k])) chips(k);
    else if (k === "mode") mode(settings.mode);
    else if (k === "phone_only") $(k).checked = settings[k];
    else
      $(k).value = k === "discount" && !settings[k] ? "" : (settings[k] ?? "");
  }
  $("keywords").value = $("exclude_words").value = "";
}
function add(k) {
  const input = $(k);
  for (const term of input.value
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean))
    if (!settings[k].some((x) => normalize(x) === normalize(term)))
      settings[k].push(term);
  input.value = "";
  chips(k);
}
for (const b of document.querySelectorAll("[data-add]")) {
  const k = b.dataset.add;
  b.onclick = () => {
    if (!$(k).value.trim()) {
      $(k).focus();
      toast("Введите слово или фразу");
      return;
    }
    add(k);
    feedback();
  };
  $(k).onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      add(k);
    }
  };
}
for (const b of document.querySelectorAll("[data-mode]"))
  b.onclick = () => {
    mode(b.dataset.mode);
    feedback();
  };
function picker() {
  const q = normalize($("find").value),
    root = $("content"),
    regions = kind === "locations",
    open = new Set(
      [...root.querySelectorAll("details[open]")].map((d) => d.dataset.id),
    );
  root.replaceChildren();
  const highlight = (name) => {
    const span = document.createElement("span"),
      i = normalize(name).indexOf(q);
    if (!q || i < 0) span.textContent = name;
    else {
      const m = document.createElement("mark");
      m.textContent = name.slice(i, i + q.length);
      span.append(name.slice(0, i), m, name.slice(i + q.length));
    }
    return span;
  };
  function row(parent, id, name, group, children = []) {
    const label = document.createElement("label"),
      input = document.createElement("input");
    input.type = "checkbox";
    input.checked = id ? selected.has(id) : !selected.size;
    input.onchange = () => {
      if (!id) selected.clear();
      else if (input.checked) {
        if (group) selected.delete(group);
        children.forEach((x) => selected.delete(x));
        selected.add(id);
      } else selected.delete(id);
      const scroll = root.scrollTop;
      picker();
      root.scrollTop = scroll;
      feedback();
    };
    label.append(input, highlight(name));
    parent.append(label);
  }
  if (!q) row(root, "", regions ? "Вся Беларусь" : "Все категории");
  for (const [id, [name, items]] of Object.entries(data[kind])) {
    const ids = Object.keys(items),
      match = normalize(name).includes(q),
      list = ids.filter((i) => match || normalize(items[i]).includes(q));
    if (!match && !list.length) continue;
    if (!ids.length) {
      row(root, id, name);
      continue;
    }
    const d = document.createElement("details"),
      s = document.createElement("summary");
    d.dataset.id = id;
    d.open = !!q || open.has(id);
    const n = selected.has(id)
      ? "все"
      : ids.filter((i) => selected.has(i)).length;
    s.append(highlight(name), n ? " · " + n : "");
    d.append(s);
    row(
      d,
      id,
      regions ? (id === "r7" ? "Весь Минск" : "Вся область") : "Вся категория",
      null,
      ids,
    );
    for (const i of list) row(d, i, items[i], id);
    root.append(d);
  }
  if (!root.childElementCount) root.textContent = "Ничего не найдено";
  $("apply").textContent =
    "Готово" + (selected.size ? " · " + selected.size : "");
}
$("find").oninput = picker;
for (const b of document.querySelectorAll("[data-picker]"))
  b.onclick = () => {
    kind = b.dataset.picker;
    if (!data[kind]) return toast("Справочник недоступен. Обновите страницу.");
    selected = new Set(settings[kind]);
    modal(kind === "locations" ? "Регионы поиска" : "Категории", "", () => {
      settings[kind] = [...selected];
      chips(kind);
    });
    $("find").hidden = false;
    $("find").value = "";
    $("find").placeholder =
      kind === "locations" ? "Область, город или район" : "Найти категорию";
    picker();
    $("find").focus();
  };
function save() {
  for (const k of ["keywords", "exclude_words"]) add(k);
  for (const k of ["min_price", "max_price", "discount", "min_rating"]) {
    const el = $(k);
    if (!el.checkValidity()) {
      el.reportValidity();
      return;
    }
    settings[k] =
      el.value === "" ? (k === "discount" ? 0 : null) : Number(el.value);
  }
  if (settings.max_price !== null && settings.min_price > settings.max_price) {
    $("max_price").focus();
    return toast("Цена «До» должна быть не меньше цены «От»");
  }
  settings.phone_only = $("phone_only").checked;
  const raw = JSON.stringify(settings);
  if (new TextEncoder().encode(raw).length > 4096)
    return toast("Слишком много фильтров для Telegram. Сократите список.");
  feedback();
  if (native) {
    if (!new URLSearchParams(location.search).has("s"))
      return toast("Откройте настройки через /settings в чате бота");
    tg.sendData(raw);
  } else {
    try {
      localStorage.radar = raw;
      toast("Настройки сохранены в этом браузере");
    } catch {
      toast("Браузер запретил сохранение");
    }
  }
}
async function init() {
  theme(
    native
      ? tg.colorScheme === "dark"
      : localStorage.radarTheme
        ? localStorage.radarTheme === "dark"
        : matchMedia("(prefers-color-scheme: dark)").matches,
  );
  if (native) {
    $("save").hidden = true;
    tg.ready();
    tg.expand();
    tg.onEvent("themeChanged", () => theme(tg.colorScheme === "dark"));
    tg.MainButton.setText("Сохранить настройки");
    tg.MainButton.onClick(save);
    tg.MainButton.show();
  }
  $("save").onclick = save;
  const [locations, cats] = await Promise.all(
    ["regions", "categories"].map((k) =>
      fetch(k + ".json").then((r) => r.json()),
    ),
  );
  data.locations = locations;
  data.categories = {};
  for (const [k, [name, items]] of Object.entries(locations)) {
    names[k] = name;
    Object.assign(names, items);
  }
  for (const [name, items] of Object.entries(cats))
    data.categories[name] = [
      name,
      Object.fromEntries(items.map((i) => [i, i])),
    ];
  const encoded = new URLSearchParams(location.search).get("s");
  let saved = {};
  if (encoded) {
    const bytes = Uint8Array.from(
      atob(encoded.replaceAll("-", "+").replaceAll("_", "/")),
      (c) => c.charCodeAt(0),
    );
    saved = await new Response(
      new Blob([bytes])
        .stream()
        .pipeThrough(new DecompressionStream("deflate")),
    ).json();
  } else if (!native) saved = JSON.parse(localStorage.radar || "{}");
  for (const k in settings) if (k in saved) settings[k] = saved[k];
  render();
}
init().catch(() => {
  if (native) tg.MainButton.hide();
  $("save").disabled = true;
  toast("Не удалось загрузить настройки. Откройте приложение заново.");
});
