// 成績の入れ物と、打率・防御率などの計算

export function blankBatting() {
  return { g: 0, pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, bb: 0, so: 0, sb: 0, cs: 0, r: 0, e: 0, gidp: 0, sac: 0, pos: {} };
}

export function blankPitching() {
  return { g: 0, gs: 0, w: 0, l: 0, sv: 0, hld: 0, bs: 0, out: 0, er: 0, r: 0, h: 0, bb: 0, so: 0, hr: 0 }; // hld ホールド・bs セーブ失敗（第2弾）
}

/** a に b を足す（守備位置ごとの試合数のような入れ子も足す） */
export function addStats(a, b) {
  for (const k in b) {
    if (typeof b[k] === "object") {
      a[k] = a[k] || {};
      for (const j in b[k]) a[k][j] = (a[k][j] || 0) + b[k][j];
    } else a[k] = (a[k] || 0) + b[k];
  }
  return a;
}

export const avg = (s) => (s.ab ? s.h / s.ab : 0);
export const obp = (s) => (s.ab + s.bb ? (s.h + s.bb) / (s.ab + s.bb) : 0);
export const slg = (s) => (s.ab ? (s.h + s.d + 2 * s.t + 3 * s.hr) / s.ab : 0);
export const ops = (s) => obp(s) + slg(s);
export const era = (s) => (s.out ? (s.er * 27) / s.out : Infinity);

/** .245 のような3桁表示 */
export function f3(x) {
  return x.toFixed(3).replace(/^0/, "");
}

/** 投球回の表示（例：123回1/3） */
export function innings(out) {
  const r = out % 3;
  return `${Math.floor(out / 3)}${r ? ` ${r}/3` : ""}`;
}

/** 一番多く守った守備位置 */
export function mainPosition(s) {
  let best = null, n = 0;
  for (const k in s.pos || {}) if (s.pos[k] > n) { best = k; n = s.pos[k]; }
  return best;
}

/** 二刀流の副役割用成績オブジェクト { s, fs, ps, c } を補完して返す */
export function ensureTwoWayStats(p) {
  if (!p || !p.twoWay) return null;
  const blank = p.role === "p" ? blankBatting : blankPitching;
  const st = p.twoWayStats && typeof p.twoWayStats === "object" ? p.twoWayStats : (p.twoWayStats = {});
  for (const k of ["s", "fs", "ps", "c"]) {
    if (!st[k] || typeof st[k] !== "object") st[k] = blank();
  }
  return st;
}

/** 選手の打撃成績を取得（投手のみの選手は null、投手→二刀流は twoWayStats から） */
export function batStatsOf(p, key = "s") {
  if (!p) return null;
  if (p.role !== "p") return p[key] || null;
  if (p.twoWay) return p.twoWayStats?.[key] || null;
  return null;
}

/** 選手の投手成績を取得（野手のみの選手は null、野手→二刀流は twoWayStats から） */
export function pitStatsOf(p, key = "s") {
  if (!p) return null;
  if (p.role === "p") return p[key] || null;
  if (p.twoWay) return p.twoWayStats?.[key] || null;
  return null;
}

/** 書き込み用の打撃成績を取得（二刀流の副役割なら補完して返す） */
export function ensureBatStats(p, key = "s") {
  if (!p) return null;
  if (p.role !== "p") return p[key] || null;
  if (p.twoWay) return ensureTwoWayStats(p)[key];
  return null;
}

/** 書き込み用の投手成績を取得（二刀流の副役割なら補完して返す） */
export function ensurePitStats(p, key = "s") {
  if (!p) return null;
  if (p.role === "p") return p[key] || null;
  if (p.twoWay) return ensureTwoWayStats(p)[key];
  return null;
}
