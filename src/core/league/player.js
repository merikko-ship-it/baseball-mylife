// 選手の生成・能力の評価・架空選手の成長。DOM は使わない
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { randomName } from "./names.js";
import { blankBatting, blankPitching } from "./stats.js";
import { rollNpcSkills, rollNpcTendencies } from "./skills.js";
import { ensurePitches, fitPitches } from "./pitches.js";

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** 役割ごとの能力の項目名 */
export function abilityKeys(role, cfg = CONFIG) {
  return role === "p" ? cfg.league.pitcherKeys : cfg.ability.keys;
}

/** 能力の平均（総合力） */
export function overall(p) {
  const vals = Object.values(p.ab);
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

/** 打撃の力（打順や起用の判断に使う） */
export function battingRating(p) {
  const a = p.ab;
  return a.contact * 0.46 + a.power * 0.4 + a.speed * 0.08 + a.mental * 0.06;
}

/** 守備の力（守備力7：肩力3） */
export function fieldingRating(p) {
  return p.ab.fielding * 0.7 + p.ab.arm * 0.3;
}

/** 投手の力（球速・コントロール・変化球） */
export function pitchingRating(p) {
  const a = p.ab;
  return 0.35 * a.velocity + 0.3 * a.control + 0.35 * a.breaking;
}

const INFIELD = ["一塁手", "二塁手", "三塁手", "遊撃手"];
export const OUTFIELD = ["左翼手", "中堅手", "右翼手"];
export const OUTFIELD_ANY = CONFIG.outfieldPos;

/** 守備位置の重み。「外野手」は左翼・中堅・右翼の平均 */
export function positionWeightOf(pos, cfg = CONFIG) {
  const W = cfg.league.positionWeight;
  if (W[pos] != null) return W[pos];
  if (pos === (cfg.outfieldPos || OUTFIELD_ANY)) {
    return OUTFIELD.reduce((s, k) => s + (W[k] || 0), 0) / OUTFIELD.length;
  }
  return 0;
}

/** 本来の守備位置 from の選手が to を守るときの守備力の割合 */
export function positionFit(from, to, cfg = CONFIG) {
  const f = cfg.league.positionFit;
  const ofAny = cfg.outfieldPos || OUTFIELD_ANY;
  if (from === to) return f.same;
  if (from === ofAny && OUTFIELD.includes(to)) return f.same;
  if (to === ofAny && OUTFIELD.includes(from)) return f.same;
  if (to === "捕手") return f.toCatcher;
  if (to === "一塁手") return f.toFirst;
  if (INFIELD.includes(from) && INFIELD.includes(to)) return f.infield;
  if (OUTFIELD.includes(from) && OUTFIELD.includes(to)) return f.outfield;
  return f.other;
}

function rollHands(rng, role) {
  const throwsLeft = rng.chance(role === "p" ? 0.3 : 0.2);
  let bats = throwsLeft ? (rng.chance(0.85) ? "L" : "R") : rng.chance(0.3) ? "L" : rng.chance(0.06) ? "S" : "R";
  return { throws: throwsLeft ? "L" : "R", bats };
}

/** 年齢から1項目の伸びしろを決める */
export function rollPotential(rng, value, age, gtype, cfg = CONFIG, opts = {}) {
  const g = cfg.league.generate;
  const years = Math.max(0, g.potentialPeakAge - age);
  const perRange = opts.perYear || g.potentialPerYear;
  const sd = opts.sd ?? g.potentialSd;
  const per = perRange[0] + rng.next() * (perRange[1] - perRange[0]);
  let pot = value + years * per + rng.gauss() * sd;
  if (gtype === "genius") pot += cfg.genius.potentialBonus;
  return Math.round(clamp(Math.max(pot, value), cfg.ability.min, gtype === "genius" ? cfg.genius.potentialCap : 99));
}

/**
 * 架空選手を1人作る
 * @param {object} o { role: "f"|"p", pos, age, level, potRange?: [lo, hi] }
 */
export function createPlayer(L, rng, o, cfg = CONFIG) {
  const g = cfg.league.generate;
  const role = o.role;
  const femaleRate = cfg.look?.femaleRate ?? 0;
  // 本筋の乱数を動かさない（既存テスト・シミュレーションの再現性を保つ）
  const gender = o.gender === "female"
    ? "female"
    : o.gender === "male"
      ? "male"
      : Rng.fromSeed(`gender:${L.nextId}:${rng.getState().join(",")}`).chance(femaleRate)
        ? "female"
        : "male";
  const keys = abilityKeys(role, cfg);
  const pos = role === "p" ? "投手" : o.pos;
  const good = rng.int(0, keys.length - 1);
  const ab = {};
  keys.forEach((k, i) => {
    let v = o.level + rng.gauss() * g.abilitySd;
    if (i === good) v += g.goodBonus;
    if (role === "f") v += (cfg.league.positionProfile[pos] || {})[k] || 0;
    ab[k] = Math.round(clamp(v, g.min, g.max));
  });
  // 先発がつとまらないほどスタミナが低い投手ばかりにならないように（主人公のスタミナ苦手時は除外）
  if (role === "p" && !o.skipStaminaFloor && ab.stamina < 35) ab.stamina = 35 + rng.int(0, 10);

  const gtype = cfg.growthTypes[rng.weighted(o.typeWeights || g.typeWeights)];
  const pot = {};
  if (o.potRange) {
    // 選手ごとに「才能の中心」を1つ決め、能力ごとにはそこから少しぶらす
    const center = o.potRange[0] + rng.next() * (o.potRange[1] - o.potRange[0]) + (gtype === "genius" ? cfg.genius.potentialBonus : 0);
    keys.forEach((k, i) => {
      let v = center + rng.gauss() * g.potentialSd + (i === good ? g.goodBonus : 0);
      if (role === "f") v += (cfg.league.positionProfile[pos] || {})[k] || 0;
      pot[k] = Math.round(clamp(Math.max(v, ab[k]), cfg.ability.min, gtype === "genius" ? cfg.genius.potentialCap : 99));
    });
  } else {
    for (const k of keys) pot[k] = rollPotential(rng, ab[k], o.age, gtype, cfg);
  }

  const p = {
    id: L.nextId++,
    name: randomName(rng, gender),
    gender,
    role,
    pos,
    ...rollHands(rng, role),
    age: o.age,
    ab,
    pot,
    gtype,
    teamId: o.teamId ?? null,
    level: "farm", // "active"（一軍）か "farm"（二軍）
    joinedYear: L.year,
    s: role === "p" ? blankPitching() : blankBatting(), // 今季の一軍成績
    fs: role === "p" ? blankPitching() : blankBatting(), // 今季の二軍成績
    ps: role === "p" ? blankPitching() : blankBatting(), // 今季のポストシーズン成績
    c: role === "p" ? blankPitching() : blankBatting(), // 一軍の通算成績
    years: 0,
    titles: [],
    rookieEligible: true,
  };
  rollNpcSkills(rng, p, cfg);
  rollNpcTendencies(rng, p, cfg);
  ensurePitches(p, cfg);
  L.players[p.id] = p;
  return p;
}

function growthRate(gtype, age, cfg) {
  const t = cfg.league.npcGrowth[gtype];
  for (const [maxAge, rate] of t.grow) if (age <= maxAge) return rate;
  return 0;
}

/** 架空選手の1年分の成長と衰え（オフに年齢を1つ足したあとで呼ぶ） */
export function growNpc(p, rng, cfg = CONFIG) {
  const G = cfg.league.npcGrowth;
  const rate = growthRate(p.gtype, p.age, cfg);
  const declineAt = G[p.gtype].decline;
  for (const k of Object.keys(p.ab)) {
    let d = rng.gauss() * G.noise;
    const room = p.pot[k] - p.ab[k];
    if (room > 0) d += room * rate;
    if (p.age >= declineAt) {
      const base = G.declineBase[0] + rng.next() * (G.declineBase[1] - G.declineBase[0]);
      d -= base + (p.age - declineAt) * G.declinePerYear;
    }
    // 伸びしろの上限は超えない（ばらつきで少し超えるのは、上限側に寄せる）
    let v = p.ab[k] + d;
    if (d > 0) v = Math.min(v, Math.max(p.pot[k], p.ab[k]));
    p.ab[k] = Math.round(clamp(v, cfg.ability.min, cfg.ability.max));
  }
  if (p.role === "p") fitPitches(p, cfg); // 球種の変化量を、変わった「変化球」に合わせる
}
