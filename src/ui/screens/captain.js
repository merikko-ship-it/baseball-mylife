// キャプテン就任の打診（T-029）の小窓と案内帯。計算は core/hero/captain.js
import { h, button, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { pendingCaptainOffer, answerCaptainOffer } from "../../core/hero/captain.js";
import { teamShort } from "../format.js";
import { personFace } from "../people.js";
import { sceneView, talk, sceneTime } from "../scene.js";
import { pickDialog, finish } from "./family.js";

/** ホームの「やること」に出すボタン */
export function captainTodo(app, p, short) {
  if (!pendingCaptainOffer(p)) return [];
  return [button(short ? "🎖️ キャプテン" : "🎖️ キャプテンの打診", () => captainDialog(app), "btn small")];
}

/** 週のまとめ・まとめて進める画面に出す案内帯 */
export function captainBanner(app, opts = {}) {
  const p = heroOf(app.S.G);
  const offer = pendingCaptainOffer(p);
  if (!offer) return null;
  const face = personFace("manager", { teamId: p.teamId, expression: "normal", size: 40 });
  return h("div", { class: "banner banner-avatar doctor-banner" },
    face,
    h("div", { class: "doctor-banner-body" },
      h("div", { class: "small" }, "🎖️ 監督から今季のキャプテン就任を打診された"),
      button("話を聞く", () => captainDialog(app, opts), "btn small")));
}

/** キャプテン就任の打診を聞くダイアログ */
export function captainDialog(app, opts = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const offer = pendingCaptainOffer(p);
  if (!offer) return;

  const C = CONFIG.captain;
  const fast = app.S.settings.speed === "fast";
  const time = sceneTime(G.week);
  const face = personFace("manager", { teamId: p.teamId, expression: "normal", size: 52 });
  const scene = sceneView({
    sceneId: "managerRoom",
    time,
    teamId: p.teamId,
    people: [
      { pos: "left", kind: "manager", opts: { teamId: p.teamId, expression: "normal" } },
      { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
    ],
    fast,
    compact: true,
  });
  const bubble = talk({
    face,
    name: "監督",
    lines: [
      `「${p.name}、今季の${teamShort(p.teamId)}のキャプテンを任せてみたい。信頼できるお前がチームを引っ張ってくれないか」`,
      `（在任中は信頼度とファンが増えやすい〔×${C.trustMul}〕。ただ、${C.loseStreakThreshold}連敗以上するとやる気が下がりやすい）`,
    ],
    fast,
    compact: true,
  });

  const choices = [
    {
      value: "accept",
      label: "キャプテンを引き受ける",
      sub: `背番号の横に「C」がつく。信頼度・ファン ×${C.trustMul}／連敗時は責任を感じる`,
    },
    {
      value: "decline",
      label: "断る（プレーに専念する）",
      sub: offer.prevCaptainName
        ? `打診を辞退する（引き続き${offer.prevCaptainName}がキャプテンを務める）`
        : "打診を辞退して、自分のプレーに集中する",
    },
  ];

  pickDialog(
    `🎖️ 監督からの打診\n今季のキャプテンを引き受けますか？`,
    choices,
    "決める",
    async (choice) => {
      let res;
      try {
        res = answerCaptainOffer(G, choice);
      } catch (e) {
        await alertDialog(String(e.message));
        return;
      }
      G.log = G.log || [];
      for (const n of res.news) G.log.push({ year: G.L.year, week: G.week, ...n });
      if (opts.summary && Array.isArray(opts.summary.news)) opts.summary.news.push(...res.news);
      if (opts.batchTotals && Array.isArray(opts.batchTotals.news)) {
        const w = Math.max(0, G.week - 1);
        opts.batchTotals.news.push(...res.news.map((n) => ({ ...n, week: w })));
      }

      const exp = res.accepted ? "smile" : "normal";
      const line = res.accepted
        ? "「よし、頼んだぞ！ 今日からチームの顔として引っ張っていってくれ」"
        : "「そうか、分かった。自分のプレーでチームを勢いづけてくれ」";

      const resultScene = sceneView({
        sceneId: "managerRoom",
        time,
        teamId: p.teamId,
        people: res.accepted
          ? [{ pos: "left", kind: "manager", opts: { teamId: p.teamId, expression: "smile" } }]
          : [
              { pos: "left", kind: "manager", opts: { teamId: p.teamId, expression: "normal" } },
              { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
            ],
        pose: res.accepted ? { poseId: "captain", hero: p, teamId: p.teamId, pos: "right" } : null,
        fast,
        compact: true,
      });
      const resultTalk = talk({
        face: personFace("manager", { teamId: p.teamId, expression: exp, size: 48 }),
        name: "監督",
        lines: [line, res.news[0].text],
        fast: true,
        compact: true,
      });
      await finish(app, res.news.map((n) => n.text).join("\n"), { scene: resultScene, talk: resultTalk });
    },
    "あとで",
    null,
    face,
    { scene, talk: bubble }
  );
}
