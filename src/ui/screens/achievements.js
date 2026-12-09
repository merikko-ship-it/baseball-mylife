// 実績の一覧画面と達成トースト（T-053・375px 縦画面）
import { h, button, card } from "../dom.js";
import { CONFIG, weeksPerYear } from "../../core/config.js";
import { weekInfo, weekLabel } from "../../core/calendar.js";
import { heroOf } from "../../core/career.js";
import {
  ACHIEVEMENT_CATS,
  ACHIEVEMENT_DEFS,
  ensureAchievements,
  achievementProgress,
  achievementReward,
} from "../../core/hero/achievements.js";

/** 達成日の短い表記（旧セーブ由来は「以前から」、通常は「X年目Y月」） */
export function formatAchievementDate(rec, cfg = CONFIG) {
  if (!rec) return "";
  if (rec.legacy || rec.year == null) return "以前から";
  const maxW = Math.max(0, weeksPerYear(cfg) - 1);
  const w = Math.max(0, Math.min(rec.week ?? 0, maxW));
  const info = weekInfo(w, cfg);
  return `${rec.year}年目${info.month}月`;
}

/** 実績達成トースト（小さく上部に表示・タップまたは一定時間で消える） */
export function showAchievementToasts(items, opts = {}) {
  if (typeof document === "undefined" || !document.body || !Array.isArray(items) || !items.length) return null;
  for (const old of document.querySelectorAll(".ach-toast")) old.remove();
  const first = items[0];
  const msg = items.length === 1
    ? `🏅 実績達成！「${first.name}」${first.rewardText ? `（${first.rewardText}）` : ""}`
    : `🏅 実績達成！「${first.name}」ほか${items.length - 1}件`;
  const toast = h("button", {
    type: "button",
    class: "ach-toast" + (opts.fast ? " is-fast" : ""),
    "aria-live": "polite",
    onclick: () => toast.remove(),
  }, msg);
  document.body.append(toast);
  const ms = opts.fast ? 1600 : 2800;
  setTimeout(() => {
    if (toast.parentNode) toast.remove();
  }, ms);
  return toast;
}

export function achievementsScreen(app, params = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const map = ensureAchievements(p) || {};
  const prog = achievementProgress(p);
  const catFilter = params.cat || "all";
  const backScreen = params.back || "stats";
  const backParams = params.backParams || { view: "me" };
  const pct = prog.total ? Math.round((prog.unlocked / prog.total) * 100) : 0;

  const headCard = h("section", { class: "card ach-head-card" },
    h("div", { class: "ach-head-top" },
      button("← もどる", () => app.go(backScreen, backParams), "btn small secondary ach-back-btn"),
      h("div", { class: "ach-count" }, `🏅 ${prog.unlocked} / ${prog.total}`)),
    h("div", { class: "ach-prog-bar", role: "progressbar", "aria-valuenow": prog.unlocked, "aria-valuemin": 0, "aria-valuemax": prog.total },
      h("div", { style: `width:${pct}%` })));

  const chips = h("div", { class: "ach-filters", role: "group", "aria-label": "分類" },
    [["all", "すべて", prog.unlocked, prog.total], ...ACHIEVEMENT_CATS.map((c) => [c.id, `${c.icon} ${c.name}`, prog.byCat[c.id]?.unlocked || 0, prog.byCat[c.id]?.total || 0])]
      .map(([id, label, u, t]) => h("button", {
        type: "button",
        class: "chip-btn ach-filter-btn",
        "aria-pressed": String(catFilter === id),
        onclick: () => app.go("achievements", { ...params, cat: id }),
      }, `${label} ${u}/${t}`)));

  const cats = catFilter === "all" ? ACHIEVEMENT_CATS : ACHIEVEMENT_CATS.filter((c) => c.id === catFilter);
  const sections = cats.map((cat) => {
    const defs = ACHIEVEMENT_DEFS.filter((d) => d.cat === cat.id);
    const rew = achievementReward(cat.id, CONFIG);
    const cProg = prog.byCat[cat.id] || { unlocked: 0, total: defs.length };
    const rows = defs.map((def) => {
      const rec = map[def.id];
      const unlocked = !!rec;
      const hiddenLocked = !!def.hidden && !unlocked;
      const icon = hiddenLocked ? "❓" : def.icon;
      const name = hiddenLocked ? "？？？" : def.name;
      const desc = hiddenLocked ? "？？？" : def.desc;
      return h("div", { class: "ach-row " + (unlocked ? "is-unlocked" : "is-locked") },
        h("span", { class: "ach-icon", "aria-hidden": "true" }, icon),
        h("div", { class: "ach-info" },
          h("div", { class: "ach-name" }, name),
          h("div", { class: "ach-desc" }, desc)),
        h("div", { class: "ach-meta" }, unlocked ? formatAchievementDate(rec, CONFIG) : "未達成"));
    });
    return card(
      h("span", { class: "ach-cat-head" },
        h("span", {}, `${cat.icon} ${cat.name}（${cProg.unlocked}/${cProg.total}）`),
        h("span", { class: "ach-cat-rew" }, `報酬：${rew.label}`)),
      h("div", { class: "ach-list" }, rows));
  });

  return {
    title: "実績の一覧",
    sub: weekLabel(G.L.year, G.week),
    body: [headCard, chips, ...sections],
  };
}
