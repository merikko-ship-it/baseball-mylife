// 投手の球種：ストレートのほかに変化球を1〜5つ、それぞれ変化量1〜7で持つ。DOM は使わない。
// 能力の「変化球」と球種は、どちらからでも作れる：
//   breakingFromPitches … 球種 → 変化球の数値（投手の主人公・実在データはこちら）
//   fitPitches          … 変化球の数値 → 球種の変化量（架空の投手。成長は数値で進み、球種はそれに合わせる）
// 球種の選び方は選手の番号から決まる乱数で行い、試合の乱数は使わない（古いセーブにあとから配っても同じになる）。
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** 変化球の名前の一覧 */
export function pitchNames(cfg = CONFIG) {
  return Object.keys(cfg.league.pitches.kinds);
}

/** 変化量の重みつき合計（いちばん大きい球種から順に重みが下がる） */
function weightedSum(pitches, cfg) {
  const w = cfg.league.pitches.derive.weights;
  return pitches.map((x) => x.lv).sort((a, b) => b - a).reduce((s, lv, i) => s + lv * (w[i] || 0), 0);
}

/** 球種から能力の「変化球」を計算する */
export function breakingFromPitches(pitches, cfg = CONFIG) {
  const D = cfg.league.pitches.derive;
  return Math.round(clamp(D.base + D.per * weightedSum(pitches || [], cfg), cfg.ability.min, cfg.ability.max));
}

/** 変化球の数値に見合う球種の数 */
function countFor(target, jitter, cfg) {
  const C = cfg.league.pitches.count;
  return clamp(1 + Math.round(target / C.per) + jitter, C.min, C.max);
}

/** 選手ごとに決まった、球種を覚える順番と数のぶれ */
function personal(p, cfg) {
  const rng = Rng.fromSeed(`pitches:${p.id}`);
  const names = pitchNames(cfg).slice();
  for (let i = names.length - 1; i > 0; i--) { const j = rng.int(0, i); [names[i], names[j]] = [names[j], names[i]]; }
  const jitter = rng.pick([-1, 0, 0, 1]);
  return { order: names, jitter };
}

/**
 * 変化球の数値に合わせて、球種の変化量を決め直す（架空の投手）
 * 今持っている球種は消さない。数値が上がって球種が足りなくなったら、決まった順番で覚える
 * @param o { fixedCount: 球種の数を増やさない（主人公の最初の球種） }
 */
export function fitPitches(p, cfg = CONFIG, o = {}) {
  if (p.role !== "p") return p;
  const P = cfg.league.pitches;
  const target = Math.max(0, (p.ab.breaking - P.derive.base) / P.derive.per);
  const { order, jitter } = personal(p, cfg);
  const pitches = (p.pitches || []).map((x) => ({ ...x }));
  const n = o.fixedCount ? pitches.length : Math.max(pitches.length, countFor(target, jitter, cfg));
  for (const name of order) {
    if (pitches.length >= n) break;
    if (!pitches.some((x) => x.name === name)) pitches.push({ name, lv: 1 });
  }
  // 決め球（1つ目）が大きく、あとは小さくなる形で、重みつき合計が目標に近くなる倍率を探す
  const shape = P.shape;
  const levels = (k) => pitches.map((_, i) => clamp(Math.round(k * (shape[i] || shape[shape.length - 1])), 1, 7));
  let lo = 0, hi = 10;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const sum = weightedSum(levels(mid).map((lv) => ({ lv })), cfg);
    if (sum < target) lo = mid; else hi = mid;
  }
  const lv = levels(hi);
  // 1ずつ動かして、さらに近づける
  for (let step = 0; step < 20; step++) {
    const now = weightedSum(lv.map((v) => ({ lv: v })), cfg);
    let best = null, bestErr = Math.abs(target - now);
    for (let i = 0; i < lv.length; i++) {
      for (const d of [-1, 1]) {
        const v = lv[i] + d;
        if (v < 1 || v > 7) continue;
        const t = lv.slice(); t[i] = v;
        const err = Math.abs(target - weightedSum(t.map((x) => ({ lv: x })), cfg));
        if (err < bestErr - 1e-9) { bestErr = err; best = t; }
      }
    }
    if (!best) break;
    lv.splice(0, lv.length, ...best);
  }
  p.pitches = pitches.map((x, i) => ({ name: x.name, lv: lv[i] }));
  return p;
}

/** 球種をまだ持っていない投手に配る（新しい投手・古いセーブ） */
export function ensurePitches(p, cfg = CONFIG) {
  if (p.role === "p" && !Array.isArray(p.pitches)) fitPitches(p, cfg);
  return p;
}

/** 変化量の大きい順に並べた球種 */
export function sortedPitches(p) {
  return (p.pitches || []).slice().sort((a, b) => b.lv - a.lv);
}

/** 決め球（いちばん変化量の大きい球種） */
export function bestPitch(p) {
  return sortedPitches(p)[0] || null;
}

/** 勝負球に選ぶ変化球（変化量が大きいほど選ばれやすい） */
export function pickBreaking(rng, p, cfg = CONFIG) {
  const list = p.pitches && p.pitches.length ? p.pitches : null;
  if (!list) return null;
  const e = cfg.league.pitches.pickExp;
  return list[rng.weighted(list.map((x) => Math.pow(x.lv, e)))];
}

/**
 * 勝負球による打席の確率の倍率 { k, hit, hr }
 * 変化量が基準より大きいほど三振が増えて安打が減る。球種の系統（落ちる・横・緩い）でも少し変わる
 */
export function pitchEffect(pitch, cfg = CONFIG) {
  if (!pitch || pitch.kind !== "break" || !pitch.lv) return null;
  const P = cfg.league.pitches;
  const d = pitch.lv - P.lvCenter;
  const g = P.groups[(P.kinds[pitch.name] || {}).group] || {};
  return {
    k: (1 + d * P.kPerLv) * (g.k || 1),
    hit: (1 - d * P.hitPerLv) * (g.hit || 1),
    hr: g.hr || 1,
  };
}
