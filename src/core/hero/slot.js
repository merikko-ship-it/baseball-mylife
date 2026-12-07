// 練習のスロット：7段階（+0 / +1 / +2 / +3 / +5 金 / +8 金 / +12 虹）
// 当たりやすさは体調・やる気・年齢・伸びしろまでの残りで変わる
import { CONFIG } from "../config.js";
import { clamp } from "../league/player.js";
import { forteGrowthMul } from "./abilities.js";
import { calcAbilityCost, addExp } from "./upgrade.js";

function byAge(table, age) {
  for (const [max, v] of table) if (age <= max) return v;
  return table[table.length - 1][1];
}

/**
 * 能力の高さによるブレーキ倍率（config.expGrowth.highValueMul を能力値間で直線補間）
 */
export function highValueMul(val, cfg = CONFIG) {
  const pts = cfg.expGrowth?.highValueMul;
  if (!Array.isArray(pts) || !pts.length) return 1;
  if (val <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [a1, v1] = pts[i], [a0, v0] = pts[i - 1];
    if (val <= a1) return v0 + ((v1 - v0) * (val - a0)) / (a1 - a0);
  }
  return pts[pts.length - 1][1];
}

/**
 * 能力の上限：主人公は全能力 cfg.ability.max (100)。伸びしろ（p.pot）は天井に使わない
 */
export function capOf(p, k, cfg = CONFIG) {
  return cfg.ability.max;
}

/**
 * かつて伸びしろの上限を上乗せしていた処理（覚醒・ジレンマの壁破り）。
 * 伸びしろ廃止後は、その能力の今の +1 の費用 × gain 分の経験点をまとめて付与する
 */
export function breakWall(p, k, gain, cfg = CONFIG) {
  if (!p || !(gain > 0)) return {};
  const cost = calcAbilityCost(p, k, cfg);
  const delta = {};
  for (const [ek, v] of Object.entries(cost)) delta[ek] = v * gain;
  return addExp(p, delta, 1, cfg);
}

/** 上限に届いているか */
export const atCap = (p, k, cfg = CONFIG) => p.ab[k] >= capOf(p, k, cfg) - 1e-9;

/**
 * 当たりやすさ（0 が普通。プラスほど金・虹が出やすい）
 * @param {object} p 主人公
 * @param {string[]} keys 伸ばす能力
 * @param {number} bonus 特打・特守などの上乗せ
 */
export function slotLuck(p, keys, bonus = 0, cfg = CONFIG) {
  const K = cfg.slot.luck, life = p.life;
  let room = 0;
  for (const k of keys) room += Math.max(0, cfg.ability.max - p.ab[k]); // 天井（100）までの距離
  room /= Math.max(1, keys.length);
  return (
    K.condition[life.condition] +
    K.motivation * ((life.motivation - 50) / 50) +
    byAge(K.age, p.age) +
    K.headroom * Math.min(1, room / 30) + K.headroomBase +
    bonus
  );
}

/** 当たりやすさから、7段階それぞれの出る確率 */
export function slotProbabilities(luck, cfg = CONFIG) {
  const S = cfg.slot;
  const w = S.weights.map((b, i) => b * Math.exp(luck * S.lean[i]));
  const total = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / total);
}

/** スロットを回す。返り値 { index, value, tier, probabilities } */
export function spinSlot(rng, luck, cfg = CONFIG) {
  const probs = slotProbabilities(luck, cfg);
  const index = rng.weighted(probs);
  const r = cfg.slot.results[index];
  return { index, value: r.value, tier: r.tier, probabilities: probs };
}

/** 当たりやすさでのスロットの期待値（ふだんの練習の確定値計算に使う） */
export function expectedSlotValue(luck, cfg = CONFIG) {
  const probs = slotProbabilities(luck, cfg);
  return probs.reduce((sum, pr, i) => sum + pr * cfg.slot.results[i].value, 0);
}

/** 当たりやすさごとの tier 確率合計 { normal, gold, rainbow } */
export function tierProbabilities(luck, cfg = CONFIG) {
  const probs = slotProbabilities(luck, cfg);
  const out = { normal: 0, gold: 0, rainbow: 0 };
  for (let i = 0; i < probs.length; i++) out[cfg.slot.results[i].tier] += probs[i];
  return out;
}

/** 大成功の確率（基本確率に当たりやすさで ±、min〜max に収める） */
export function greatChance(luck, mode = "normal", cfg = CONFIG) {
  const G = cfg.practice.great;
  const M = cfg.practice.modes[mode] || cfg.practice.modes.normal;
  const base = M.greatBase ?? G.base;
  const min = M.greatMin ?? G.min;
  const max = M.greatMax ?? G.max;
  return clamp(base + luck * G.perLuck, min, max);
}

/** 大成功なし（ふだん）の練習値：大成功込みの平均が expectedSlotValue(luck) と一致するよう割り戻す */
export function normalBaseValue(luck, mode = "normal", cfg = CONFIG) {
  const E = expectedSlotValue(luck, cfg);
  const pg = greatChance(luck, mode, cfg);
  const mul = cfg.practice.great.mul;
  return E / (1 + pg * (mul - 1));
}

/** 年齢と成長の型による伸びの倍率 */
export function growthMultiplier(p, cfg = CONFIG) {
  const S = cfg.slot;
  let m = byAge(S.ageMul, p.age) * byAge(S.typeAgeMul[p.gtype], p.age);
  if (p.gtype === "genius") m *= cfg.genius.growthMul;
  if (p.star) m *= 1 + cfg.hero.star.lateBoost * Math.max(0, (p.startAge || 18) - 18);
  return m;
}

/**
 * スロットの結果を1つの能力に当てはめて、実際の伸びを返す（能力はまだ変えない）
 * @param {number} mul 時期・居残り・特打などの倍率と、その能力への効きを掛けたもの
 */
export function abilityGain(p, key, spin, mul, cfg = CONFIG) {
  const room = capOf(p, key, cfg) - p.ab[key];
  if (room <= 0) return 0;
  let g = spin.value * mul * growthMultiplier(p, cfg) * forteGrowthMul(p, key, cfg) * highValueMul(p.ab[key], cfg);
  // 上限（100）は超えない
  return clamp(g, 0, room);
}

/**
 * 確定の伸びを計算する（能力はまだ変えない）
 * 上限（100）に達している場合は 0
 */
export function practiceGain(p, key, value, mul, rainbowProb, cfg = CONFIG) {
  const maxRoom = Math.max(0, cfg.ability.max - p.ab[key]);
  if (maxRoom <= 1e-9) return 0;
  const room = capOf(p, key, cfg) - p.ab[key];
  if (room <= 1e-9) return 0;
  let g = value * mul * growthMultiplier(p, cfg) * forteGrowthMul(p, key, cfg) * highValueMul(p.ab[key], cfg);
  return clamp(g, 0, Math.min(room, maxRoom));
}
