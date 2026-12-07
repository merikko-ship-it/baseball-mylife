// 監督からの課題（第2弾 2e E2）の達成率。主人公を自動プレイして、課題の種類ごとに何割達成したかを見る
//   node scripts/sim-goals.js --n 20 --years 6
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { newCareer, advanceWeek, heroOf } from "../src/core/career.js";
import { heroKeys } from "../src/core/hero/abilities.js";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const N = Number(opt("n", 20)), YEARS = Number(opt("years", 6));
const ACT = { contact: "batting", power: "slugging", speed: "baserunning", fielding: "defense", arm: "defense", mental: "mental" };
const tally = {};
for (const dc of CONFIG.draftClasses) {
  for (let i = 0; i < N; i++) {
    const G = newCareer(`goals-${dc.id}-${i}`, { name: "試験", pos: CONFIG.positions[i % 8], hand: "右投右打", type: CONFIG.heroTypes[i % 4].id, draftClass: dc.id, age: dc.ages[i % dc.ages.length] });
    const p = heroOf(G);
    for (let w = 0; w < weeksPerYear() * YEARS && !G.retired; w++) {
      const L = p.life;
      const k = heroKeys(p).slice().sort((a, b) => p.ab[a] - p.ab[b])[0];
      advanceWeek(G, L.injury || L.fatigue >= 65 ? { action: "rest" } : { action: ACT[k], extra: L.fatigue <= 25 });
    }
    for (const g of p.life.goalLog || []) {
      const key = g.text.replace(/[0-9.]+/g, "N");
      tally[key] = tally[key] || { n: 0, ok: 0 };
      tally[key].n++; if (g.ok) tally[key].ok++;
    }
  }
}
let n = 0, ok = 0;
for (const [k, v] of Object.entries(tally).sort((a, b) => b[1].n - a[1].n)) { console.log(`${k.padEnd(28)} ${v.n}回 達成${Math.round((v.ok / v.n) * 100)}%`); n += v.n; ok += v.ok; }
console.log(`全体 ${n}回 達成${Math.round((ok / n) * 100)}%`);
