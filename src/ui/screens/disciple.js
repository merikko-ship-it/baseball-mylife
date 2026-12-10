// 後輩に教える（弟子をとる：T-059）の画面。計算は core/hero/disciple.js
import { h, button, alertDialog } from "../dom.js";
import { heroOf } from "../../core/career.js";
import { pendingDiscipleOffer, answerDiscipleOffer } from "../../core/hero/disciple.js";
import { mateAffinity } from "../../core/hero/mates.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { sceneView, talk, sceneTime } from "../scene.js";
import { peekName, openPlayerPeek } from "../peek.js";
import { pickDialog, finish } from "./family.js";

/** ホームの「やること」に出すボタン */
export function discipleTodo(app, p, short) {
  const d = pendingDiscipleOffer(p);
  if (!d) return [];
  return [button(short ? "🎓 弟子入り" : "🎓 弟子入りの申し出", () => discipleOfferDialog(app), "btn small")];
}

/** ホームの「🎓 弟子：○○（22歳・二軍）」1行バナー（押すと弟子の能力と成績） */
export function discipleBanner(app) {
  const G = app?.S?.G;
  const p = G ? heroOf(G) : null;
  const d = p?.life?.disciple;
  if (!d || d.id == null) return null;
  const dp = G.L?.players?.[d.id];
  if (!dp) return null;
  const lv = dp.level === "active" ? "一軍" : "二軍";
  const aff = Math.round(mateAffinity(p, dp));
  return h("button", {
    type: "button",
    class: "banner small disciple-banner",
    onclick: () => openPlayerPeek(app, dp.id),
  },
  h("span", { class: "disciple-banner-text" }, `🎓 弟子：${dp.name}（${dp.age}歳・${lv}）`),
  h("span", { class: "disciple-aff-badge" }, `親密度 ${aff}`));
}

/** 弟子入りの申し出の小窓 */
export function discipleOfferDialog(app) {
  const G = app.S.G;
  const p = heroOf(G);
  const d = pendingDiscipleOffer(p);
  if (!d) return;
  const safe = d.choices.find((c) => c.id === d.safe);
  const c0 = d.candidates?.[0];
  const p0 = c0 ? G.L?.players?.[c0.id] : null;
  const face = p0
    ? avatar(p0, { size: 52, condition: 3 })
    : personFace("manager", { teamId: p.teamId, expression: "normal", size: 52 });
  const fast = app.S.settings.speed === "fast";
  const time = sceneTime(G.week);
  const makeScene = (candId = null) => {
    const target = (candId != null ? G.L?.players?.[candId] : null) || p0;
    const people = target
      ? [
          { pos: "left", kind: "player", player: target, opts: { condition: 3 } },
          { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
        ]
      : [{ pos: "center", kind: "hero", player: p, opts: { condition: p.life.condition } }];
    return sceneView({
      sceneId: p.level === "active" ? "managerRoom" : "farmField",
      time,
      teamId: p.teamId,
      people,
      fast,
      compact: true,
    });
  };
  const speaker = p0 ? peekName(p0.id, p0.name) : "若手選手";
  const visual = {
    scene: makeScene(c0?.id),
    talk: talk({
      face,
      name: ["弟子入りの申し出（", speaker, "）"],
      lines: [d.text, `（決めないまま週を越すと「${safe?.label || "今回は断る"}」）`],
      fast,
      compact: true,
    }),
    onPickScene: (val) => {
      const m = d.choices.find((c) => c.id === val);
      return makeScene(m?.candidateId ?? null);
    },
  };

  pickDialog(
    `🎓 弟子入りの申し出\n${d.text}`,
    d.choices.map((c) => ({ value: c.id, label: c.label, sub: c.sub })),
    "決める",
    async (choice) => {
      let news;
      try {
        news = answerDiscipleOffer(G, choice);
      } catch (e) {
        await alertDialog(String(e.message));
        return;
      }
      G.log = G.log || [];
      for (const n of news) G.log.push({ year: G.L.year, week: G.week, ...n });
      await finish(app, news.map((n) => n.text).join("\n"));
    },
    "あとで",
    null,
    face,
    visual,
  );
}
