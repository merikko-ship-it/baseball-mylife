// 主人公の成長のバランス確認。自動プレイで何千人もの選手生活を回す
//   node scripts/sim-growth.js                     まじめに練習する人 × 各ドラフト区分 2000人
//   node scripts/sim-growth.js --policy aggressive --n 500
//   node scripts/sim-growth.js --role p            投手（第2弾）
//   方針（policy）：diligent（まじめ）/ aggressive（攻める）/ relaxed（休み多め）/ mates（仲間と）
import { autoSpendExp, upgradeHeroAbility } from "../src/core/hero/upgradeApply.js";
import { canUpgradeAbility } from "../src/core/hero/upgrade.js";
import { Rng } from "../src/core/rng.js";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { weekInfo } from "../src/core/calendar.js";
import { createLeague } from "../src/core/league/season.js";
import { overall } from "../src/core/league/player.js";
import { createHero } from "../src/core/hero/create.js";
import { playWeek, availableActions, heroYearEnd, mateMatchForAction } from "../src/core/hero/week.js";
import { heroKeys, velocityKmh, addAbility } from "../src/core/hero/abilities.js";
import { skillList } from "../src/core/league/skills.js";
import { ensureMentor } from "../src/core/hero/events.js";
import { matesCandidates } from "../src/core/hero/mates.js";
import { weeklyEncounters, answerEncounter } from "../src/core/hero/encounters.js";
import { OLD_MASTER_ENCOUNTER } from "../src/core/encounters/oldMaster.js";
import { answerMountainCamp, hasLegendNote } from "../src/core/hero/mountainCamp.js";
import { startLabAnalysis, execLabSpecial, investLab } from "../src/core/hero/hobbyCraftLab.js";
import { cityPrefId } from "../src/core/hero/outing.js";

// やり込み方針（--policy yarikomi）で決め打ちする年齢と前提
const YARIKOMI = {
  craftMaxAge: 22,          // 22歳から：工房3種すべて本物モデルⅣ
  labAnalysisAge: 22,       // 22歳から：ラボの動作解析を年2回（上限すべて）
  labLimitBreakAge: 24,     // 24歳から：限界突破＋極限トレーニング理論
  childGiftAge: 26,         // 26歳から：子どもの贈り物（ゲーム本体に付与箇所なし→年4週と仮定）
  childGiftWeeksPerYear: 4, // 毎年の春季キャンプ第1週に付与
  twoWayAge: 27,            // 27歳から：二刀流化（ゲーム本体になり方未実装→シミュレーション上で切替）
  twoWayPitchInit: 40,      // 二刀流化時の投手能力初期値（velocity/control/stamina/breaking）
  antiAgingAge: 28,         // 28歳から：アンチエイジングを毎年（実ゲームの execLabSpecial は30歳〜）
};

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
const LAST_AGE = 36;
const MAIN_OVR = 70; // 一軍の主力級の目安（レギュラーの平均は65前後）

const ACTION_FOR = {
  contact: "batting", power: "slugging", speed: "baserunning", fielding: "defense", arm: "defense", mental: "mental",
  velocity: "longToss", control: "pitching", stamina: "roadwork", breaking: "breakingBall",
};
const PITCH_ONLY_KEYS = ["velocity", "control", "stamina", "breaking"];
const EXP_KEY_FOR_AB = {
  contact: "tec", power: "str", speed: "agi", arm: "str", fielding: "agi", mental: "mnt",
  velocity: "str", control: "tec", stamina: "str", breaking: "brk",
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
  // やり込み：仲間と＋山ごもり＋練習ノート＋工房・ラボ・子どもの贈り物＋27歳二刀流化
  yarikomi: { rest: 65, extra: 25, play: 30, special: 40, useMates: true, yarikomi: true },
};

const pol = POLICIES[POLICY];
if (!pol) throw new Error(`不明な方針: ${POLICY}`);
const USE_MCAMP = MOUNTAIN_CAMP || !!pol.yarikomi;
const USE_NOTE = MCAMP_NOTE || !!pol.yarikomi;

