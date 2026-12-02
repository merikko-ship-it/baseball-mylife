// 特殊能力の強さの一覧。同じ打者10人に、特殊能力を1つだけ持たせて何百試合も打たせ、持っていないときと比べる
//   node scripts/sim-abilities.js              各 400試合 × 打者10人
//   node scripts/sim-abilities.js --games 800
import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { createLeague, teamPlayers } from "../src/core/league/season.js";
import { playGame } from "../src/core/league/game.js";
import { blankBatting, avg, ops, f3 } from "../src/core/league/stats.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const GAMES = Number(opt("games", 400));

const rng = Rng.fromSeed("abilities");
const L = createLeague(rng);
const mine = teamPlayers(L, 0, "active");
const batters = mine.filter((p) => p.role === "f").slice(0, 10);
const original = new Map(batters.map((b) => [b, b.skills]));

/** 打者10人に skills を持たせて GAMES 試合。打撃と盗塁・失策を合計する */
function run(skills) {
  for (const b of batters) b.skills = skills ? { ...skills } : undefined;
  const tot = { ...blankBatting(), pos: undefined };
  const seed = Rng.fromSeed("same-games"); // どの能力でも同じ試合の並び
  for (let g = 0; g < GAMES; g++) {
    const before = new Map(batters.map((b) => [b, { ...b.s }]));
    playGame(seed, { players: mine }, { players: teamPlayers(L, 1 + (g % 11), "active") }, { stat: "s" });
    for (const b of batters) {
      const x = before.get(b);
      for (const k of ["pa", "ab", "h", "d", "t", "hr", "bb", "so", "sb", "cs", "e", "r", "rbi"]) tot[k] += b.s[k] - x[k];
    }
  }
  return tot;
}

const base = run(null);
const line = (name, s) => {
  const d = ops(s) - ops(base);
  const per = (k) => ((s[k] / s.pa) * 600).toFixed(1);
  return `${name.padEnd(12, "　")} 打率${f3(avg(s))} OPS${f3(ops(s))}（${d >= 0 ? "+" : ""}${d.toFixed(3)}） 600打席あたり 本${per("hr")} 四球${per("bb")} 三振${per("so")} 盗塁${per("sb")} 得点${per("r")} 失策${((s.e / s.pa) * 600).toFixed(1)}`;
};
console.log(`打者${batters.length}人 × ${GAMES}試合（同じ試合の並びで、特殊能力だけ変える）`);
console.log(line("なし", base));
for (const d of CONFIG.skills.defs) {
  if (["durable", "recovery", "sunshine", "oldInjury"].includes(d.id)) continue; // 試合の外で効く
  if (d.kind === "grade") {
    console.log(line(`${d.name} A`, run({ [d.id]: "A" })));
    console.log(line(`${d.name} G`, run({ [d.id]: "G" })));
  } else {
    const sk = { [d.id]: true };
    if (d.kind === "super") sk[d.base] = skillBase(d.base);
    console.log(line(`${d.name}${d.kind === "super" ? "＋元" : ""}`, run(sk)));
  }
}
function skillBase(id) {
  return CONFIG.skills.defs.find((x) => x.id === id).kind === "grade" ? "B" : true;
}
for (const b of batters) b.skills = original.get(b);
