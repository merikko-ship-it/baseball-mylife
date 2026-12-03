// 主人公の能力の出し入れ（野手と投手の両方）。DOM は使わない。
// 投手の「変化球」は球種の変化量から計算するので、変化球を伸ばす・下げるときは球種の変化量を動かす。
//   野手：ミート・パワー・走力・肩力・守備力・精神
//   投手：球速・コントロール・スタミナ・変化球・精神
import { CONFIG } from "../config.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** 主人公の能力の項目（役割で変わる） */
export function heroKeys(p, cfg = CONFIG) {
  return p.role === "p" ? cfg.league.pitcherKeys : cfg.ability.keys;
}

/** 能力の名前（野手・投手どちらも） */
export function abilityLabel(k, cfg = CONFIG) {
  return cfg.ability.names[k] || cfg.league.pitcherNames[k] || k;
}

/** 球速（能力）を km/h に */
export function velocityKmh(v, cfg = CONFIG) {
  const K = cfg.heroPitch.kmh;
  return Math.round(K.base + K.per * v);
}

/** 球種の変化量（小数のまま）から、変化球を小数のまま計算する。主人公の変化球はこれ */
export function breakingRaw(pitches, cfg = CONFIG) {
  const D = cfg.league.pitches.derive;
  const sum = (pitches || []).map((x) => x.lv).sort((a, b) => b - a).reduce((s, lv, i) => s + lv * (D.weights[i] || 0), 0);
  return clamp(D.base + D.per * sum, cfg.ability.min, cfg.ability.max);
}

/** その球種の、変化量1あたりの変化球の上がり幅（変化量の大きい順で重みが決まる） */
function perLv(p, pitch, cfg) {
  const D = cfg.league.pitches.derive;
  const rank = p.pitches.slice().sort((a, b) => b.lv - a.lv).indexOf(pitch);
  return D.per * (D.weights[rank] || D.weights[D.weights.length - 1]);
}

/**
 * 変化球を amount だけ伸ばす：選んだ球種の変化量を上げる。7で止まった分は、ほかの球種（変化量の大きい順）へ回す
 * @returns 実際に上がった変化球の量
 */
function growBreaking(p, amount, pitchName, cfg) {
  const before = p.ab.breaking;
  const order = p.pitches.slice().sort((a, b) => b.lv - a.lv);
  const first = p.pitches.find((x) => x.name === pitchName) || order[0];
  let left = amount;
  for (const x of [first, ...order.filter((y) => y !== first)]) {
    if (left <= 1e-9) break;
    const room = 7 - x.lv;
    if (room <= 0) continue;
    const per = perLv(p, x, cfg);
    const add = Math.min(room, left / per);
    x.lv += add;
    left -= add * per;
  }
  p.ab.breaking = breakingRaw(p.pitches, cfg);
  return p.ab.breaking - before;
}

/** 変化球を value まで下げる（衰え・ケガ）：全部の球種の変化量を同じ割合で下げる（1より下にはしない） */
function lowerBreaking(p, value, cfg) {
  const before = p.ab.breaking;
  const D = cfg.league.pitches.derive;
  for (let i = 0; i < 20 && p.ab.breaking > value + 1e-6; i++) {
    const ratio = Math.max(0, (value - D.base) / Math.max(1e-9, p.ab.breaking - D.base));
    for (const x of p.pitches) x.lv = Math.max(1, x.lv * ratio);
    const now = breakingRaw(p.pitches, cfg);
    if (Math.abs(now - p.ab.breaking) < 1e-9) { p.ab.breaking = now; break; }
    p.ab.breaking = now;
  }
  return p.ab.breaking - before;
}

/**
 * 能力を amount だけ動かす（マイナスもあり）。投手の変化球は球種を通して動かす
 * @param o { pitch: 伸ばす球種の名前（投手の変化球だけ） }
 * @returns 実際に動いた量
 */
export function addAbility(p, k, amount, cfg = CONFIG, o = {}) {
  if (p.role === "p" && k === "breaking" && p.hero && Array.isArray(p.pitches) && p.pitches.length) {
    if (amount >= 0) return growBreaking(p, amount, o.pitch, cfg);
    return lowerBreaking(p, Math.max(cfg.ability.min, p.ab.breaking + amount), cfg);
  }
  const before = p.ab[k];
  p.ab[k] = clamp(p.ab[k] + amount, cfg.ability.min, cfg.ability.max);
  return p.ab[k] - before;
}

/** まだ覚えていない球種の一覧 */
export function learnablePitches(p, cfg = CONFIG) {
  const have = new Set((p.pitches || []).map((x) => x.name));
  return Object.keys(cfg.league.pitches.kinds).filter((n) => !have.has(n));
}

/** 新しい球種を覚える（変化量1から）。覚えた球種を返す */
export function learnPitch(p, name, rng, cfg = CONFIG) {
  const list = learnablePitches(p, cfg);
  if (!list.length || p.pitches.length >= cfg.heroPitch.learn.max) return null;
  const pick = list.includes(name) ? name : rng.pick(list);
  const x = { name: pick, lv: 1 };
  p.pitches.push(x);
  p.ab.breaking = breakingRaw(p.pitches, cfg);
  return x;
}
