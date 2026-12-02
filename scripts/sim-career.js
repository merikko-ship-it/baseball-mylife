// 起用のバランス確認。主人公をリーグに入れて自動プレイし、何年目に一軍・スタメン・主力になるかを見る
//   node scripts/sim-career.js                  各区分40人 × 8年、練習はいちばん低い能力から
//   node scripts/sim-career.js --n 20 --years 6 --policy focus   タイプの能力ばかり練習する
import { CONFIG } from "../src/core/config.js";
import { newCareer, advanceWeek, heroOf } from "../src/core/career.js";
import { overall } from "../src/core/league/player.js";
import { f3 } from "../src/core/league/stats.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const N = Number(opt("n", 40));
const YEARS = Number(opt("years", 8));
const POLICY = opt("policy", "balanced");
const ONLY = opt("class", null);

const ACTION_FOR = { contact: "batting", power: "slugging", speed: "baserunning", fielding: "defense", arm: "defense", mental: "mental" };
const TYPE_KEY = { contact: "contact", power: "power", speed: "speed", fielding: "fielding" };
const ORDER = ["ikusei", "farm", "bench", "starter", "core"];

function choose(p, week, info) {
  const life = p.life;
  if (life.injury || life.fatigue >= 65) return { action: "rest" };
  if (life.motivation < 30 && life.money > 20) return { action: "play" };
  let target;
  if (POLICY === "focus") target = Math.random() < 0.7 ? TYPE_KEY[p.heroType] : CONFIG.ability.keys.slice().sort((a, b) => p.ab[a] - p.ab[b])[0];
  else target = CONFIG.ability.keys.slice().sort((a, b) => p.ab[a] - p.ab[b])[0];
  if (info.specialPractice && life.fatigue <= 40) return { action: "special", target };
  return { action: ACTION_FOR[target], extra: life.fatigue <= 25 };
}

function run(dc, i) {
  const G = newCareer(`career-${dc.id}-${i}`, {
    name: "試験", pos: CONFIG.positions[i % 8], hand: "右投右打",
    type: CONFIG.heroTypes[i % 4].id, draftClass: dc.id, age: dc.ages[i % dc.ages.length],
  });
  const p = heroOf(G);
  const first = {}; // 立場ごとに最初に届いた年
  const years = [];
  for (let y = 1; y <= YEARS; y++) {
    const weeksAt = { ikusei: 0, farm: 0, bench: 0, starter: 0, core: 0 };
    for (let w = 0; w < 41; w++) {
      advanceWeek(G, choose(p, w, { specialPractice: w >= 2 && w <= 5 }));
      const st = p.life.status;
      if (w >= 9 && w <= 33) weeksAt[st]++; // 公式戦の週にどの立場だったか
      if (first[st] === undefined) first[st] = y;
    }
    const h = p.history[p.history.length - 1];
    years.push({ year: y, age: p.age - 1, ovr: overall(p), weeksAt, s: h.s, trust: p.life.trust });
  }
  return { first, years };
}

const t0 = Date.now();
console.log(`方針「${POLICY}」、各区分${N}人 × ${YEARS}年`);
for (const dc of CONFIG.draftClasses) {
  if (ONLY && dc.id !== ONLY) continue;
  const recs = [];
  for (let i = 0; i < N; i++) recs.push(run(dc, i));
  console.log(`\n■ ${dc.name}`);
  // 年ごとの「公式戦の期間にいちばん長くいた立場」の分布
  for (let y = 0; y < YEARS; y++) {
    const dist = { ikusei: 0, farm: 0, bench: 0, starter: 0, core: 0 };
    let g = 0, pa = 0, h = 0, ab = 0, hr = 0, ovr = 0, trust = 0;
    for (const r of recs) {
      const yr = r.years[y];
      const main = ORDER.reduce((a, b) => (yr.weeksAt[b] > yr.weeksAt[a] ? b : a), "farm");
      dist[main]++;
      g += yr.s.g; pa += yr.s.pa; h += yr.s.h; ab += yr.s.ab; hr += yr.s.hr; ovr += yr.ovr; trust += yr.trust;
    }
    const d = ORDER.filter((k) => dist[k]).map((k) => `${CONFIG.statuses.find((s) => s.id === k).name}${Math.round((dist[k] / recs.length) * 100)}%`).join(" ");
    console.log(`  ${y + 1}年目（能力${(ovr / recs.length).toFixed(0)} 信頼${(trust / recs.length).toFixed(0)}）: ${d.padEnd(40)} 一軍 平均${(g / recs.length).toFixed(0)}試合 ${(pa / recs.length).toFixed(0)}打席 打率${f3(ab ? h / ab : 0)} ${(hr / recs.length).toFixed(1)}本`);
  }
  const firstYear = (st) => {
    const v = recs.map((r) => r.first[st]).filter((x) => x !== undefined).sort((a, b) => a - b);
    return v.length ? `${v[Math.floor(v.length / 2)]}年目（${Math.round((v.length / recs.length) * 100)}%が到達）` : "—";
  };
  console.log(`  初めて届いた年（中央）: 一軍ベンチ ${firstYear("bench")} / スタメン ${firstYear("starter")} / 主力 ${firstYear("core")}`);
}
console.log(`\nかかった時間 ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
