// 練習のスロット：7段階（+0 / +1 / +2 / +3 / +5 金 / +8 金 / +12 虹）
// 当たりやすさは体調・やる気・年齢・伸びしろまでの残りで変わる
import { CONFIG } from "../config.js";
import { clamp } from "../league/player.js";

function byAge(table, age) {
  for (const [max, v] of table) if (age <= max) return v;
  return table[table.length - 1][1];
}

/**
 * 当たりやすさ（0 が普通。プラスほど金・虹が出やすい）
 * @param {object} p 主人公
 * @param {string[]} keys 伸ばす能力
 * @param {number} bonus 特打・特守などの上乗せ
 */
export function slotLuck(p, keys, bonus = 0, cfg = CONFIG) {
  const K = cfg.slot.luck, life = p.life;
  let room = 0;
  for (const k of keys) room += Math.max(0, p.pot[k] - p.ab[k]);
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
  const room = p.pot[key] - p.ab[key];
  if (room <= 0) return spin.tier === "rainbow" ? S.atCapRainbow : 0;
  let g = spin.value * mul * growthMultiplier(p, cfg);
  if (room < S.nearCapRange) g *= S.nearCapMul;
  // 上限は超えない（上限に届いたら、そこで止める）
  return clamp(g, 0, room);
}