function choose(p, week, polCfg, G = null, targetKeys = null) {
  const life = p.life;
  if (life.injury) return { action: "rest" };
  if (life.fatigue >= polCfg.rest) return { action: "rest" };
  const activeKeys = targetKeys || heroKeys(p);
  const keys = activeKeys.slice().sort((a, b) => p.ab[a] - p.ab[b]);
  const target = keys[0];
  const isPitchTarget = p.twoWay && PITCH_ONLY_KEYS.includes(target);
  const prevRole = p.role;
  if (isPitchTarget) p.role = "p";
  try {
    const ok = (id) => availableActions(p, week).find((x) => x.action.id === id).ok;
    if (life.motivation < polCfg.play && ok("play")) return { action: "play" };
    // 投手：変化球は、まだ7に届いていない中でいちばん大きい球種を磨く。変化球が3つより少なければ、ときどき新しい球種
    const hasPitches = Array.isArray(p.pitches) && p.pitches.length > 0;
    const pitch = p.role === "p" && hasPitches ? (p.pitches.filter((x) => x.lv < 7).sort((a, b) => b.lv - a.lv)[0] || p.pitches[0]).name : undefined;
    if (p.role === "p" && hasPitches && p.pitches.length < 3 && week % 4 === 0 && ok("newPitch")) return { action: "newPitch", extra: life.fatigue <= polCfg.extra, roleOverride: isPitchTarget ? "p" : null };
    const baseAction = ok("special") && life.fatigue <= polCfg.special ? "special" : ACTION_FOR[target];
    const baseTarget = baseAction === "special" ? target : undefined;
    if (polCfg.useMates && G) {
      let bestPick = null;
      for (const c of matesCandidates(G)) {
        const m = mateMatchForAction(G, baseAction, c.player, baseTarget ? { target: baseTarget } : {});
        if (m.matched && (!bestPick || m.mul > bestPick.mul)) {
          bestPick = { mul: m.mul, choice: { action: baseAction, target: baseTarget, mode: "mates", mate: c.player, pitch, roleOverride: isPitchTarget ? "p" : null } };
        }
      }
      if (bestPick) return bestPick.choice;
    }
    return { action: baseAction, target: baseTarget, extra: life.fatigue <= polCfg.extra, pitch, roleOverride: isPitchTarget ? "p" : null };
  } finally {
    p.role = prevRole;
  }
}

function autoSpendTwoWay(p, keys, cfg = CONFIG) {
  let n = 0;
  for (let guard = 0; guard < 1000; guard++) {
    const ok = keys.filter((k) => canUpgradeAbility(p, k, cfg.ability.max, cfg).ok);
    if (!ok.length) break;
    ok.sort((a, b) => (cfg.ability.max - p.ab[b]) - (cfg.ability.max - p.ab[a]));
    const r = upgradeHeroAbility(p, ok[0], cfg);
    if (!r.ok) break;
    n++;
  }
  return n;
}

function declineTwoWayPitch(p, rng, cfg, year) {
  const D = cfg.decline;
  const start = D.start[p.gtype] + (p.longevity || 0);
  if (p.age < start) return;
  for (const k of PITCH_ONLY_KEYS) {
    let d = D.base[0] + rng.next() * (D.base[1] - D.base[0]) + (p.age - start) * D.perYear;
    if (p.gtype === "genius") d *= D.geniusMul;
    if (p.life?.staff?.trainer) {
      const t = (cfg.life?.staff?.trainer || []).find((x) => x.id === p.life.staff.trainer);
      if (t?.declineMul) d *= t.declineMul;
    }
    if (year != null && p.life?.lab?.antiAgingYear === year && typeof cfg.lifeSystems?.lab?.antiAgingDeclineMul === "number") {
      d *= cfg.lifeSystems.lab.antiAgingDeclineMul;
    }
    addAbility(p, k, -d, cfg);
  }
}

function gamesFor(info) {
  if (info.games === "league" || info.games === "interleague") return 6;
  if (info.games === "exhibition") return 4;
  return 0;
}

