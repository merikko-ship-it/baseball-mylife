// 起用のバランス確認。主人公をリーグに入れて自動プレイし、何年目に一軍・スタメン・主力になるかを見る
//   node scripts/sim-career.js                  各区分40人 × 8年、練習はいちばん低い能力から
//   node scripts/sim-career.js --n 20 --years 6 --policy focus   タイプの能力ばかり練習する
//   node scripts/sim-career.js --role p          投手（第2弾）
import { CONFIG } from "../src/core/config.js";
import { newCareer, advanceWeek, heroOf } from "../src/core/career.js";
import { overall } from "../src/core/league/player.js";
import { f3, innings } from "../src/core/league/stats.js";
import { heroKeys } from "../src/core/hero/abilities.js";
import { statusLabel } from "../src/core/hero/trust.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const N = Number(opt("n", 40));
const YEARS = Number(opt("years", 8));
const POLICY = opt("policy", "balanced");
const ONLY = opt("class", null);
const ROLE = opt("role", "f") === "p" ? "p" : "f";

const ACTION_FOR = {
  contact: "batting", power: "slugging", speed: "baserunning", fielding: "defense", arm: "defense", mental: "mental",
  velocity: "longToss", control: "pitching", stamina: "roadwork", breaking: "breakingBall",
};
const TYPE_KEY = { contact: "contact", power: "power", speed: "speed", fielding: "fielding" };
const ORDER = ["ikusei", "farm", "bench", "starter", "core"];

function choose(p, week, info) {
  const life = p.life;
  if (life.injury || life.fatigue >= 65) return { action: "rest" };
  if (life.motivation < 30 && life.money > 20) return { action: "play" };
  let target;
  const keys = heroKeys(p);
  if (POLICY === "focus" && p.role !== "p") target = Math.random() < 0.7 ? TYPE_KEY[p.heroType] : keys.slice().sort((a, b) => p.ab[a] - p.ab[b])[0];
  else target = keys.slice().sort((a, b) => p.ab[a] - p.ab[b])[0];
  const pitch = p.role === "p" ? (p.pitches.filter((x) => x.lv < 7).sort((a, b) => b.lv - a.lv)[0] || p.pitches[0]).name : undefined;
  if (p.role === "p" && p.pitches.length < 3 && week % 4 === 1 && life.fatigue <= 40) return { action: "newPitch" };
  if (info.specialPractice && life.fatigue <= 40) return { action: "special", target, pitch };
  return { action: ACTION_FOR[target], extra: life.fatigue <= 25, pitch };
}

function run(dc, i) {
  const G = newCareer(`career-${ROLE}-${dc.id}-${i}`, {
    role: ROLE, name: "試験", pos: CONFIG.positions[i % 8], hand: "右投右打",
    type: (ROLE === "p" ? CONFIG.pitcherTypes : CONFIG.heroTypes)[i % 4].id, draftClass: dc.id, age: dc.ages[i % dc.ages.length],
  });
  const p = heroOf(G);
  const first = {}; // 立場ごとに最初に届いた年
  const years = [];
  for (let y = 1; y <= YEARS; y++) {
    const weeksAt = { ikusei: 0, farm: 0, bench: 0, starter: 0, core: 0 };
    const labels = {};
    for (let w = 0; w < 41; w++) {
      advanceWeek(G, choose(p, w, { specialPractice: w >= 2 && w <= 5 }));
      const st = p.life.status;
      if (w >= 9 && w <= 33) { weeksAt[st]++; const lb = statusLabel(p); labels[lb] = (labels[lb] || 0) + 1; } // 公式戦の週にどの立場だったか
      if (first[st] === undefined) first[st] = y;
    }
    const h = p.history[p.history.length - 1];
    years.push({ year: y, age: p.age - 1, ovr: overall(p), weeksAt, labels, s: h.s, trust: p.life.trust });
  }
  return { first, years };
}

const t0 = Date.now();
console.log(`${ROLE === "p" ? "投手" : "野手"}・方針「${POLICY}」、各区分${N}人 × ${YEARS}年`);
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
    if (ROLE === "p") {
      // 投手：いちばん長くいた呼び名（先発ローテ・勝ちパターンなど）の分布と、一軍の投球成績
      const lab = {};
      let out = 0, er = 0, w = 0, l = 0, sv = 0, hld = 0, so = 0, gs = 0, gg = 0, ovr2 = 0;
      for (const r of recs) {
        const yr = r.years[y];
        const top = Object.keys(yr.labels).reduce((a, b) => (yr.labels[b] > (yr.labels[a] || 0) ? b : a), "二軍");
        lab[top] = (lab[top] || 0) + 1;
        out += yr.s.out; er += yr.s.er; w += yr.s.w; l += yr.s.l; sv += yr.s.sv; hld += yr.s.hld || 0; so += yr.s.so; gs += yr.s.gs; gg += yr.s.g; ovr2 += yr.ovr;
      }
      const n = recs.length;
      const ld = Object.keys(lab).sort((a, b) => lab[b] - lab[a]).map((k) => `${k}${Math.round((lab[k] / n) * 100)}%`).join(" ");
      console.log(`  ${y + 1}年目（能力${(ovr2 / n).toFixed(0)}）: ${ld.padEnd(36)} 一軍 平均${(gg / n).toFixed(0)}登板(先発${(gs / n).toFixed(0)}) ${innings(Math.round(out / n))}回 ${(w / n).toFixed(1)}勝${(l / n).toFixed(1)}敗${(sv / n).toFixed(1)}S${(hld / n).toFixed(1)}H 防御率${out ? ((er * 27) / out).toFixed(2) : "—"} 奪三振${(so / n).toFixed(0)}`);
      continue;
    }
    console.log(`  ${y + 1}年目（能力${(ovr / recs.length).toFixed(0)} 信頼${(trust / recs.length).toFixed(0)}）: ${d.padEnd(40)} 一軍 平均${(g / recs.length).toFixed(0)}試合 ${(pa / recs.length).toFixed(0)}打席 打率${f3(ab ? h / ab : 0)} ${(hr / recs.length).toFixed(1)}本`);
  }
  const firstYear = (st) => {
    const v = recs.map((r) => r.first[st]).filter((x) => x !== undefined).sort((a, b) => a - b);
    return v.length ? `${v[Math.floor(v.length / 2)]}年目（${Math.round((v.length / recs.length) * 100)}%が到達）` : "—";
  };
  console.log(`  初めて届いた年（中央）: 一軍ベンチ ${firstYear("bench")} / スタメン ${firstYear("starter")} / 主力 ${firstYear("core")}`);
}
console.log(`\nかかった時間 ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
