// 迷うできごと（第2弾 2e E3）の小窓。計算は core/hero/dilemmas.js
import { button, alertDialog } from "../dom.js";
import { heroOf } from "../../core/career.js";
import { pendingDilemma, dilemmaTitle, answerDilemma } from "../../core/hero/dilemmas.js";
import { pickDialog, finish } from "./family.js";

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
  pickDialog(`🤔 ${dilemmaTitle(d)}\n${d.text}\n（決めないまま週を越すと「${safe.label}」）`,
    d.choices.map((c) => ({ value: c.id, label: c.label, sub: c.sub })), "決める", async (choice) => {
      let news;
      try { news = answerDilemma(G, choice); } catch (e) { await alertDialog(String(e.message)); return; }
      G.log = G.log || [];
      for (const n of news) G.log.push({ year: G.L.year, week: G.week, ...n });
      await finish(app, news.map((n) => n.text).join("\n"));
    });
}
