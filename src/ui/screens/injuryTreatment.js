// ケガの治し方を選ぶ小窓と案内帯（T-054）。計算は core/hero/injuryTreatment.js
import { h, button, alertDialog } from "../dom.js";
import { heroOf } from "../../core/career.js";
import { pendingTreatment, treatmentOptions, applyTreatment } from "../../core/hero/injuryTreatment.js";
import { money } from "../format.js";
import { personFace } from "../people.js";
import { sceneView, talk } from "../scene.js";
import { pickDialog, finish } from "./family.js";

/** ホームの「やること」に出すボタン */
export function injuryTreatmentTodo(app, p, short) {
  if (!pendingTreatment(p)) return [];
  return [button(short ? "🩹 治し方" : "🩹 ケガの治し方を選ぶ", () => injuryTreatmentDialog(app), "btn small")];
}

/** 週のまとめに出す案内帯 */
export function injuryTreatmentBanner(app, opts = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  if (!pendingTreatment(p)) return null;
  const inj = p.life.injury;
  const face = personFace("doctor", { seed: "team-doctor", expression: "normal", size: 40 });
  return h("div", { class: "banner red banner-avatar injury-treatment-banner" },
    face,
    h("div", { class: "doctor-banner-body" },
      h("div", { class: "small" }, `🩹 ${inj.name}（残り${inj.weeksLeft}週）の治し方を決める`),
      button("治し方を選ぶ", () => injuryTreatmentDialog(app, opts), "btn small")));
}

/** ケガの治し方を選ぶ小窓 */
export function injuryTreatmentDialog(app, opts = {}) {
  const G = app.S.G;
  const p = heroOf(G);
  const info = treatmentOptions(G);
  if (!info.eligible || !info.injury) return;
  const inj = info.injury;
  const fast = app.S.settings.speed === "fast";

  const face = personFace("doctor", { seed: "team-doctor", expression: "normal", size: 52 });
  const scene = sceneView({
    sceneId: "clinic",
    time: "day",
    teamId: p.teamId,
    people: [
      { pos: "left", kind: "doctor", opts: { seed: "team-doctor", expression: "normal" } },
      { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life.condition } },
    ],
    fast,
    compact: true,
  });

  const bubble = talk({
    face,
    name: "球団のチームドクター",
    lines: [
      `${inj.name}で全治${inj.weeksLeft}週の見込みです。治療の方針をどうしますか？`,
      "（決めないまま次の週へ進むと「じっくり治す」になります）",
    ],
    fast,
    compact: true,
  });

  const headerNode = h("div", { class: "injury-treat-head" },
    bubble,
    info.contextLine ? h("div", { class: "injury-context-line" }, `📌 ${info.contextLine}`) : null);

  const choices = info.options.map((o) => ({
    value: o.id,
    label: o.label,
    right: o.id === "surgery" ? `${money(o.cost)}・${o.weeksAfter}週` : `残り${o.weeksAfter}週`,
    disabled: !o.ok,
    sub: o.ok ? o.sub : `${o.reason}（必要：${money(o.cost)}）`,
  }));

  pickDialog(
    `🩹 ケガの治し方を選ぶ（${inj.name}・全治${inj.weeksLeft}週）`,
    choices,
    "この方針でいく",
    async (choice) => {
      let res;
      try {
        res = applyTreatment(G, choice);
      } catch (e) {
        await alertDialog(String(e.message));
        return;
      }
      G.log = G.log || [];
      for (const n of res.news) G.log.push({ year: G.L.year, week: G.week, ...n });
      if (opts.summary && Array.isArray(opts.summary.news)) {
        if (choice === "surgery") {
          opts.summary.news = opts.summary.news.filter((n) => n.type !== "doctor");
        }
        opts.summary.news.push(...res.news);
      }

      const exp = choice === "rest" ? "normal" : choice === "early" ? "serious" : "smile";
      const line = choice === "early"
        ? "「痛みをおしての早期復帰ですね。復帰後の再発には十分気をつけてください。」"
        : choice === "surgery"
          ? "「手術で根本から治しましょう。しっかりリハビリして完全復活を目指しましょう。」"
          : "「焦らずじっくり治しましょう。今できるトレーニングを続けてください。」";

      const resultScene = sceneView({
        sceneId: "clinic",
        time: "day",
        teamId: p.teamId,
        people: [
          { pos: "left", kind: "doctor", opts: { seed: "team-doctor", expression: exp } },
          { pos: "right", kind: "hero", player: p, opts: { wearCap: false, condition: p.life.condition } },
        ],
        fast,
        compact: true,
      });
      const resultTalk = talk({
        face: personFace("doctor", { seed: "team-doctor", expression: exp, size: 48 }),
        name: "球団のチームドクター",
        lines: [line, res.news[0].text],
        fast: true,
        compact: true,
      });
      await finish(app, res.news.map((n) => n.text).join("\n"), { scene: resultScene, talk: resultTalk });
    },
    "あとで決める",
    null,
    face,
    { scene, talk: headerNode }
  );
}
