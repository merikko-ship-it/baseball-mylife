import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, startWeek, nextGame, beginGame, stepGame, finishWeek, advanceWeek, weekIsWatchable } from "../src/core/career.js";
import { serialize, deserialize } from "../src/core/save.js";
import { createLeague, teamPlayers } from "../src/core/league/season.js";
import { gameIter, newMod } from "../src/core/league/game.js";
import { applyDirect, tacticsAvailable, runnersText } from "../src/core/league/atbat.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };

/** 公式戦の週で、主人公が一軍のスタメンにいる状態にする */
function inSeason(seed) {
  const G = newCareer(seed, HERO);
  const p = heroOf(G);
  while (G.week < phaseWeek("seasonFirst", 1)) advanceWeek(G, { action: "rest" });
  p.life.status = "core"; p.level = "active"; p.life.injury = null; p.injured = false;
  return G;
}

export const tests = {
  "実況で1打席ずつ進めても、おまかせと同じ結果になる": () => {
    const A = inSeason("same-live");
    const B = deserialize(serialize(A));
    startWeek(A, { action: "rest" });
    startWeek(B, { action: "rest" });
    const a = nextGame(A);
    beginGame(B, { interactive: true });
    let e;
    while ((e = stepGame(B, null)).type !== "end");
    equal(JSON.stringify(a.result), JSON.stringify(e.out.result));
    equal(JSON.stringify(a.heroLine), JSON.stringify(e.out.heroLine));
  },

  "実況：打席の前と後で止まり、後には3〜6行の実況が出る": () => {
    const G = inSeason("steps");
    startWeek(G, { action: "rest" });
    ok(weekIsWatchable(G), "公式戦の一軍の週なのに見られない");
    beginGame(G, { interactive: true });
    let pa = 0, res = 0, e, last = null;
    while ((e = stepGame(G, null)).type !== "end") {
      if (e.type === "pa") { pa++; equal(last, null, "打席の前が続いた"); last = "pa"; ok(e.info.pitcher.name && e.info.teams.length === 2); }
      else {
        res++; equal(last, "pa", "打席の前がないのに結果が出た"); last = null;
        ok(e.lines.length >= 2 && e.lines.length <= 7, `実況が${e.lines.length}行`);
        ok(e.lines.every((t) => typeof t === "string" && t.length > 0 && !t.includes("undefined")), e.lines.join("/"));
      }
    }
    ok(pa >= 3, `打席が${pa}回しかない`);
    equal(pa, res);
    equal(G.ws.gamesLeft, G.ws.plan.games - 1);
  },

  "試合の途中で週を終えても、最後まで進めて締める": () => {
    const G = inSeason("mid");
    startWeek(G, { action: "rest" });
    beginGame(G, { interactive: true });
    stepGame(G, null);
    const s = finishWeek(G);
    ok(s.games.length >= 5, `試合が${s.games.length}つ`);
  },

  "指示：読みが当たれば補正が上がり、外れれば下がる": () => {
    const D = CONFIG.league.direct;
    const pitch = { kind: "fast", name: "ストレート", loc: "in" };
    const m1 = newMod(); applyDirect(m1, { pitch: "fast", loc: "in" }, pitch);
    equal(m1.contact, D.bothRight.contact); equal(m1.power, D.bothRight.power);
    const m2 = newMod(); applyDirect(m2, { pitch: "fast", loc: null }, pitch);
    equal(m2.contact, D.oneRight.contact);
    const m3 = newMod(); applyDirect(m3, { pitch: "break", loc: "out" }, pitch);
    equal(m3.contact, D.wrong.contact);
    const m4 = newMod(); applyDirect(m4, { pitch: null, loc: null, style: "aggressive" }, pitch);
    ok(m4.kMul < 1 && m4.bbMul < 1);
  },

  "作戦：走者がいるときだけ選べる": () => {
    const none = tacticsAvailable([null, null, null], 0);
    ok(!none.bunt && !none.hitAndRun && !none.steal);
    const first = tacticsAvailable([{}, null, null], 1);
    ok(first.bunt && first.hitAndRun && first.steal);
    const two = tacticsAvailable([{}, null, null], 2);
    ok(!two.bunt && !two.hitAndRun && two.steal);
    equal(runnersText([{}, null, {}]), "一・三塁");
    equal(runnersText([{}, {}, {}]), "満塁");
  },

  "作戦：バントは送りバントなどになり、盗塁は必ず走る": () => {
    const rng = Rng.fromSeed("tactics");
    const L = createLeague(rng);
    const lineup = teamPlayers(L, 0, "active");
    const evs = {}, pres = { steal: 0 };
    for (let g = 0; g < 60; g++) {
      const hooks = {
        pauseAt: () => false,
        beforePA(ctx) {
          const b = ctx.bases;
          if (ctx.outs < 2 && (b[0] || b[1] || b[2]) && ctx.inning % 2) ctx.mod.tactic = "bunt";
          else if (b[0] && !b[1]) ctx.mod.tactic = "steal";
        },
        afterPA(ctx, r) {
          evs[r.ev] = (evs[r.ev] || 0) + 1;
          pres.steal += r.pre.filter((x) => x.type === "steal").length;
        },
      };
      const it = gameIter(rng, { players: lineup }, { players: teamPlayers(L, 1, "active") }, { stat: null, hooks });
      let r = it.next();
      while (!r.done) r = it.next();
    }
    ok((evs.SAC || 0) > 20, `送りバント ${evs.SAC}`);
    ok((evs.SAC || 0) > (evs.BUNT_FAIL || 0), "バント失敗のほうが多い");
    ok(pres.steal > 30, `盗塁 ${pres.steal}`);
  },
};
