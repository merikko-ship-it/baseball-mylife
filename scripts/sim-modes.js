// 指示モードのバランス確認。同じ打者に、指示の出し方を変えて何千試合も打たせ、成績を比べる
//   node scripts/sim-modes.js                  各方針 300試合 × 打者10人
//   node scripts/sim-modes.js --games 500
// 方針：
//   おまかせ   ：指示なし
//   でたらめ   ：狙い球・コースを毎回でたらめに指定
//   傾向を読む ：投手のタイプ（直球の割合）を見て多いほうを狙う。コースはおまかせ
//   積極的 / じっくり：打ち方だけ指定
//   毎回的中   ：狙い球もコースも必ず当たる（ずる。上限の確認用）
import { Rng } from "../src/core/rng.js";
import { createLeague, teamPlayers } from "../src/core/league/season.js";
import { gameIter } from "../src/core/league/game.js";
import { choosePitch, applyDirect, fastballShare } from "../src/core/league/atbat.js";
import { blankBatting, avg, obp, ops, f3 } from "../src/core/league/stats.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const GAMES = Number(opt("games", 300));
const BATTERS = 10;

const POLICIES = {
  "おまかせ": () => null,
  "でたらめ": (rng) => ({ pitch: rng.pick(["fast", "break"]), loc: rng.pick(["in", "out"]), style: null, tactic: null }),
  "傾向を読む": (rng, pitcher) => ({ pitch: fastballShare(pitcher) >= 0.5 ? "fast" : "break", loc: null, style: null, tactic: null }),
  "積極的": () => ({ pitch: null, loc: null, style: "aggressive", tactic: null }),
  "じっくり": () => ({ pitch: null, loc: null, style: "patient", tactic: null }),
  "毎回的中": "perfect",
};

const rng = Rng.fromSeed("modes");
const narr = Rng.fromSeed("modes-narr");
const L = createLeague(rng);
const batters = teamPlayers(L, 0, "active").filter((p) => p.role === "f").slice(0, BATTERS);

console.log(`打者${batters.length}人 × ${GAMES}試合ずつ（同じ打者・同じ相手で方針だけ変える）`);
const rows = [];
for (const [name, pol] of Object.entries(POLICIES)) {
  const tot = blankBatting();
  let reads = 0, hits2 = 0;
  for (const b of batters) {
    const s = blankBatting();
    for (let g = 0; g < GAMES; g++) {
      const hooks = {
        pauseAt: () => false,
        beforePA(ctx) {
          if (ctx.batter !== b) return;
          const pitch = choosePitch(narr, ctx.pitcher);
          let input = pol === "perfect" ? { pitch: pitch.kind, loc: pitch.loc, style: null, tactic: null } : pol(narr, ctx.pitcher);
          if (input) {
            const r = applyDirect(ctx.mod, input, pitch);
            if (input.pitch || input.loc) { reads++; if (r.right && !r.wrong) hits2++; }
          }
        },
      };
      // 相手は毎試合ちがう球団
      const opp = 1 + (g % 11);
      const before = { ...b.s };
      const it = gameIter(rng, { players: teamPlayers(L, 0, "active") }, { players: teamPlayers(L, opp, "active") }, { stat: "s", hooks });
      let r = it.next();
      while (!r.done) r = it.next();
      for (const k of ["pa", "ab", "h", "d", "t", "hr", "bb", "so"]) s[k] += b.s[k] - before[k];
    }
    for (const k of ["pa", "ab", "h", "d", "t", "hr", "bb", "so"]) tot[k] += s[k];
  }
  rows.push({ name, s: tot, readRate: reads ? hits2 / reads : null });
}

const base = rows[0].s;
for (const r of rows) {
  const s = r.s;
  const per600 = (k) => ((s[k] / s.pa) * 600).toFixed(1);
  console.log(
    `${r.name.padEnd(6, "　")} 打率${f3(avg(s))} 出塁${f3(obp(s))} OPS${f3(ops(s))}（${ops(s) >= ops(base) ? "+" : ""}${(ops(s) - ops(base)).toFixed(3)}）` +
    ` 600打席あたり 本塁打${per600("hr")} 四球${per600("bb")} 三振${per600("so")}` +
    (r.readRate !== null ? ` 読みの的中${Math.round(r.readRate * 100)}%` : ""),
  );
}
