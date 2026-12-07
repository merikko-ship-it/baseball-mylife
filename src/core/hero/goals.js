// 監督からの課題（第2弾 2e E2）：公式戦の前半・後半のはじめに1つ出て、その期間の終わりに判定する。DOM は使わない。
//   課題は立場と能力で決まる（その能力なら、がんばれば届くくらい）。数値は config の goals
//   進み具合は、課題が出たときの成績からの差で数える
import { CONFIG, weeksPerYear } from "../config.js";
import { weekInfo } from "../calendar.js";
import { overall } from "../league/player.js";
import { f3, batStatsOf, pitStatsOf } from "../league/stats.js";
import { twoWayPitchMode, twoWayPitchAvg, canTwoWayBat } from "./abilities.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ORDER = ["ikusei", "farm", "bench", "starter", "core"];
const HALF = { first: "前半戦", second: "後半戦" };

function pick(def, x) {
  const v = def.base + (x - 50) * def.perPoint;
  if (def.step) return clamp(Math.round(v / def.step) * def.step, def.min, def.max);
  return Math.round(clamp(v, def.min, def.max));
}

const snap = (s) => Object.fromEntries(Object.entries(s || {}).filter(([, v]) => typeof v === "number"));
const diff = (now, base) => Object.fromEntries(Object.keys(now || {}).filter((k) => typeof now[k] === "number").map((k) => [k, now[k] - (base[k] || 0)]));

function makeBatGoal(p, cfg) {
  const Q = cfg.goals, ab = p.ab;
  const type = p.heroType;
  if (type === "power") { const t = pick(Q.hr, ab.power); return { kind: "hr", target: t, level: "active", text: `${t}本塁打` }; }
  if (type === "speed") { const t = pick(Q.sb, ab.speed); return { kind: "sb", target: t, level: "active", text: `${t}盗塁` }; }
  if (type === "fielding") { const t = pick(Q.rbi, overall(p)); return { kind: "rbi", target: t, level: "active", text: `${t}打点` }; }
  const t = pick(Q.avg, ab.contact);
  return { kind: "avg", target: t, level: "active", minPA: Q.avg.minPA, text: `打率${f3(t)}以上（${Q.avg.minPA}打席以上）` };
}

/** 立場と能力から課題を作る { kind, target, level: "active"|"farm", text } */
export function makeGoal(p, cfg = CONFIG) {
  const Q = cfg.goals, st = p.life.status, ab = p.ab;
  const pitcher = p.role === "p";
  if (st === "farm" || st === "ikusei") {
    if (pitcher) { const t = pick(Q.farmEra, overall(p)); return { kind: "era", target: t, level: "farm", minOut: Q.farmEra.minOut, text: `二軍で防御率${t.toFixed(2)}以下（${Q.farmEra.minOut / 3}回以上）` }; }
    const t = pick(Q.farmAvg, ab.contact);
    return { kind: "avg", target: t, level: "farm", minPA: Q.farmAvg.minPA, text: `二軍で打率${f3(t)}以上（${Q.farmAvg.minPA}打席以上）` };
  }
  if (p.twoWay && (st === "starter" || st === "core") && ((p.role === "f" && twoWayPitchMode(p, cfg) === "sp") || (p.role === "p" && canTwoWayBat(p, cfg)))) {
    const bat = makeBatGoal(p, cfg);
    const pt = pick(Q.era, twoWayPitchAvg(p));
    const pit = { kind: "era", target: pt, level: "active", minOut: Q.era.minOut, text: `防御率${pt.toFixed(2)}以下（${Q.era.minOut / 3}回以上）` };
    return { kind: "twoWay", bat, pit, level: "active", text: `${bat.text} または ${pit.text}` };
  }
  if (pitcher) {
    if (p.life.pitchRole === "sp") { const t = pick(Q.era, overall(p)); return { kind: "era", target: t, level: "active", minOut: Q.era.minOut, text: `防御率${t.toFixed(2)}以下（${Q.era.minOut / 3}回以上）` }; }
    return { kind: "games", target: Q.relief.games, level: "active", text: `一軍で${Q.relief.games}試合に登板` };
  }
  if (st === "bench") { const t = pick(Q.benchHits, ab.contact); return { kind: "hits", target: t, level: "active", text: `一軍で${t}安打` }; }
  return makeBatGoal(p, cfg);
}

function evalSubGoal(goal, now) {
  switch (goal.kind) {
    case "avg": {
      const v = now.ab ? now.h / now.ab : 0;
      return { value: v, text: `${now.ab ? f3(v) : "—"}（${now.pa || 0}打席）`, short: `打率${now.ab ? f3(v) : "—"}`, done: (now.pa || 0) >= goal.minPA && v >= goal.target - 1e-9 };
    }
    case "era": {
      const v = now.out ? (now.er * 27) / now.out : 99;
      return { value: v, text: `${now.out ? v.toFixed(2) : "—"}（${Math.floor((now.out || 0) / 3)}回）`, short: `防御率${now.out ? v.toFixed(2) : "—"}`, done: (now.out || 0) >= goal.minOut && v <= goal.target + 1e-9 };
    }
    case "hits": return { value: now.h || 0, text: `${now.h || 0}安打`, short: `${now.h || 0}安打`, done: (now.h || 0) >= goal.target };
    case "hr": return { value: now.hr || 0, text: `${now.hr || 0}本`, short: `${now.hr || 0}本`, done: (now.hr || 0) >= goal.target };
    case "sb": return { value: now.sb || 0, text: `${now.sb || 0}盗塁`, short: `${now.sb || 0}盗塁`, done: (now.sb || 0) >= goal.target };
    case "rbi": return { value: now.rbi || 0, text: `${now.rbi || 0}打点`, short: `${now.rbi || 0}打点`, done: (now.rbi || 0) >= goal.target };
    case "games": return { value: now.g || 0, text: `${now.g || 0}登板`, short: `${now.g || 0}登板`, done: (now.g || 0) >= goal.target };
    default: return null;
  }
}

