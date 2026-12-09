// 海外の最先端クリニックの医師（T-028）の小窓と案内帯。計算は core/hero/doctor.js
import { h, button, alertDialog } from "../dom.js";
import { CONFIG } from "../../core/config.js";
import { heroOf } from "../../core/career.js";
import { pendingDoctor, canAcceptDoctor, answerDoctor, healedWeeksAfterDoctor } from "../../core/hero/doctor.js";
import { pendingTreatment } from "../../core/hero/injuryTreatment.js";
import { money } from "../format.js";
import { personFace } from "../people.js";
import { sceneView, talk } from "../scene.js";
import { pickDialog, finish } from "./family.js";

/** ホームの「やること」に出すボタン */
export function doctorTodo(app, p, short) {
  if (pendingTreatment(p) || !pendingDoctor(p)) return [];
  return [button(short ? "🩺 医師" : "🩺 最先端クリニック", () => doctorDialog(app), "btn small")];
}

/** 週のまとめ・まとめて進める画面に出す案内帯 */
export function doctorBanner(app, opts = {}) {
  const p = heroOf(app.S.G);
  if (pendingTreatment(p)) return null;
  const offer = pendingDoctor(p);
  if (!offer) return null;
  const check = canAcceptDoctor(p);
  const face = personFace("doctor", { seed: "clinic-doctor", expression: "normal", size: 40 });
  const msg = `海外の最先端クリニックの医師から新しい治療の案内（費用 ${money(offer.cost)}${check.ok ? "" : "・お金不足"}）`;
  return h("div", { class: "banner banner-avatar doctor-banner" },
    face,
    h("div", { class: "doctor-banner-body" },
      h("div", { class: "small" }, `🩺 ${msg}`),
      button("話を聞く", () => doctorDialog(app, opts), "btn small")));
}

/** 医師から新しい治療の案内を聞くダイアログ */
export function doctorDialog(app, opts = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const offer = pendingDoctor(p);
  if (!offer) return;

  const inj = p.life.injury;
  const check = canAcceptDoctor(p);
  const fast = app.S.settings.speed === "fast";
  const afterWeeks = healedWeeksAfterDoctor(inj.weeksLeft);
  const successRate = Math.round(CONFIG.doctor.successChance * 100);

  const face = personFace("doctor", { seed: "clinic-doctor", expression: "normal", size: 52 });
  const scene = sceneView({
    sceneId: "clinic",
    time: "day",
    teamId: p.teamId,
    people: [
      { pos: "left", kind: "doctor", opts: { seed: "clinic-doctor", expression: "normal" } },
      { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life.condition } },
    ],
    fast,
    compact: true,
  });
  const bubble = talk({
    face,
    name: "海外の最先端クリニックの医師",
    lines: [
      `「${inj.name}ですね。海外の最先端クリニックで導入されている新しい治療をご案内できます。」`,
      `「費用は${money(offer.cost)}です。うまくいけば残り${inj.weeksLeft}週が${afterWeeks}週ほどに縮まります（成功の見込み ${successRate}%）。」`,
    ],
    fast,
    compact: true,
  });

  const choices = [
    {
      value: "accept",
      label: "新しい治療を受ける",
      right: money(offer.cost),
      disabled: !check.ok,
      sub: check.ok
        ? `成功なら残り${inj.weeksLeft}週 → ${afterWeeks}週。うまくいかなくても費用以上の影響はありません`
        : "お金が足りない（今回は受けられません）",
    },
    {
      value: "decline",
      label: "断る（ふつうに治す）",
      right: "無料",
      sub: `無理をせず、そのまま休みながら治す（残り${inj.weeksLeft}週）`,
    },
  ];

  pickDialog(
    `🩺 海外の最先端クリニックの医師\n${inj.name}（残り${inj.weeksLeft}週）の新しい治療（${money(offer.cost)}）を受けますか？`,
    choices,
    "決める",
    async (choice) => {
      let res;
      try {
        res = answerDoctor(G, choice);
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

      const exp = res.accepted ? (res.success ? "smile" : "normal") : "normal";
      const line = res.accepted
        ? (res.success
          ? "「良好な経過ですね。無理をせず復帰を目指しましょう。」"
          : "「今回は回復の早まりが見られませんでした。安静にして経過を見ましょう。」")
        : "「承知しました。焦らずしっかり休んで治してください。」";

      const resultScene = sceneView({
        sceneId: "clinic",
        time: "day",
        teamId: p.teamId,
        people: [
          { pos: "left", kind: "doctor", opts: { seed: "clinic-doctor", expression: exp } },
          { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life.condition } },
        ],
        fast,
        compact: true,
      });
      const resultTalk = talk({
        face: personFace("doctor", { seed: "clinic-doctor", expression: exp, size: 48 }),
        name: "海外の最先端クリニックの医師",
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
