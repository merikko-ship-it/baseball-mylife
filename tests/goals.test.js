import { CONFIG } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { makeGoal, goalProgress, goalsCleared } from "../src/core/hero/goals.js";
import { evaluate } from "../src/core/hero/contract.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "power", draftClass: "col1" };

export const tests = {
  "課題：立場と能力で決まる（二軍は二軍の打率、スタメンのパワー型は本塁打、能力が高いほど高い目標）": () => {
    const G = newCareer("goal-make", HERO);
    const p = heroOf(G);
    p.life.status = "farm";
    equal(makeGoal(p).level, "farm");
    p.life.status = "starter";
    const g1 = makeGoal(p);
    equal(g1.kind, "hr");
    p.ab.power += 20;
    ok(makeGoal(p).target > g1.target, "能力で目標が変わらない");
    p.life.status = "bench";
    equal(makeGoal(p).kind, "hits");
  },

  "課題：オープン戦の終わりに出て、前半の終わりに判定。達成すると信頼度と賞金、契約更改の評価に入る": () => {
    const G = newCareer("goal-flow", HERO);
    const p = heroOf(G);
    let issued = null;
    while (!issued && G.week <= phaseWeek("exhibition", -1) + 1) { const s = advanceWeek(G, { action: "rest" }); issued = s.news.find((n) => n.type === "goal"); }
    ok(issued, "課題が出ていない");
    ok(p.life.goal && p.life.goal.half === "first", "課題がない");
    // 達成したことにする（一軍の課題にして、途中の昇格で先に判定されないように）
    Object.assign(p.life.goal, { kind: "games", target: 0, level: "active" });
    const money = p.life.money;
    let judged = null;
    while (!judged && G.week <= phaseWeek("interleague", -1) + 1) { const s = advanceWeek(G, { action: "rest" }); judged = s.news.find((n) => n.type === "goal" && n.text.includes("達成")); }
    ok(judged, "判定がない");
    ok(p.life.money > money, "賞金が入っていない");
    equal(goalsCleared(p, G.L.year), 1);
    ok(evaluate(p, G.L, null).parts.some((x) => x.text.includes("課題")), "評価点に入っていない");
  },

  "課題の進み具合：課題が出てからの成績で数える": () => {
    const G = newCareer("goal-prog", HERO);
    const p = heroOf(G);
    p.life.status = "starter";
    p.s.hr = 10;
    const g = makeGoal(p);
    g.base = { hr: 10 };
    equal(goalProgress(p, g).value, 0);
    // 二軍の課題の途中で昇格したら、その場で合格
    p.life.goal = { ...makeGoal({ ...p, life: { ...p.life, status: "farm" } }), half: "first", year: G.L.year, status: "farm", base: {} };
    p.life.status = "bench";
    const s = advanceWeek(G, { action: "rest" });
    ok(s.news.some((n) => n.text.includes("昇格したので合格")), "昇格で合格にならない");
    p.s.hr = 10 + g.target;
    ok(goalProgress(p, g).done, "達成にならない");
  },
};
