// 監督との面談：主人公が作戦の傾向を選び直す（第2弾 N9 T-011）。DOM は使わない。
import { CONFIG } from "../config.js";
import { weekInfo } from "../calendar.js";
import { forRole, tendencyDef } from "../league/skills.js";

/** 今の週の時期 id（範囲外・不正時は null） */
export function meetingPhaseId(G, cfg = CONFIG) {
  if (!G || typeof G.week !== "number") return null;
  try {
    return weekInfo(G.week, cfg).phase.id;
  } catch {
    return null;
  }
}

/** 今の年と時期をまとめた面談キー */
export function meetingKey(G, cfg = CONFIG) {
  const ph = meetingPhaseId(G, cfg);
  return G && G.L && ph ? `${G.L.year}-${ph}` : null;
}

/** 今は監督との面談ができる時期か */
export function canHoldMeeting(G, cfg = CONFIG) {
  const H = cfg && cfg.tendencies && cfg.tendencies.hero;
  const ph = meetingPhaseId(G, cfg);
  return !!(G && !G.retired && H && ph && H.meetingPhases.includes(ph));
}

/** ホームの「やること」に出す未完了の面談があるか */
export function meetingPending(G, cfg = CONFIG) {
  const H = cfg && cfg.tendencies && cfg.tendencies.hero;
  const p = G && G.L && G.L.players && G.L.players[G.heroId];
  const ph = meetingPhaseId(G, cfg);
  return !!(p && !G.retired && H && ph && H.todoPhases.includes(ph) && p.life && p.life.meetingDone !== `${G.L.year}-${ph}`);
}

/** この役割で選べる作戦の傾向の定義一覧 */
export function availableTendencies(p, cfg = CONFIG) {
  const defs = (cfg && cfg.tendencies && cfg.tendencies.defs) || [];
  const role = (p && p.role) || "f";
  return defs.filter((d) => forRole(d, role));
}

/** 同時に選べない相手の傾向 id（なければ null） */
export function exclusivePartner(id, cfg = CONFIG) {
  const pairs = (cfg && cfg.tendencies && cfg.tendencies.exclusive) || [];
  for (const [a, b] of pairs) {
    if (a === id) return b;
    if (b === id) return a;
  }
  return null;
}

/** 変更できる時期の名前をまとめた文字列 */
export function meetingPeriodLabel(cfg = CONFIG) {
  const H = cfg && cfg.tendencies && cfg.tendencies.hero;
  if (!H) return "";
  return H.meetingPhases
    .map((id) => (cfg.calendar || []).find((c) => c.id === id))
    .filter(Boolean)
    .map((c) => c.name)
    .join("・");
}

/**
 * 監督との面談で主人公の作戦の傾向を決める（0〜max 個）
 * @returns {{ picked: string[], names: string[], changed: boolean, text: string }}
 */
export function applyMeeting(G, ids = [], cfg = CONFIG) {
  if (!canHoldMeeting(G, cfg)) throw new Error("今は監督との面談の時期ではありません");
  const p = G.L.players[G.heroId];
  const picked = [...new Set(Array.isArray(ids) ? ids : [])];
  const max = cfg.tendencies.hero.max;
  if (picked.length > max) throw new Error(`作戦の傾向は最大${max}つまでです`);
  const allowed = new Set(availableTendencies(p, cfg).map((d) => d.id));
  if (picked.some((id) => !allowed.has(id))) throw new Error("この選手では選べない作戦の傾向が含まれています");
  for (const [a, b] of cfg.tendencies.exclusive || []) {
    if (picked.includes(a) && picked.includes(b)) throw new Error("同時に選べない作戦の傾向が含まれています");
  }
  const prev = Object.keys(p.tendencies || {}).filter((k) => p.tendencies[k] === true);
  const changed = prev.length !== picked.length || picked.some((id) => !prev.includes(id));
  p.tendencies = Object.fromEntries(picked.map((id) => [id, true]));
  p.life = p.life || {};
  const key = meetingKey(G, cfg);
  const firstInPhase = p.life.meetingDone !== key;
  p.life.meetingDone = key;
  const names = picked.map((id) => tendencyDef(id, cfg).name);
  const text = changed
    ? (names.length ? `監督との面談：作戦の傾向を「${names.join("・")}」にした` : "監督との面談：作戦の傾向を「おまかせ（指定なし）」にした")
    : `監督との面談：作戦の傾向はいまのまま（${names.length ? names.join("・") : "おまかせ"}）でいくことにした`;
  if (changed || firstInPhase) {
    G.log = G.log || [];
    G.log.push({ year: G.L.year, week: G.week, type: "meeting", text });
  }
  return { picked, names, changed, text };
}
