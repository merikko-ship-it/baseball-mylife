// 主人公の成長のバランス確認。自動プレイで何千人もの選手生活を回す
//   node scripts/sim-growth.js                     まじめに練習する人 × 各ドラフト区分 2000人
//   node scripts/sim-growth.js --policy aggressive --n 500
//   node scripts/sim-growth.js --role p            投手（第2弾）
//   方針（policy）：diligent（まじめ）/ aggressive（攻める）/ relaxed（休み多め）/ mates（仲間と）
import { autoSpendExp } from "../src/core/hero/upgradeApply.js";
import { Rng } from "../src/core/rng.js";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { weekInfo } from "../src/core/calendar.js";
import { createLeague } from "../src/core/league/season.js";
import { overall } from "../src/core/league/player.js";
import { createHero, meanRoom } from "../src/core/hero/create.js";
import { playWeek, availableActions, heroYearEnd, mateMatchForAction } from "../src/core/hero/week.js";
import { heroKeys } from "../src/core/hero/abilities.js";
import { skillList } from "../src/core/league/skills.js";
import { ensureMentor } from "../src/core/hero/events.js";
import { matesCandidates } from "../src/core/hero/mates.js";
import { maybeOfferMountainCamp, answerMountainCamp, hasLegendNote } from "../src/core/hero/mountainCamp.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const N = Number(opt("n", 2000));
const POLICY = opt("policy", "diligent");
const SEED = opt("seed", "growth");
const ROLE = opt("role", "f") === "p" ? "p" : "f";
const MOUNTAIN_CAMP = args.includes("--mountain-camp");
const MCAMP_NOTE = args.includes("--mcamp-note");
const NEAR = Number(opt("near", 3)); // 伸びしろまでの残りの平均がこれ以下で「上限近く」
const LAST_AGE = 36;
const MAIN_OVR = 70; // 一軍の主力級の目安（レギュラーの平均は65前後）

const ACTION_FOR = {
  contact: "batting", power: "slugging", speed: "baserunning", fielding: "defense", arm: "defense", mental: "mental",
  velocity: "longToss", control: "pitching", stamina: "roadwork", breaking: "breakingBall",
};

const POLICIES = {
  // まじめ：疲れたら休み、やる気が落ちたら遊ぶ。余裕があれば居残り
  diligent: { rest: 65, extra: 25, play: 30, special: 40 },
  // 攻める：限界まで練習し、居残りも多い
  aggressive: { rest: 85, extra: 50, play: 15, special: 70 },
  // 休み多め
  relaxed: { rest: 40, extra: -1, play: 60, special: -1 },
  // 仲間と：まじめと同じ基準で、合う相手がいれば「仲間と」を選ぶ
  mates: { rest: 65, extra: 25, play: 30, special: 40, useMates: true },
};

function choose(p, week, pol, G = null) {
  const life = p.life;
  if (life.injury) return { action: "rest" };
  if (life.fatigue >= pol.rest) return { action: "rest" };
  const ok = (id) => availableActions(p, week).find((x) => x.action.id === id).ok;
  if (life.motivation < pol.play && ok("play")) return { action: "play" };
  // いちばん低い能力を伸ばす（仲間とでも同じ対象選びで比較する）
  const keys = heroKeys(p).slice().sort((a, b) => p.ab[a] - p.ab[b]);
  const target = keys[0];
  // 投手：変化球は、まだ7に届いていない中でいちばん大きい球種を磨く。変化球が3つより少なければ、ときどき新しい球種
  const pitch = p.role === "p" ? (p.pitches.filter((x) => x.lv < 7).sort((a, b) => b.lv - a.lv)[0] || p.pitches[0]).name : undefined;
  if (p.role === "p" && p.pitches.length < 3 && week % 4 === 0 && ok("newPitch")) return { action: "newPitch", extra: life.fatigue <= pol.extra };
  const baseAction = ok("special") && life.fatigue <= pol.special ? "special" : ACTION_FOR[target];
  const baseTarget = baseAction === "special" ? target : undefined;
  if (pol.useMates && G) {
    let bestPick = null;
    for (const c of matesCandidates(G)) {
      const m = mateMatchForAction(G, baseAction, c.player, baseTarget ? { target: baseTarget } : {});
      if (m.matched && (!bestPick || m.mul > bestPick.mul)) {
        bestPick = { mul: m.mul, choice: { action: baseAction, target: baseTarget, mode: "mates", mate: c.player, pitch } };
      }
    }
    if (bestPick) return bestPick.choice;
  }
  return { action: baseAction, target: baseTarget, extra: life.fatigue <= pol.extra, pitch };
}

