// 画面部分の入口：今の画面を描き、画面の切り替えとセーブをまとめる。
// 計算は src/core/ に任せ、ここでは表示と操作だけを扱う。
import { h, dismissBottomSheet } from "./dom.js";
import { initPlayerPeek, dismissPlayerPeek } from "./peek.js";
import { loadSettings, saveSettings, saveToSlot, loadCustomRoster, deleteCustomRoster } from "./storage.js";
import { initSfx, setSfxEnabled } from "./sfx.js";
import { dismissActiveClash } from "./fx.js";
import { applyRosterPack } from "../core/roster.js";
import { titleScreen, slotsScreen, manageScreen } from "./screens/title.js";
import { createScreen, draftScreen, revealScreen } from "./screens/create.js";
import { homeScreen, actionsScreen } from "./screens/home.js";
import { gamesScreen, summaryScreen, yearEndScreen, awakenScreen } from "./screens/week.js";
import { interviewScreen } from "./screens/interview.js";
import { statsScreen, newsScreen, settingsScreen } from "./screens/tabs.js";
import { liveScreen } from "./screens/live.js";
import { contractScreen } from "./screens/contract.js";
import { moneyScreen } from "./screens/money.js";
import { upgradeScreen } from "./screens/upgradeHost.js";
import { phase3Screen } from "./screens/hobbyCraftLabHost.js";
import { outingScreen } from "./screens/outingHost.js";
import { batchScreen } from "./screens/batch.js";
import { retireScreen, hallScreen } from "./screens/retire.js";
import { meetingScreen } from "./screens/meeting.js";
import { achievementsScreen } from "./screens/achievements.js";
import { albumScreen } from "./screens/album.js";

const SCREENS = {
  title: titleScreen, slots: slotsScreen, manage: manageScreen,
  create: createScreen, draft: draftScreen, reveal: revealScreen,
  home: homeScreen, actions: actionsScreen, contract: contractScreen, money: moneyScreen, upgrade: upgradeScreen, phase3: phase3Screen, outing: outingScreen, batch: batchScreen, retire: retireScreen, hall: hallScreen, meeting: meetingScreen, achievements: achievementsScreen, album: albumScreen,
  games: gamesScreen, live: liveScreen, interview: interviewScreen, summary: summaryScreen, yearEnd: yearEndScreen, awaken: awakenScreen,
  stats: statsScreen, news: newsScreen, settings: settingsScreen,
};
const TAB_SCREENS = ["home", "stats", "news", "settings"];

export const app = {
  S: {
    screen: "title",
    params: {},
    G: null, // 遊んでいる選手生活
    slot: null, // セーブ枠の番号
    newHero: null, // 選手作成中の入力
    flow: null, // 週の途中の状態（行動・試合・まとめ）
    settings: loadSettings(),
  },

  /** 画面を切り替える */
  go(screen, params = {}) {
    dismissActiveClash();
    dismissPlayerPeek();
    dismissBottomSheet();
    this.S.screen = screen;
    this.S.params = params;
    initSfx({ enabled: app.S.settings.sound !== false });
render();
    window.scrollTo(0, 0);
  },

  /** 今の画面を描き直す（同じ画面のまま中身を変えたいとき） */
  refresh() {
    dismissPlayerPeek();
    dismissBottomSheet();
    initSfx({ enabled: app.S.settings.sound !== false });
render();
  },

  /** 今の選手生活をセーブ枠に保存する */
  async save() {
    const S = this.S;
    if (!S.G || S.slot === null) return;
    if (!S.settings.firstPlayed) this.updateSettings({ firstPlayed: Date.now() });
    await saveToSlot(S.slot, S.G);
  },

  updateSettings(patch) {
    Object.assign(this.S.settings, patch);
    saveSettings(this.S.settings);
    if ("sound" in patch) setSfxEnabled(this.S.settings.sound !== false);
  },

  /** タイトルに戻る（遊んでいた選手生活は閉じる） */
  toTitle() {
    this.S.G = null;
    this.S.slot = null;
    this.S.flow = null;
    this.go("title");
  },
};

const screenEl = document.getElementById("screen");
const titleEl = document.getElementById("screen-title");
const subEl = document.getElementById("screen-sub");
const tabBar = document.querySelector(".tab-bar");

function render() {
  const S = app.S;
  const fn = SCREENS[S.screen] || SCREENS.title;
  let out;
  try {
    out = fn(app, S.params || {});
  } catch (e) {
    console.error(e);
    out = { title: "エラー", body: h("div", { class: "card" }, h("p", {}, "画面を表示できませんでした。"), h("pre", { class: "muted small" }, String(e && e.message))) };
  }
  titleEl.textContent = out.title || "野球マイライフ";
  subEl.textContent = out.sub || "";
  screenEl.dataset.screen = S.screen; // 画面ごとの細かい見た目の調整用
  screenEl.replaceChildren(...[].concat(out.body).filter(Boolean));
  const showTabs = !!S.G && TAB_SCREENS.includes(S.screen);
  tabBar.hidden = !showTabs;
  document.body.classList.toggle("no-tabs", !showTabs);
  document.body.classList.toggle("dark", S.screen === "awaken"); // 覚醒の演出だけ暗転
  for (const b of tabBar.querySelectorAll(".tab")) {
    if (b.dataset.tab === S.screen) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
}

tabBar.addEventListener("click", (e) => {
  const b = e.target.closest(".tab");
  if (b) app.go(b.dataset.tab);
});

try {
  const savedRoster = loadCustomRoster();
  if (savedRoster) applyRosterPack(savedRoster);
} catch {
  deleteCustomRoster();
}

initSfx({ enabled: app.S.settings.sound !== false });
initPlayerPeek(app);
render();

// 手元で動かしているときだけ、確かめ用に外から触れるようにする
if (["localhost", "127.0.0.1"].includes(location.hostname)) window.__yml = app;
