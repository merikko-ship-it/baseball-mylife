// 新監督との面談（T-055）。計算は core/league/managers.js
import { button, alertDialog } from "../dom.js";
import { heroOf } from "../../core/career.js";
import {
  pendingManagerInterview,
  answerManagerInterview,
  managerFaceSeed,
} from "../../core/league/managers.js";
import { personFace } from "../people.js";
import { pickDialog, finish } from "./family.js";
import { sceneView, talk, sceneTime } from "../scene.js";

/** ホームの「やること」に出すボタン */
export function managerInterviewTodo(app, p, short) {
  const d = pendingManagerInterview(p);
  if (!d) return [];
  return [button(short ? "🧢 新監督面談" : "🧢 新監督との面談", () => managerInterviewDialog(app), "btn small")];
}

/** 新監督との面談の小窓（顔・名前・スタイル・ひと言・2選択肢） */
export function managerInterviewDialog(app) {
  const G = app.S.G, p = heroOf(G);
  const d = pendingManagerInterview(p);
  if (!d) return;
  const fast = app.S.settings.speed === "fast";
  const seed = managerFaceSeed({ name: d.managerName, since: d.managerSince }, p.teamId);
  const face = personFace("manager", { seed, teamId: p.teamId, age: d.managerAge, expression: "normal", size: 52 });
  const time = sceneTime(G.week);
  const visual = {
    scene: sceneView({
      sceneId: "managerRoom",
      time,
      teamId: p.teamId,
      people: [
        { pos: "left", kind: "manager", opts: { seed, teamId: p.teamId, age: d.managerAge, expression: "normal" } },
        { pos: "right", kind: "hero", player: p, opts: { condition: p.life.condition } },
      ],
      fast,
      compact: true,
    }),
    talk: talk({
      face,
      name: `${d.managerName}監督（${d.styleName}）`,
      lines: [d.text, `【${d.styleName}】${d.styleDesc}`],
      fast,
      compact: true,
    }),
  };

  pickDialog(
    `🧢 新監督との面談（${d.managerName}・${d.styleName}）\n${d.text}`,
    d.choices.map((c) => ({ value: c.id, label: c.label, sub: c.sub })),
    "答える",
    async (choice) => {
      let news;
      try {
        news = answerManagerInterview(G, choice);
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
    visual
  );
}
