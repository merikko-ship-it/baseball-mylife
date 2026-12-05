// 迷うできごと（第2弾 2e E3）の小窓。計算は core/hero/dilemmas.js
import { button, alertDialog } from "../dom.js";
import { heroOf } from "../../core/career.js";
import { pendingDilemma, dilemmaTitle, answerDilemma } from "../../core/hero/dilemmas.js";
import { avatar } from "../avatar.js";
import { personFace } from "../people.js";
import { pickDialog, finish } from "./family.js";

function dilemmaFace(G, p, d) {
  switch (d.kind) {
    case "hideInjury":
      return personFace("staff", { seed: `team-trainer-${p.teamId}`, variant: "trainer", expression: "serious", size: 56 });
    case "trade":
      return personFace("president", { teamId: p.teamId, expression: "serious", size: 56 });
    case "advice":
      return personFace("coach", { teamId: p.teamId, expression: "serious", size: 56 });
    case "interview":
      return personFace("reporter", { seed: `dilemma-interview-${d.year}-${d.week}`, expression: "smile", size: 56 });
    case "junior": {
      const y = Object.values(G.L.players).find((x) => !x.hero && x.teamId === p.teamId && x.name === d.name);
      return y ? avatar(y, { size: 56, condition: 3 }) : personFace("coach", { teamId: p.teamId, expression: "normal", size: 56 });
    }
    case "cm":
      return personFace("reporter", { seed: `dilemma-cm-${d.year}-${d.week}`, expression: "smile", size: 56 });
    default:
      return null;
  }
}

/** ホームの「やること」に出すボタン */
export function dilemmaTodo(app, p, short) {
  const d = pendingDilemma(p);
  if (!d) return [];
  return [button(short ? "🤔 迷う" : `🤔 ${dilemmaTitle(d)}`, () => dilemmaDialog(app), "btn small")];
}

export function dilemmaDialog(app) {
  const G = app.S.G, p = heroOf(G);
  const d = pendingDilemma(p);
  if (!d) return;
  const safe = d.choices.find((c) => c.id === d.safe);
  const face = dilemmaFace(G, p, d);
  pickDialog(`🤔 ${dilemmaTitle(d)}\n${d.text}\n（決めないまま週を越すと「${safe.label}」）`,
    d.choices.map((c) => ({ value: c.id, label: c.label, sub: c.sub })), "決める", async (choice) => {
      let news;
      try { news = answerDilemma(G, choice); } catch (e) { await alertDialog(String(e.message)); return; }
      G.log = G.log || [];
      for (const n of news) G.log.push({ year: G.L.year, week: G.week, ...n });
      await finish(app, news.map((n) => n.text).join("\n"));
    }, "あとで", null, face);
}
