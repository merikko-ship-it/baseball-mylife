// 画面部分の入口。計算は src/core/ に任せ、ここでは表示と操作だけを扱う。
import { CONFIG, weeksPerYear } from "../core/config.js";

const TABS = {
  home: { title: "ホーム", render: renderHome },
  stats: { title: "成績", render: () => placeholder("自分の成績・チームの順位・リーグのランキングがここに入ります。") },
  news: { title: "新聞", render: () => placeholder("スポーツ新聞の最新号と過去の号がここに入ります。") },
  settings: { title: "設定", render: renderSettings },
};

const screen = document.getElementById("screen");
const titleEl = document.getElementById("screen-title");

function show(tabId) {
  const tab = TABS[tabId] || TABS.home;
  titleEl.textContent = tab.title;
  screen.replaceChildren(tab.render());
  for (const b of document.querySelectorAll(".tab")) {
    if (b.dataset.tab === tabId) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}

function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...children);
  return e;
}

function placeholder(text) {
  return el("div", { className: "card" }, el("p", { className: "muted" }, text));
}

// まだゲームの中身がないので、暦の一覧を出して core が読めていることを見せる
function renderHome() {
  const frag = document.createDocumentFragment();
  frag.append(
    el("div", { className: "card" },
      el("h2", {}, "第1弾 準備中"),
      el("p", { className: "muted" }, `1年は${weeksPerYear()}週。ここに今週の予定と体調・信頼度・貯金が並びます。`)),
  );
  const dl = el("dl", { className: "kv" });
  for (const p of CONFIG.calendar) dl.append(el("dt", {}, `${p.month}月 ${p.name}`), el("dd", {}, `${p.weeks}週`));
  frag.append(el("div", { className: "card" }, el("h2", {}, "1年の流れ"), dl));
  frag.append(el("button", { className: "btn", disabled: true }, "行動を選ぶ"));
  return frag;
}

function renderSettings() {
  return el("div", { className: "card" },
    el("h2", {}, "セーブ管理"),
    el("p", { className: "muted" }, "書き出し・読み込みは M4 で作ります。"));
}

document.querySelector(".tab-bar").addEventListener("click", (e) => {
  const b = e.target.closest(".tab");
  if (b) show(b.dataset.tab);
});

show("home");