/** 課題の今の成績（課題が出てからの分）{ value, text, done } */
export function goalProgress(p, goal) {
  if (!goal) return null;
  if (goal.kind === "twoWay") {
    const bNow = diff(batStatsOf(p, "s") || {}, goal.base || {});
    const pNow = diff(pitStatsOf(p, "s") || {}, goal.base2 || {});
    const bPr = evalSubGoal(goal.bat, bNow);
    const pPr = evalSubGoal(goal.pit, pNow);
    return {
      value: bPr?.value ?? 0,
      text: `${bPr?.short || "—"} / ${pPr?.short || "—"}`,
      done: !!(bPr?.done || pPr?.done),
      bothDone: !!(bPr?.done && pPr?.done),
    };
  }
  const now = diff(goal.level === "farm" ? p.fs : p.s, goal.base || {});
  return evalSubGoal(goal, now);
}

/** 課題を出す */
function issue(G, half, cfg) {
  const p = G.L.players[G.heroId];
  const g = makeGoal(p, cfg);
  g.half = half;
  g.year = G.L.year;
  g.status = p.life.status;
  if (g.kind === "twoWay") {
    g.base = snap(batStatsOf(p, "s"));
    g.base2 = snap(pitStatsOf(p, "s"));
  } else {
    g.base = snap(g.level === "farm" ? p.fs : p.s);
  }
  p.life.goal = g;
  return [{ type: "goal", text: `監督から${HALF[half]}の課題：「${g.text}」` }];
}

/** 判定する。返り値はできごと */
function judge(G, cfg) {
  const p = G.L.players[G.heroId], life = p.life, g = life.goal;
  if (!g) return [];
  life.goal = null;
  const Q = cfg.goals;
  const pr = goalProgress(p, g);
  // 期間の途中で昇格したら合格にする（二軍の課題はもう数えられない）
  const promoted = ORDER.indexOf(life.status) > ORDER.indexOf(g.status) && g.level === "farm";
  const ok = pr.done || promoted;
  life.goalLog = life.goalLog || [];
  life.goalLog.push({ year: g.year, half: g.half, text: g.text, ok });
  if (life.goalLog.length > 60) life.goalLog.shift();
  const M = cfg.motivation;
  if (ok) {
    const R = Q.reward;
    const bonus = Math.max(R.minMoney, Math.round((life.salary * R.salaryRate) / 10) * 10);
    life.trust = clamp(life.trust + R.trust, 0, 100);
    life.money += bonus;
    life.motivation = clamp(life.motivation + R.motivation, M.min, M.max);
    return [{ type: "goal", text: `${HALF[g.half]}の課題「${g.text}」${promoted && !pr.done ? "は、昇格したので合格" : pr.bothDone ? "を投打両方で達成！" : "を達成！"}（結果 ${pr.text}）。監督の信頼度 +${R.trust}、賞金${bonus}万円` }];
  }
  const F = Q.fail;
  life.trust = clamp(life.trust + F.trust, 0, 100);
  life.motivation = clamp(life.motivation + F.motivation, M.min, M.max);
  return [{ type: "goalMiss", text: `${HALF[g.half]}の課題「${g.text}」は届かなかった（結果 ${pr.text}）。監督の信頼度 ${F.trust}` }];
}

/**
 * 週の終わり（career.js から）：オープン戦の最後の週に前半の課題、オールスターの週に後半の課題を出す。
 * 交流戦の最後の週（前半の終わり）と、公式戦後半の最後の週に判定する
 */
export function weeklyGoals(G, info, cfg = CONFIG) {
  const last = info.weekInPhase === info.phase.weeks - 1;
  const id = info.phase.id;
  // 二軍の課題の途中で一軍に上がったら、その場で合格にする
  const p = G.L.players[G.heroId], g = p.life.goal;
  if (g && g.level === "farm" && p.life.status !== "farm" && p.life.status !== "ikusei") return judge(G, cfg);
  if (id === "exhibition" && last) return issue(G, "first", cfg);
  if (id === "interleague" && last) return judge(G, cfg);
  if (id === "allStar") return issue(G, "second", cfg);
  if (id === "seasonSecond" && last) return judge(G, cfg);
  return [];
}

/** その年に達成した課題の数（契約更改） */
export function goalsCleared(p, year) {
  return (p.life.goalLog || []).filter((x) => x.year === year && x.ok).length;
}

/** 残りの週（ホームの表示） */
export function goalWeeksLeft(G, cfg = CONFIG) {
  const g = heroGoal(G);
  if (!g) return 0;
  const endId = g.half === "first" ? "interleague" : "seasonSecond";
  let n = 0;
  for (let w = G.week; w < weeksPerYear(cfg); w++) { const i = weekInfo(w, cfg); n++; if (i.phase.id === endId && i.weekInPhase === i.phase.weeks - 1) return n; }
  return n;
}
const heroGoal = (G) => G.L.players[G.heroId].life.goal || null;
