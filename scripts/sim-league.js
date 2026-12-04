// リーグのバランス確認。何百シーズンも回して、打率・得点・本塁打・盗塁・防御率などを確かめる
//   node scripts/sim-league.js                 300シーズン（二軍あり）
//   node scripts/sim-league.js --seasons 50 --seed abc --no-farm
//   node scripts/sim-league.js --special 30    能力オール99・走力100の選手を入れて確かめる
//   node scripts/sim-league.js --roster data/private/real_2026_1_40.json --seasons 5
import { readFile } from "node:fs/promises";
import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { applyRosterPack, clearRosterPack } from "../src/core/roster.js";
import { createLeague, playFullSeason, offseason, teamPlayers } from "../src/core/league/season.js";
import { createPlayer, overall } from "../src/core/league/player.js";
import { avg, obp, ops, slg, era, f3 } from "../src/core/league/stats.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const SEASONS = Number(opt("seasons", 300));
const SEED = opt("seed", "sim");
const FARM = !args.includes("--no-farm");
const SPECIAL = args.includes("--special") ? Number(opt("special", 30)) : 0;
const ROSTER = opt("roster", null);

const TARGET = {
  avg: [0.235, 0.255],
  rpg: [3.7, 4.3],
  sbTeam: [45, 75],
};