function gamesFor(info) {
  if (info.games === "league" || info.games === "interleague") return 6;
  if (info.games === "exhibition") return 4;
  return 0;
}

function runCareer(L, rng, dc, pol, idx = 0) {
  const types = ROLE === "p" ? CONFIG.pitcherTypes : CONFIG.heroTypes;
  const p = createHero(L, rng, { role: ROLE, name: "試験", pos: rng.pick(CONFIG.positions), hand: "右投右打", type: rng.pick(types).id, draftClass: dc.id, age: rng.pick(dc.ages) });
  const startAge = p.age;
  const rec = { gtype: p.gtype, startAge, startOvr: overall(p), years: [], nearAge: null, near5Age: null, mainAge: null, peakOvr: 0, peakAge: 0, injuries: 0, star: !!p.star, mcamp: { offers: 0, success: 0, ability: 0, skill: 0, injury: 0, down: 0 } };
  const W = weeksPerYear();
  let year = 1;
  while (p.age <= LAST_AGE) {
    let gain = 0;
    const G = pol.useMates ? { seed: `${SEED}-${dc.id}-${idx}`, L: { ...L, year }, heroId: p.id, week: 0 } : null;
    if (G) ensureMentor(G);
    if (MCAMP_NOTE && year % 5 === 1 && !hasLegendNote(p)) p.life.legendNote = true;
    for (let w = 0; w < W; w++) {
      const info = weekInfo(w);
      if (G) G.week = w;
      const c = choose(p, w, pol, G);
      const r = playWeek(p, rng, { week: w, games: gamesFor(info), ...c });
      // フェーズ1：練習は経験点。毎週自動で使い切る（上がった分を伸びとして数える）
      const abSum = () => heroKeys(p).reduce((s, k) => s + p.ab[k], 0);
      const before = abSum();
      autoSpendExp(p);
      gain += abSum() - before;
      if (MOUNTAIN_CAMP && maybeOfferMountainCamp(p, info, rng, CONFIG, { year, week: w })) {
        rec.mcamp.offers++;
        const mr = answerMountainCamp(p, { choice: "accept", useNote: hasLegendNote(p) }, rng, CONFIG);
        if (mr.success) {
          rec.mcamp.success++;
          if (mr.reward === "ability") { rec.mcamp.ability++; gain += mr.gain || 0; }
          else if (mr.reward === "skill") rec.mcamp.skill++;
        } else if (mr.penalty === "injury") rec.mcamp.injury++;
        else if (mr.penalty === "ability") rec.mcamp.down++;
      }
    }
    const ovr = overall(p);
    if (ovr > rec.peakOvr) { rec.peakOvr = ovr; rec.peakAge = p.age; }
    if (rec.nearAge === null && meanRoom(p) <= NEAR) rec.nearAge = p.age;
    if (rec.near5Age === null && meanRoom(p) <= 5) rec.near5Age = p.age;
    if (rec.mainAge === null && ovr >= MAIN_OVR) rec.mainAge = p.age;
    rec.years.push({ age: p.age, gain, ovr });
    heroYearEnd(p, rng);
    year++;
  }
  rec.injuries = p.life.injuries;
  rec.yearsPlayed = LAST_AGE - startAge + 1;
  rec.practice = p.life.practiceLog;
  rec.skills = skillList(p).length;
  // 使い終わった主人公はリーグから外す（メモリ節約）
  L.teams[p.teamId].players.pop();
  delete L.players[p.id];
  return rec;
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const median = (a) => {
  if (!a.length) return NaN;
  const s = a.slice().sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};
const pct = (x) => (x * 100).toFixed(1) + "%";

const rng = Rng.fromSeed(SEED);
const L = createLeague(rng);
const pol = POLICIES[POLICY];
const t0 = Date.now();
console.log(`${ROLE === "p" ? "投手" : "野手"}・方針「${POLICY}」${MOUNTAIN_CAMP ? "（秘境の特訓毎回受け" + (MCAMP_NOTE ? "+ノート" : "") + "）" : ""}、各区分${N}人、「上限近く」＝伸びしろまでの残りの平均が${NEAR}以下`);

const all = [];
for (const dc of CONFIG.draftClasses) {
  const recs = [];
  for (let i = 0; i < N; i++) recs.push(runCareer(L, rng, dc, pol, i));
  all.push(...recs.map((r) => ({ ...r, dc: dc.id })));
  const first = recs.map((r) => r.years[0].gain);
  const first3 = recs.map((r) => r.years.slice(0, 3).reduce((s, y) => s + y.gain, 0) / 3);
  console.log(`\n■ ${dc.name}（${dc.ages.join("か")}歳・初期${dc.avg}・伸びしろ${dc.potential.join("〜")}）`);
  const big = (t) => recs.filter((r) => r.peakOvr >= t).length / recs.length;
  console.log(`  最高能力 80以上 ${pct(big(80))}・85以上 ${pct(big(85))}・90以上 ${pct(big(90))}（大器 ${pct(recs.filter((r) => r.star).length / recs.length)}、大器の最高 平均${mean(recs.filter((r) => r.star).map((r) => r.peakOvr)).toFixed(1)}・${median(recs.filter((r) => r.star).map((r) => r.peakAge))}歳）`);
  console.log(`  1年目の伸び 合計${mean(first).toFixed(1)}（1項目${(mean(first) / (ROLE === "p" ? 5 : 6)).toFixed(1)}） / 最初の3年の平均 ${mean(first3).toFixed(1)} / ケガ 年${(mean(recs.map((r) => r.injuries / r.yearsPlayed))).toFixed(2)}回`);
  for (const gt of CONFIG.growthTypes) {
    const g = recs.filter((r) => r.gtype === gt);
    if (!g.length) continue;
    const reached = g.filter((r) => r.nearAge !== null);
    const ovrAt = (age) => mean(g.map((r) => (r.years.find((y) => y.age === age) || {}).ovr).filter((x) => x !== undefined));
    console.log(
      `  ${CONFIG.growthTypeNames[gt].padEnd(2, "　")} ${String(g.length).padStart(4)}人: 上限近く 中央${median(reached.map((r) => r.nearAge))}歳（届いた${pct(reached.length / g.length)}、残り5なら${median(g.filter((r) => r.near5Age !== null).map((r) => r.near5Age))}歳） 主力級${median(g.filter((r) => r.mainAge !== null).map((r) => r.mainAge))}歳 ` +
      `/ 最高 ${mean(g.map((r) => r.peakOvr)).toFixed(1)}（${median(g.map((r) => r.peakAge))}歳） ` +
      `/ 能力 22歳${ovrAt(22).toFixed(0)} 25歳${ovrAt(25).toFixed(0)} 28歳${ovrAt(28).toFixed(0)} 31歳${ovrAt(31).toFixed(0)} 34歳${ovrAt(34).toFixed(0)}`,
    );
  }
}

// 18歳で入団して、20代前半（24歳まで）で完成する選手の割合
const hs = all.filter((r) => r.startAge === 18);
const early = hs.filter((r) => r.nearAge !== null && r.nearAge <= 24);
const early23 = hs.filter((r) => r.nearAge !== null && r.nearAge <= 23);
console.log(`\n18歳入団で24歳までに上限近く：${pct(early.length / hs.length)}、23歳まで：${pct(early23.length / hs.length)}（目安は1〜2%。うち天才型 ${early.filter((r) => r.gtype === "genius").length}人）`);
const s = all.reduce((a, r) => { a.count += r.practice.count; a.great += r.practice.great; a.insight += r.practice.insight; a.teach += r.practice.teach || 0; a.skills += r.skills; return a; }, { count: 0, great: 0, insight: 0, teach: 0, skills: 0 });
console.log(`練習：大成功 ${pct(s.great / s.count)} / ひらめき ${pct(s.insight / s.count)} / 伝授平均 ${(s.teach / all.length).toFixed(2)}個 / 特能平均 ${(s.skills / all.length).toFixed(2)}個（練習 年平均${(s.count / all.reduce((a, r) => a + r.yearsPlayed, 0)).toFixed(1)}回）`);
if (MOUNTAIN_CAMP) {
  const mc = all.reduce((a, r) => { for (const k in a) a[k] += r.mcamp[k]; return a; }, { offers: 0, success: 0, ability: 0, skill: 0, injury: 0, down: 0 });
  console.log(`秘境の特訓：平均 ${(mc.offers / all.length).toFixed(2)}回/選手生活（成功 ${pct(mc.success / Math.max(1, mc.offers))}：能力UP ${mc.ability}・特能 ${mc.skill}／失敗：ケガ ${mc.injury}・能力低下 ${mc.down}）`);
}
console.log(`かかった時間 ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
