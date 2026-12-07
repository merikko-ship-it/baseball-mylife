// ライバル（第2弾 2b）の確かめ。主人公を自動プレイして、ライバルの育ち方・対決の数・タイトルを見る
//   node scripts/sim-rivals.js --n 12 --years 10
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { newCareer, advanceWeek, heroOf } from "../src/core/career.js";
import { heroKeys } from "../src/core/hero/abilities.js";
import { overall } from "../src/core/league/player.js";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const N = Number(opt("n", 12)), YEARS = Number(opt("years", 10));
const ACT = { contact: "batting", power: "slugging", speed: "baserunning", fielding: "defense", arm: "defense", mental: "mental" };
const byYear = Array.from({ length: YEARS }, () => ({ hero: [], duel: [], title: [], pa: [], heroActive: 0, rivalActive: 0 }));
let titles = { duel: 0, title: 0, hero: 0 }, h2h = { ab: 0, h: 0, hr: 0, so: 0 }, injuries = 0, retired = 0, races = { won: 0, n: 0 }, careers = 0;
for (const dc of CONFIG.draftClasses) {
  for (let i = 0; i < N; i++) {
    careers++;
    const G = newCareer(`rv-${dc.id}-${i}`, { name: "試験", pos: CONFIG.positions[i % 8], hand: "右投右打", type: CONFIG.heroTypes[i % 4].id, draftClass: dc.id, age: dc.ages[i % dc.ages.length] });
    const p = heroOf(G);
    for (let y = 0; y < YEARS && !G.retired; y++) {
      let lastPA = p.life.rivals.list[0].h2h.pa;
      const evalWeek = phaseWeek("seasonSecond", -1);
      for (let w = 0; w < weeksPerYear() && !G.retired; w++) {
        const L = p.life;
        const k = heroKeys(p).slice().sort((a, b) => p.ab[a] - p.ab[b])[0];
        if (w === evalWeek) {
          const R = byYear[y];
          R.hero.push(overall(p));
          for (const r of p.life.rivals.list) { const x = G.L.players[r.id]; if (x) { R[r.kind].push(overall(x)); if (r.kind === "duel" && x.level === "active") R.rivalActive++; } }
          if (p.level === "active") R.heroActive++;
        }
        const s = advanceWeek(G, L.injury || L.fatigue >= 65 ? { action: "rest" } : { action: ACT[k], extra: L.fatigue <= 25 });
        for (const n of s.news) if (n.type === "rival" && n.text.includes("離脱")) injuries++;
        const ye = s.yearEnd ? s.yearEnd.news : [];
        for (const n of ye) {
          if (n.type !== "rival") continue;
          if (n.text.includes("引退")) retired++;
          if (n.text.startsWith("今季の") && n.text.includes("自分")) { races.n++; if (n.text.includes("こっちの勝ち")) races.won++; }
        }
      }
      byYear[y].pa.push(p.life.rivals.list[0].h2h.pa - lastPA);
    }
    for (const r of p.life.rivals.list) { const x = G.L.players[r.id]; if (x) titles[r.kind] += x.titles.filter((t) => !t.name.startsWith("ベストナイン") && !t.name.startsWith("守備")).length; }
    titles.hero += p.titles.filter((t) => !t.name.startsWith("ベストナイン") && !t.name.startsWith("守備")).length;
    const d = p.life.rivals.list[0].h2h;
    for (const k in h2h) h2h[k] += d[k];
  }
}
const mean = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : "—");
console.log("年目  主人公の総合 対決の相手 タイトルの相手  対決の打席/年  主人公が一軍 相手が一軍");
byYear.forEach((r, i) => console.log(`${String(i + 1).padStart(3)}   ${mean(r.hero).padStart(6)}   ${mean(r.duel).padStart(8)}   ${mean(r.title).padStart(8)}   ${mean(r.pa).padStart(10)}   ${String(Math.round((r.heroActive / Math.max(1, r.hero.length)) * 100)).padStart(8)}%  ${String(Math.round((r.rivalActive / Math.max(1, r.duel.length)) * 100)).padStart(6)}%`));
console.log(`${careers}人 × ${YEARS}年`);
console.log(`タイトル（表彰を除く）1人あたり：対決の相手 ${(titles.duel / careers).toFixed(2)}・タイトル争いの相手 ${(titles.title / careers).toFixed(2)}・主人公 ${(titles.hero / careers).toFixed(2)}`);
console.log(`通算の対決（主人公の打撃）：${h2h.ab}打数${h2h.h}安打 打率${(h2h.h / Math.max(1, h2h.ab)).toFixed(3)} ${h2h.hr}本 ${h2h.so}三振`);
console.log(`タイトル争いで主人公が勝った年：${races.won}/${races.n}（${Math.round((races.won / Math.max(1, races.n)) * 100)}%）`);
console.log(`ライバルのケガ ${injuries}回・引退 ${retired}人`);