function summarizeSeason(L) {
  let ab = 0, h = 0, bb = 0, d = 0, t = 0, hr = 0, sb = 0, cs = 0, so = 0, pa = 0, e = 0, runs = 0, games = 0, out = 0, er = 0;
  for (const T of L.teams) { runs += T.rec.rs; games += T.rec.w + T.rec.l + T.rec.t; }
  for (const p of Object.values(L.players)) {
    const s = p.s;
    if (p.role === "f") { ab += s.ab; h += s.h; bb += s.bb; d += s.d; t += s.t; hr += s.hr; sb += s.sb; cs += s.cs; so += s.so; pa += s.pa; e += s.e; }
    else { out += s.out; er += s.er; }
  }
  // 一軍のレギュラー（打席の多い順に各球団9人）と、一軍の投手の能力の平均
  const regulars = [], pitchers = [];
  const ages = [];
  for (const T of L.teams) {
    const fs = teamPlayers(L, T.id).filter((p) => p.role === "f").sort((a, b) => b.s.pa - a.s.pa).slice(0, 9);
    regulars.push(...fs);
    const ps = teamPlayers(L, T.id).filter((p) => p.role === "p").sort((a, b) => b.s.out - a.s.out).slice(0, 10);
    pitchers.push(...ps);
    ages.push(...fs.map((p) => p.age));
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const tiedGames = L.teams.reduce((s, T) => s + T.rec.t, 0) / 2;
  const top = Object.values(L.players).filter((p) => p.role === "f" && p.s.pa >= 443);
  return {
    avg: h / ab, obp: (h + bb) / (ab + bb), slg: (h + d + 2 * t + 3 * hr) / ab,
    rpg: runs / games, hrTeam: hr / 12, sbTeam: sb / 12, sbPct: sb / Math.max(1, sb + cs),
    kPct: so / pa, bbPct: bb / pa, errPerGame: e / games, era: (er * 27) / out,
    tiePct: tiedGames / (games / 2),
    regAbility: mean(regulars.map(overall)), pitAbility: mean(pitchers.map(overall)),
    regAge: mean(ages),
    allAbility: mean(Object.values(L.players).map(overall)),
    bestAvg: Math.max(...top.map((p) => avg(p.s))),
    bestHr: Math.max(...Object.values(L.players).filter((p) => p.role === "f").map((p) => p.s.hr)),
    bestSb: Math.max(...Object.values(L.players).filter((p) => p.role === "f").map((p) => p.s.sb)),
  };
}

function fmt(r) {
  return [
    `打率${f3(r.avg)}`, `出塁${f3(r.obp)}`, `長打${f3(r.slg)}`, `得点/試合${r.rpg.toFixed(2)}`,
    `本塁打/球団${r.hrTeam.toFixed(0)}`, `盗塁/球団${r.sbTeam.toFixed(0)}(成功${(r.sbPct * 100).toFixed(0)}%)`,
    `三振${(r.kPct * 100).toFixed(1)}%`, `四球${(r.bbPct * 100).toFixed(1)}%`, `失策/試合${r.errPerGame.toFixed(2)}`,
    `防御率${r.era.toFixed(2)}`, `引分${(r.tiePct * 100).toFixed(1)}%`,
    `| 能力 レギュラー${r.regAbility.toFixed(1)} 投手${r.pitAbility.toFixed(1)} 全体${r.allAbility.toFixed(1)} 年齢${r.regAge.toFixed(1)}`,
    `| 最高 打率${f3(r.bestAvg)} 本塁打${r.bestHr.toFixed(0)} 盗塁${r.bestSb.toFixed(0)}`,
  ].join(" ");
}

function average(rows) {
  const out = {};
  for (const k of Object.keys(rows[0])) out[k] = rows.reduce((s, r) => s + r[k], 0) / rows.length;
  return out;
}

// ---- 特別な選手を入れて、能力の上限での成績を見る ----
function runSpecial(n) {
  const rng = Rng.fromSeed(SEED + "-special");
  const kinds = {
    "オール99": { contact: 99, power: 99, speed: 99, arm: 99, fielding: 99, mental: 99 },
    "走力100（他63）": { contact: 63, power: 63, speed: 100, arm: 63, fielding: 63, mental: 63 },
  };
  for (const [label, ab] of Object.entries(kinds)) {
    const rows = [];
    for (let i = 0; i < n; i++) {
      const L = createLeague(rng);
      const T = L.teams[i % 12];
      const p = createPlayer(L, rng, { role: "f", pos: "中堅手", age: 27, level: 63 });
      Object.assign(p.ab, ab);
      p.teamId = T.id; p.level = "active"; p.hero = true;
      T.players.push(p.id);
      // 同じ守備位置の一軍選手を1人二軍へ（人数を保つ）
      const sub = teamPlayers(L, T.id, "active").find((x) => x.role === "f" && x.pos === "中堅手" && x !== p);
      if (sub) sub.level = "farm";
      playFullSeason(L, rng, { farm: false, postseason: false, allStar: false });
      rows.push(p.s);
    }
    const tot = rows.reduce((a, s) => { for (const k in s) if (typeof s[k] === "number") a[k] = (a[k] || 0) + s[k]; return a; }, {});
    const per = (k) => (tot[k] / n).toFixed(1);
    console.log(`${label}（${n}シーズン平均）: 打率${f3(avg(tot))} 本塁打${per("hr")} 打点${per("rbi")} 盗塁${per("sb")} 出塁${f3(obp(tot))} OPS${f3(ops(tot))} 打席${per("pa")}`);
  }
}

if (SPECIAL) {
  runSpecial(SPECIAL);
} else {
  if (ROSTER) {
    const data = JSON.parse(await readFile(ROSTER, "utf8"));
    applyRosterPack(data);
    console.log(`ロスター読込: ${data.label || ROSTER}（${data.players.length}名）`);
  }
  const rng = Rng.fromSeed(SEED);
  const L = createLeague(rng);
  const rows = [];
  const t0 = Date.now();
  const block = SEASONS <= 10 ? 1 : Math.max(1, Math.round(SEASONS / 10));
  console.log(`${SEASONS}シーズン（シード "${SEED}"、二軍${FARM ? "あり" : "なし"}）`);
  for (let y = 0; y < SEASONS; y++) {
    playFullSeason(L, rng, { farm: FARM });
    rows.push(summarizeSeason(L));
    offseason(L, rng);
    if ((y + 1) % block === 0) {
      const label = block === 1 ? `${String(y + 1).padStart(4)}年目` : `${String(y + 2 - block).padStart(4)}〜${String(y + 1).padStart(4)}年`;
      console.log(`${label}: ${fmt(average(rows.slice(-block)))}`);
    }
  }
  const all = average(rows);
  console.log(`\n全体の平均: ${fmt(all)}`);
  const check = (name, v, [lo, hi]) => console.log(`${v >= lo && v <= hi ? "OK " : "NG "} ${name} ${v.toFixed(3)}（目安 ${lo}〜${hi}）`);
  check("リーグ打率", all.avg, TARGET.avg);
  check("1試合の得点", all.rpg, TARGET.rpg);
  check("チーム盗塁", all.sbTeam, TARGET.sbTeam);
  console.log(`かかった時間 ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
  if (ROSTER) clearRosterPack();
}