function runCareer(L, rng, dc, polCfg, idx = 0) {
  const types = ROLE === "p" ? CONFIG.pitcherTypes : CONFIG.heroTypes;
  const p = createHero(L, rng, { role: ROLE, name: "試験", pos: rng.pick(CONFIG.positions), hand: "右投右打", type: rng.pick(types).id, draftClass: dc.id, age: rng.pick(dc.ages) });
  const homePref = cityPrefId(p.teamId, CONFIG);
  const startAge = p.age;
  const rec = { gtype: p.gtype, startAge, startOvr: overall(p), years: [], age80: null, age90: null, mainAge: null, peakOvr: 0, peakAge: 0, injuries: 0, star: !!p.star, mcamp: { offers: 0, success: 0, ability: 0, skill: 0, injury: 0, down: 0 } };
  const W = weeksPerYear();
  let year = 1;
  while (p.age <= LAST_AGE) {
    let gain = 0;
    const G = (polCfg.useMates || USE_MCAMP) ? { seed: `${SEED}-${dc.id}-${idx}`, L: { ...L, year }, heroId: p.id, week: 0 } : null;
    if (G) ensureMentor(G);
    if (USE_NOTE && year % 5 === 1 && !hasLegendNote(p)) p.life.legendNote = true;

    if (polCfg.yarikomi) {
      if (p.age >= YARIKOMI.craftMaxAge) {
        for (const ws of CONFIG.lifeSystems.craft.workshops) {
          p.life.craft.gear[ws.id] = { tier: 4, isGenuine: true };
        }
      }
      if (p.age >= YARIKOMI.labLimitBreakAge && !p.life.lab.potUnlocked) {
        p.life.money = Math.max(p.life.money, 100000);
        investLab(p, homePref, CONFIG.lifeSystems.lab.homeBreakthroughInvest, CONFIG);
        execLabSpecial(p, homePref, "pot", year, CONFIG, () => rng.next());
        execLabSpecial(p, homePref, "extreme", year, CONFIG, () => rng.next());
      }
      if (p.age >= YARIKOMI.antiAgingAge) {
        p.life.lab.antiAgingYear = year;
      }
      if (p.age >= YARIKOMI.twoWayAge && !p.twoWay) {
        p.twoWay = true;
        for (const k of PITCH_ONLY_KEYS) p.ab[k] = YARIKOMI.twoWayPitchInit;
      }
    }

    for (let w = 0; w < W; w++) {
      const info = weekInfo(w);
      if (G) G.week = w;
      const targetKeys = p.twoWay ? [...CONFIG.ability.keys, ...PITCH_ONLY_KEYS] : heroKeys(p);
      if (polCfg.yarikomi) {
        if (p.age >= YARIKOMI.labAnalysisAge && ((info.phase.id === "springCamp" && info.weekInPhase === 0) || (info.phase.id === "seasonSecond" && info.weekInPhase === 0))) {
          p.life.money = Math.max(p.life.money, 10000);
          const lowest = targetKeys.slice().sort((a, b) => p.ab[a] - p.ab[b])[0];
          startLabAnalysis(p, EXP_KEY_FOR_AB[lowest], year, CONFIG);
        }
        if (p.age >= YARIKOMI.childGiftAge && info.phase.id === "springCamp" && info.weekInPhase === 0) {
          p.life.childGiftBuffWeeks = YARIKOMI.childGiftWeeksPerYear;
        }
      }

      const c = choose(p, w, polCfg, G, targetKeys);
      const prevRole = p.role;
      if (c.roleOverride) p.role = c.roleOverride;
      try {
        playWeek(p, rng, { week: w, games: gamesFor(info), ...c });
      } finally {
        p.role = prevRole;
      }

      const abSum = () => targetKeys.reduce((s, k) => s + p.ab[k], 0);
      const before = abSum();
      if (p.twoWay) autoSpendTwoWay(p, targetKeys, CONFIG);
      else autoSpendExp(p);
      gain += abSum() - before;

      if (USE_MCAMP) {
        const encRes = weeklyEncounters(G, info, rng, CONFIG, { defs: [OLD_MASTER_ENCOUNTER], year, week: w });
        if (encRes.pending && encRes.pending.id === "oldMaster") {
          const cid = encRes.pending.stage === "meet" ? "polite" : encRes.pending.chatIndex === 1 ? "eager" : "listen";
          answerEncounter(G, cid, rng, CONFIG, [OLD_MASTER_ENCOUNTER]);
        }
        if (encRes.mountainCampOffer) {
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
    }
    const batAvg = CONFIG.ability.keys.reduce((s, k) => s + p.ab[k], 0) / CONFIG.ability.keys.length;
    const pitAvg = p.twoWay ? CONFIG.league.pitcherKeys.reduce((s, k) => s + p.ab[k], 0) / CONFIG.league.pitcherKeys.length : null;
    const kmh = p.twoWay ? velocityKmh(p.ab.velocity, CONFIG) : null;
    const ovr = polCfg.yarikomi ? Math.round(batAvg) : overall(p);
    if (ovr > rec.peakOvr) { rec.peakOvr = ovr; rec.peakAge = p.age; }
    if (rec.age80 === null && ovr >= 80) rec.age80 = p.age;
    if (rec.age90 === null && ovr >= 90) rec.age90 = p.age;
    if (rec.mainAge === null && ovr >= MAIN_OVR) rec.mainAge = p.age;
    rec.years.push({ age: p.age, gain, ovr, batAvg, pitAvg, kmh });
    heroYearEnd(p, rng, CONFIG, polCfg.yarikomi ? year : null);
    if (p.twoWay) declineTwoWayPitch(p, rng, CONFIG, polCfg.yarikomi ? year : null);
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
const medStr = (a, digits = 0) => (a.length ? median(a).toFixed(digits) : "-");
const pct = (x) => (x * 100).toFixed(1) + "%";

const rng = Rng.fromSeed(SEED);
const L = createLeague(rng);
const t0 = Date.now();
console.log(`${ROLE === "p" ? "投手" : "野手"}・方針「${POLICY}」${USE_MCAMP ? "（秘境の特訓毎回受け" + (USE_NOTE ? "+ノート" : "") + "）" : ""}、各区分${N}人（天井100・高能力ブレーキ制）`);

const all = [];
for (const dc of CONFIG.draftClasses) {
  const recs = [];
  for (let i = 0; i < N; i++) recs.push(runCareer(L, rng, dc, pol, i));
  all.push(...recs.map((r) => ({ ...r, dc: dc.id })));
  const first = recs.map((r) => r.years[0].gain);
  const first3 = recs.map((r) => r.years.slice(0, 3).reduce((s, y) => s + y.gain, 0) / 3);
  console.log(`\n■ ${dc.name}（${dc.ages.join("か")}歳・初期${dc.avg}）`);
  const big = (t) => recs.filter((r) => r.peakOvr >= t).length / recs.length;
  const a80 = recs.filter((r) => r.age80 !== null).map((r) => r.age80);
  const a90 = recs.filter((r) => r.age90 !== null).map((r) => r.age90);
  console.log(`  最高能力中央 ${medStr(recs.map((r) => r.peakOvr), 1)}（${medStr(recs.map((r) => r.peakAge))}歳） / 80以上 ${pct(big(80))}（中央${medStr(a80)}歳）・90以上 ${pct(big(90))}（中央${medStr(a90)}歳）（大器 ${pct(recs.filter((r) => r.star).length / recs.length)}、大器の最高 平均${mean(recs.filter((r) => r.star).map((r) => r.peakOvr)).toFixed(1)}・${medStr(recs.filter((r) => r.star).map((r) => r.peakAge))}歳）`);
  console.log(`  1年目の伸び 合計${mean(first).toFixed(1)}（1項目${(mean(first) / (ROLE === "p" ? 5 : 6)).toFixed(1)}） / 最初の3年の平均 ${mean(first3).toFixed(1)} / ケガ 年${(mean(recs.map((r) => r.injuries / r.yearsPlayed))).toFixed(2)}回`);
  for (const gt of CONFIG.growthTypes) {
    const g = recs.filter((r) => r.gtype === gt);
    if (!g.length) continue;
    const g80 = g.filter((r) => r.age80 !== null);
    const g90 = g.filter((r) => r.age90 !== null);
    const ovrAt = (age) => mean(g.map((r) => (r.years.find((y) => y.age === age) || {}).ovr).filter((x) => x !== undefined));
    let line =
      `  ${CONFIG.growthTypeNames[gt].padEnd(2, "　")} ${String(g.length).padStart(4)}人: 最高中央 ${medStr(g.map((r) => r.peakOvr), 1)}（${medStr(g.map((r) => r.peakAge))}歳） ` +
      `/ 80以上 ${pct(g80.length / g.length)}（中央${medStr(g80.map((r) => r.age80))}歳） 90以上 ${pct(g90.length / g.length)}（中央${medStr(g90.map((r) => r.age90))}歳） ` +
      `/ 主力級${medStr(g.filter((r) => r.mainAge !== null).map((r) => r.mainAge))}歳 ` +
      `/ 能力 22歳${ovrAt(22).toFixed(0)} 25歳${ovrAt(25).toFixed(0)} 28歳${ovrAt(28).toFixed(0)} 31歳${ovrAt(31).toFixed(0)} 34歳${ovrAt(34).toFixed(0)}`;
    if (pol.yarikomi) {
      const valsAt = (age, fn) => g.map((r) => r.years.find((y) => y.age === age)).filter((y) => y && fn(y) != null).map(fn);
      line += ` | やり込み 27歳野手${medStr(valsAt(27, (y) => y.batAvg), 1)} / 30歳野手${medStr(valsAt(30, (y) => y.batAvg), 1)}・投手${medStr(valsAt(30, (y) => y.pitAvg), 1)}(${medStr(valsAt(30, (y) => y.kmh))}km/h) / 32歳野手${medStr(valsAt(32, (y) => y.batAvg), 1)}・投手${medStr(valsAt(32, (y) => y.pitAvg), 1)}(${medStr(valsAt(32, (y) => y.kmh))}km/h)`;
    }
    console.log(line);
  }
}

console.log(`\n■ 全区分合計（${all.length}人）: 最高中央 ${medStr(all.map((r) => r.peakOvr), 1)}（${medStr(all.map((r) => r.peakAge))}歳） / 80以上 ${pct(all.filter((r) => r.age80 !== null).length / all.length)}（中央${medStr(all.filter((r) => r.age80 !== null).map((r) => r.age80))}歳） / 90以上 ${pct(all.filter((r) => r.age90 !== null).length / all.length)}（中央${medStr(all.filter((r) => r.age90 !== null).map((r) => r.age90))}歳）`);
for (const gt of CONFIG.growthTypes) {
  const g = all.filter((r) => r.gtype === gt);
  if (!g.length) continue;
  const g80 = g.filter((r) => r.age80 !== null);
  const g90 = g.filter((r) => r.age90 !== null);
  console.log(`  ${CONFIG.growthTypeNames[gt].padEnd(2, "　")} ${String(g.length).padStart(4)}人: 最高中央 ${medStr(g.map((r) => r.peakOvr), 1)}（${medStr(g.map((r) => r.peakAge))}歳） / 80以上 ${pct(g80.length / g.length)}（中央${medStr(g80.map((r) => r.age80))}歳） / 90以上 ${pct(g90.length / g.length)}`);
}
const s = all.reduce((a, r) => { a.count += r.practice.count; a.great += r.practice.great; a.insight += r.practice.insight; a.teach += r.practice.teach || 0; a.skills += r.skills; return a; }, { count: 0, great: 0, insight: 0, teach: 0, skills: 0 });
console.log(`練習：大成功 ${pct(s.great / s.count)} / ひらめき ${pct(s.insight / s.count)} / 伝授平均 ${(s.teach / all.length).toFixed(2)}個 / 特能平均 ${(s.skills / all.length).toFixed(2)}個（練習 年平均${(s.count / all.reduce((a, r) => a + r.yearsPlayed, 0)).toFixed(1)}回）`);
if (USE_MCAMP) {
  const mc = all.reduce((a, r) => { for (const k in a) a[k] += r.mcamp[k]; return a; }, { offers: 0, success: 0, ability: 0, skill: 0, injury: 0, down: 0 });
  console.log(`秘境の特訓：平均 ${(mc.offers / all.length).toFixed(2)}回/選手生活（成功 ${pct(mc.success / Math.max(1, mc.offers))}：能力UP ${mc.ability}・特能 ${mc.skill}／失敗：ケガ ${mc.injury}・能力低下 ${mc.down}）`);
}
console.log(`かかった時間 ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
