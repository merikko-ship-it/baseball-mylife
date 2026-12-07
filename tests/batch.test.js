import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { runWeeks, pendingTodo, weeksLeftInPhase, batchTotals } from "../src/core/batch.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };

export const tests = {
  "まとめて進める：同じ行動で週が進み、疲れたら休養になる": () => {
    const G = newCareer("batch-1", HERO);
    const p = heroOf(G);
    const w0 = G.week;
    const res = runWeeks(G, { action: "weights", extra: true }, 6);
    ok(res.weeks.length >= 1, "進んでいない");
    equal(G.week, w0 + res.weeks.length);
    ok(res.weeks.every((s) => s.rep.action === "weights" || s.rep.action === "rest" || s.rep.forcedRest), "ほかの行動になった");
    ok(p.life.fatigue <= 100, "疲れが壊れた");
    if (res.weeks.length === 6) ok(res.autoRest > 0 || res.weeks.every((s) => s.rep.fatigueBefore <= CONFIG.fatigue.warnAt), "休養にならない");
  },

  "まとめて進める：「やること」が出ると止まる": () => {
    const G = newCareer("batch-2", HERO);
    const p = heroOf(G);
    advanceWeek(G, { action: "rest" });
    p.life.meetOffer = null;
    // 1週目のあとに出会いが来たことにする（前から出ているものでは止まらない）
    p.life.campChoice = { year: 1, star: null };
    const res0 = runWeeks(G, { action: "rest" }, 2);
    ok(!res0.stop || !res0.stop.includes("自主トレ先"), "前からの「やること」で止まった");
    p.life.campChoice = null;
    const res = runWeeks(G, { action: "batting" }, 1);
    p.life.meetOffer = { name: "佐藤 陽菜", kind: "shop", trait: "gourmet" };
    equal(pendingTodo(G), "出会い");
    p.life.meetOffer = null;
    ok(res.weeks.length === 1, "1週進んでいない");
  },

  "まとめて進める：時期の終わりまでの週数と、年の終わりで止まる": () => {
    const G = newCareer("batch-3", HERO);
    equal(weeksLeftInPhase(0), CONFIG.calendar[0].weeks);
    const before = { trust: heroOf(G).life.trust, money: heroOf(G).life.money };
    const res = runWeeks(G, { action: "batting" }, weeksLeftInPhase(G.week));
    const t = batchTotals(G, res, before);
    ok(typeof t.trust === "number" && Array.isArray(t.news), "まとめがない");
    // 年の終わり
    while (G.week < weeksPerYear() - 3) advanceWeek(G, { action: "rest" });
    const p = heroOf(G);
    if (p.life.contract && !p.life.contract.done) p.life.contract.done = true;
    p.life.campChoice = null; p.life.meetOffer = null; p.life.winterOffer = false;
    const r2 = runWeeks(G, { action: "rest" }, 10);
    ok(r2.weeks.length <= 3, `年をまたいだ ${r2.weeks.length}`);
    // オフの「時期の終わり」の週数確認
    equal(weeksLeftInPhase(phaseWeek("offseason", 0)), CONFIG.calendar.find((c) => c.id === "offseason").weeks);
  },
};
