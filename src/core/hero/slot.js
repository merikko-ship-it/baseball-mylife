// 練習のスロット：7段階（+0 / +1 / +2 / +3 / +5 金 / +8 金 / +12 虹）
// 当たりやすさは体調・やる気・年齢・伸びしろまでの残りで変わる
import { CONFIG } from "../config.js";
import { clamp } from "../league/player.js";
import { forteGrowthMul } from "./abilities.js";

function byAge(table, age) {
  for (const [max, v] of table) if (age <= max) return v;
  return table[table.length - 1][1];
}

/**
 * 今の上限：本当の伸びしろ（p.pot）のうち、年齢と成長の型で開いている分まで。
 * potBase（入団時の能力）がない古いセーブは、本当の伸びしろをそのまま使う
 */
export function potOpenRate(p, cfg = CONFIG) {
  const t = cfg.hero.potOpen[p.gtype] || cfg.hero.potOpen.normal;
  if (p.age <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    const [a1, v1] = t[i], [a0, v0] = t[i - 1];
    if (p.age <= a1) return v0 + ((v1 - v0) * (p.age - a0)) / (a1 - a0);
  }
  return 1;
}

export function capOf(p, k, cfg = CONFIG) {
  if (!p.potBase || p.potBase[k] === undefined) return p.pot[k];
  const base = Math.min(p.potBase[k], p.pot[k]);
  const extra = (p.potExtra && p.potExtra[k]) || 0; // イベントで破った壁の分
  return Math.min(p.pot[k], base + (p.pot[k] - base) * potOpenRate(p, cfg) + extra);
}

/**
 * 壁を破る：イベント（先輩の指導・ウインターリーグ・覚醒）で伸びた分だけ、今の上限も一緒に上げる。
 * 年齢より先に伸びても、練習で伸ばせる残りは減らない
 */
export function breakWall(p, k, gain) {
  if (!p.potBase || !(gain > 0)) return;
  p.potExtra = p.potExtra || {};
  p.potExtra[k] = (p.potExtra[k] || 0) + gain;
}

/** 今の上限に届いているか */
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
  for (const k of keys) room += Math.max(0, p.pot[k] - p.ab[k]); // 当たりやすさは本当の伸びしろまでの距離で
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
  const S = cfg.slot;
  // 伸びが鈍るのは本当の伸びしろの近くだけ。年齢でまだ開いていない上限は、そこで止めるだけ
  const room = capOf(p, key, cfg) - p.ab[key];
  if (room <= 0) return spin.tier === "rainbow" ? S.atCapRainbow : 0;
  let g = spin.value * mul * growthMultiplier(p, cfg) * forteGrowthMul(p, key, cfg);
  if (p.pot[key] - p.ab[key] < S.nearCapRange) g *= S.nearCapMul;
  // 上限は超えない（上限に届いたら、そこで止める）
  return clamp(g, 0, room);
}

/**
 * 確定の伸びを計算する（能力はまだ変えない）
 * 上限に届いている場合は、虹の確率 × atCapRainbow を毎回足す（能力の最大値は超えない）
 */
export function practiceGain(p, key, value, mul, rainbowProb, cfg = CONFIG) {
  const S = cfg.slot;
  const maxRoom = Math.max(0, cfg.ability.max - p.ab[key]);
  if (maxRoom <= 1e-9) return 0;
  const room = capOf(p, key, cfg) - p.ab[key];
  if (room <= 1e-9) return Math.min(maxRoom, rainbowProb * S.atCapRainbow);
  let g = value * mul * growthMultiplier(p, cfg) * forteGrowthMul(p, key, cfg);
  if (p.pot[key] - p.ab[key] < S.nearCapRange) g *= S.nearCapMul;
  return clamp(g, 0, Math.min(room, maxRoom));
}
