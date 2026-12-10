// チーム内のポジション争いの画面（T-052）。計算は core/hero/posBattle.js
import { h, button, alertDialog, bottomSheet } from "../dom.js";
import { prefersReducedMotion } from "../fx.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import {
  battleStanding,
  pendingPosBattle,
  posBattleTitle,
  answerPosBattle,
} from "../../core/hero/posBattle.js";
import { statusLabel } from "../../core/hero/trust.js";
import { managerOf, managerFaceSeed } from "../../core/league/managers.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { sceneView, talk, sceneTime } from "../scene.js";
import { peekName } from "../peek.js";
import { pickDialog, finish } from "./family.js";

function pbFace(G, p, d) {
  const rival = d.rivalId != null ? G.L?.players?.[d.rivalId] : null;
  if (d.kind === "showdown") {
    return personFace("manager", { teamId: p.teamId, expression: "serious", size: 52 });
  }
  if (rival) {
    return avatar(rival, { size: 52, condition: 3, mark: d.kind === "rivalInjury" ? "sweat" : null });
  }
  return personFace("manager", { teamId: p.teamId, expression: "normal", size: 52 });
}

function pbVisual(G, p, d, face, safeLabel, fast) {
  const time = sceneTime(G.week);
  const rival = d.rivalId != null ? G.L?.players?.[d.rivalId] : null;
  let sceneId = p.level === "active" ? "allStar" : "farmField";
  let speaker = rival ? peekName(rival.id, d.rivalName || rival.name) : (d.rivalName || "ライバル");
  let people;

  if (d.kind === "showdown") {
    sceneId = "managerRoom";
    speaker = "監督";
    people = [
      { pos: "left", kind: "manager", opts: { teamId: p.teamId, expression: "serious" } },
      { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
    ];
  } else if (d.kind === "rivalInjury") {
    sceneId = "clinic";
    speaker = "チームの情報";
    people = rival
      ? [
          { pos: "left", kind: "player", player: rival, opts: { injured: true, condition: 1 } },
          { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
        ]
      : [{ pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } }];
  } else {
    people = rival
      ? [
          { pos: "left", kind: "player", player: rival, opts: { condition: 3 } },
          { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
        ]
      : [{ pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } }];
  }

  return {
    scene: sceneView({ sceneId, time, teamId: p.teamId, people, fast, compact: true }),
    talk: talk({
      face,
      name: [posBattleTitle(d), "（", speaker, "）"],
      lines: [d.text, `（決めないまま週を越すと「${safeLabel}」）`],
      fast,
      compact: true,
    }),
  };
}

/** ホームの「やること」に出すボタン */
export function posBattleTodo(app, p, short) {
  const d = pendingPosBattle(p);
  if (!d) return [];
  return [button(short ? "⚔️ 争い" : `⚔️ ${posBattleTitle(d)}`, () => posBattleDialog(app), "btn small")];
}

/** ホームのポジション争い1行バナー（対象がないときは null） */
export function posBattleBanner(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const st = battleStanding(G.L, p, CONFIG, G.week);
  if (!st) return null;
  const r = st.rival;
  const label = st.isDisciple ? `🎓 師弟対決：vs ${r.name}（${st.posLabel}・${r.age}歳）` : `⚔️ ポジション争い：vs ${r.name}（${st.posLabel}・${st.age}歳）`;
  return h("button", {
    type: "button",
    class: "banner small pos-battle-banner",
    onclick: () => posBattleCompareSheet(app),
  },
  h("span", { class: "pb-banner-text" }, label),
  h("span", { class: `pb-badge pb-${st.standing}` }, st.standingLabel));
}

/** 相手と比べる小さな画面（ボトムシート） */
export function posBattleCompareSheet(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const st = battleStanding(G.L, p, CONFIG, G.week);
  if (!st) return;
  const r = st.rival;
  const diffSign = st.diff > 0 ? `+${st.diff}` : st.diff < 0 ? `−${Math.abs(st.diff)}` : "±0";
  const rLevel = r.level === "active" ? "一軍" : "二軍";
  const mgrExp = st.standing === "ahead" ? "smile" : st.standing === "behind" ? "serious" : "normal";

  let sheet;
  const body = [
    h("div", { class: "pb-compare-grid" },
      h("div", { class: "pb-side" },
        avatar(p, { size: 46, condition: p.life.condition }),
        h("div", { class: "pb-side-info" },
          h("div", { class: "pb-side-name" }, peekName(p.id, p.name)),
          h("div", { class: "muted small" }, `${statusLabel(p)}・${p.age}歳`))),
      h("div", { class: "pb-vs" }, "vs"),
      h("div", { class: "pb-side" },
        avatar(r, { size: 46, condition: 3 }),
        h("div", { class: "pb-side-info" },
          h("div", { class: "pb-side-name" }, peekName(r.id, r.name)),
          h("div", { class: "muted small" }, `${rLevel}・${r.age}歳`)))),
    h("div", { class: "pb-rows" },
      h("div", { class: "pb-row" },
        h("span", { class: "pb-row-label" }, st.valLabel),
        h("span", { class: "pb-row-vals" }, `${st.heroVal} vs ${st.rivalVal}（${diffSign}）`)),
      h("div", { class: "pb-row" },
        h("span", { class: "pb-row-label" }, `最近4週の${st.metricLabel}`),
        h("span", { class: "pb-row-vals" }, `${st.heroRecentText} vs ${st.rivalRecentText}`)),
      h("div", { class: "pb-row" },
        h("span", { class: "pb-row-label" }, "監督の信頼度"),
        h("span", { class: "pb-row-vals" }, `${Math.round(p.life.trust)} / 100`))),
    h("div", { class: "pb-manager-box" },
      (() => {
        const mgr = managerOf(G.L, p.teamId);
        return personFace("manager", { seed: managerFaceSeed(mgr, p.teamId), teamId: p.teamId, age: mgr?.age, expression: mgrExp, size: 42 });
      })(),
      h("div", { class: "pb-manager-body" },
        h("div", { class: "pb-manager-head" },
          h("span", { class: "small muted" }, `監督の見立て（${st.kind === "chase" ? "挑戦" : "防衛"}・${st.weeks}週目）`),
          h("span", { class: `pb-badge pb-${st.standing}` }, st.standingLabel)),
        h("p", { class: "pb-manager-text" }, st.viewText))),
    st.showdownActive
      ? h("div", { class: "pb-showdown-note small" }, `🔥 今週は${r.name}との直接対決！ 今週の${st.metricLabel}で勝負が決まる`)
      : null,
  ];

  sheet = bottomSheet({
    title: st.isDisciple ? `🎓 師弟対決（${st.posLabel}）` : `⚔️ ポジション争い（${st.posLabel}）`,
    body,
    actions: button("とじる", () => sheet.close(), "btn secondary"),
    ariaLabel: st.isDisciple ? "師弟対決の比較" : "ポジション争いの比較",
    noAnim: app.S.settings.speed === "fast" || prefersReducedMotion(),
  });
}

/** できごとの選択小窓 */
export function posBattleDialog(app) {
  const G = app.S.G, p = heroOf(G);
  const d = pendingPosBattle(p);
  if (!d) return;
  const safe = d.choices.find((c) => c.id === d.safe);
  const face = pbFace(G, p, d);
  const fast = app.S.settings.speed === "fast";
  const visual = pbVisual(G, p, d, face, safe.label, fast);
  pickDialog(`⚔️ ${posBattleTitle(d)}\n${d.text}\n（決めないまま週を越すと「${safe.label}」）`,
    d.choices.map((c) => ({ value: c.id, label: c.label, sub: c.sub })), "決める", async (choice) => {
      let news;
      try { news = answerPosBattle(G, choice); } catch (e) { await alertDialog(String(e.message)); return; }
      G.log = G.log || [];
      for (const n of news) G.log.push({ year: G.L.year, week: G.week, ...n });
      await finish(app, news.map((n) => n.text).join("\n"));
    }, "あとで", null, face, visual);
}
