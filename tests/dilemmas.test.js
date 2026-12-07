import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { pendingDilemma, answerDilemma } from "../src/core/hero/dilemmas.js";
import { pendingTodo } from "../src/core/batch.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "power", draftClass: "col1" };

/** 迷いが出るまで休養で進める */
function untilDilemma(G, maxWeeks = weeksPerYear() * 3) {
  for (let i = 0; i < maxWeeks; i++) {
    advanceWeek(G, { action: "rest" });
    const d = pendingDilemma(heroOf(G));
    if (d) return d;
  }
  return null;
}

export const tests = {
  "迷う：何年かやれば出て、「やること」になる。答えないまま週を越すと無難なほうになる": () => {
    const G = newCareer("dl-flow", HERO);
    const d = untilDilemma(G);
    ok(d, "迷いが出ない");
    equal(pendingTodo(G), "迷うできごと");
    const s = advanceWeek(G, { action: "rest" });
    ok(s.news.some((n) => n.text.includes("決めきれない")), "無難なほうに決まっていない");
    ok(!pendingDilemma(heroOf(G)) || pendingDilemma(heroOf(G)) !== d, "同じ迷いが残っている");
    equal(heroOf(G).life.dilemmaLog.at(-1).choice, d.safe);
  },

  "迷う：トレードを受けると球団が変わる（名簿・先輩も入れ替わり）。次の新聞の1面になる": () => {
    const G = newCareer("dl-trade", HERO);
    const p = heroOf(G), L = G.L;
    const from = p.teamId;
    const to = (from + 1) % 6 === from ? from + 2 : (from % 6 === 5 ? from - 1 : from + 1);
    p.life.dilemma = { kind: "trade", pending: true, year: L.year, week: G.week, to, choices: [{ id: "go" }, { id: "stay" }], safe: "stay" };
    const news = answerDilemma(G, "go");
    equal(p.teamId, to);
    ok(!L.teams[from].players.includes(p.id) && L.teams[to].players.includes(p.id), "名簿が直っていない");
    ok(news.some((n) => n.type === "trade"), "移籍の知らせがない");
    ok(!p.life.mentor || L.players[p.life.mentor.id].teamId === to, "先輩が前の球団のまま");
    advanceWeek(G, { action: "rest" });
    const issue = G.paper.issues.at(-1);
    ok(issue.head.includes("移籍"), `1面が移籍でない：${issue.head}`);
  },

  "迷う：コーチに従うと、はまれば能力と経験点が上がり、合わなければ下がる。同じ迷いなら結果は同じ": () => {
    const sumExp = (e) => Object.values(e || {}).reduce((a, b) => a + b, 0);
    const run = () => {
      const G = newCareer("dl-advice", HERO);
      const p = heroOf(G);
      p.life.dilemma = { kind: "advice", pending: true, year: 1, week: 3, key: "contact", choices: [{ id: "coach" }, { id: "mentor" }], safe: "mentor" };
      const before = { ab: p.ab.contact, exp: sumExp(p.life.exp) };
      const news = answerDilemma(G, "coach");
      return { d: p.ab.contact - before.ab, exp: sumExp(p.life.exp) - before.exp, text: news.map((n) => n.text).join("\n") };
    };
    const a = run(), b = run();
    equal(a.d, b.d);
    equal(a.exp, b.exp);
    ok((a.d > 0 && a.exp > 0 && a.text.includes("経験点を得た") && !a.text.includes("伸びしろ")) || (a.d < 0 && a.exp === 0), `変化がおかしい ${JSON.stringify(a)}`);
  },

  "迷う：ケガを隠して出ると、ケガか信頼度アップのどちらか。正直に言うと疲れが取れる": () => {
    const G = newCareer("dl-hide", HERO);
    const p = heroOf(G);
    p.life.fatigue = 70;
    const trust = p.life.trust;
    p.life.dilemma = { kind: "hideInjury", pending: true, year: 1, week: 12, choices: [{ id: "hide" }, { id: "honest" }], safe: "honest" };
    answerDilemma(G, "hide");
    ok(p.life.injury || p.life.trust > trust, "何も起きていない");
    p.life.injury = null; p.injured = false;
    p.life.dilemma = { kind: "hideInjury", pending: true, year: 1, week: 13, choices: [{ id: "hide" }, { id: "honest" }], safe: "honest" };
    answerDilemma(G, "honest");
    ok(p.life.fatigue <= 50, "疲れが取れていない");
  },
};
