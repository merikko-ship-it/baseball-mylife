// 監督の信頼度と起用の見直し（毎週末）
// 立場：育成 → 二軍 → 一軍ベンチ → スタメン（6〜9番） → 主力（1〜5番）
import { CONFIG } from "../config.js";
import { clamp, overall } from "../league/player.js";
import { buildLineup, positionValue, DH } from "../league/lineup.js";
import { teamPlayers } from "../league/season.js";
import { battingRating, fieldingRating } from "../league/player.js";
import { trustBonus } from "../league/skills.js";

export const statusIndex = (id, cfg = CONFIG) => cfg.statuses.findIndex((s) => s.id === id);
export const statusName = (id, cfg = CONFIG) => cfg.statuses.find((s) => s.id === id).name;
export const isActiveStatus = (id) => id === "bench" || id === "starter" || id === "core";

/** 入団時の信頼度と立場 */
export function initTrust(p, cfg = CONFIG) {
  const T = cfg.trust;
  p.life.trust = T.start[p.draftClass] ?? 30;
  p.life.status = p.ikusei ? "ikusei" : "farm";
  p.life.recent = []; // 週ごとの成績 [{ year, week, level, ab, h, bb, tb, pa }]
  p.life.restStreak = 0;
  p.level = "farm";
}

// ---------------------------------------------------------------- 成績の集計

export function blankLine() {
  return { pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, bb: 0, so: 0, rbi: 0, e: 0, clutch: 0, games: 0 };
}

/** 打席の結果を1行に足す（game.js の afterPA から） */
export function tallyPA(line, ev, scored, clutch) {
  line.pa++;
  if (ev === "BB") { line.bb++; return; }
  line.ab++;
  if (ev === "K") line.so++;
  if (ev === "1B" || ev === "2B" || ev === "3B" || ev === "HR") {
    line.h++;
    if (ev === "2B") line.d++;
    if (ev === "3B") line.t++;
    if (ev === "HR") line.hr++;
    line.rbi += scored;
    if (clutch && scored > 0) line.clutch++;
  } else if (ev === "OUT" || ev === "ROE") {
    // 凡打（犠牲フライの打点は数えない）
  }
}

export function lineOps(l) {
  const obp = l.ab + l.bb ? (l.h + l.bb) / (l.ab + l.bb) : 0;
  const slg = l.ab ? (l.h + l.d + 2 * l.t + 3 * l.hr) / l.ab : 0;
  return obp + slg;
}

/** 直近 n 週（その立場の週だけ）の成績をまとめる */
function recentLine(p, level, n) {
  const out = blankLine();
  const list = p.life.recent.filter((r) => r.level === level).slice(-n);
  for (const r of list) for (const k in out) out[k] += r[k] || 0;
  out.weeks = list.length;
  return out;
}

// ---------------------------------------------------------------- 信頼度

/**
 * 週末の信頼度の変化
 * @param perf その週の成績 { active, farm, ex, post }（blankLine の形）
 * @param rep 週の記録（hero/week.js）
 * @returns { delta, reasons: [{ text, value }] }
 */
export function weeklyTrust(p, perf, rep, info, cfg = CONFIG, L = null) {
  const T = cfg.trust;
  const reasons = [];
  const add = (text, value) => { if (value) reasons.push({ text, value }); };

  const weights = { active: 1, post: 1, ex: 0.8, farm: T.farmMul };
  for (const lv of Object.keys(weights)) {
    const l = perf[lv];
    if (!l || l.pa < T.minPA) continue;
    const diff = lineOps(l) - T.leagueOps;
    const w = weights[lv] * (lv === "farm" && diff < 0 ? T.farmNegMul / T.farmMul : 1) * Math.min(1, l.pa / T.fullPA);
    const v = clamp(diff * T.perOps * w, -T.maxPerWeek, T.maxPerWeek);
    const label = { active: "一軍の成績", post: "ポストシーズンの成績", ex: "オープン戦の成績", farm: "二軍の成績" }[lv];
    add(`${label}（OPS ${lineOps(l).toFixed(3).replace(/^0/, "")}）`, Math.round(v * 10) / 10);
    if (l.clutch) add(`チャンスでの一打 ${l.clutch}本`, l.clutch * T.clutch);
    if (l.e) add(`失策 ${l.e}`, l.e * T.error);
  }
  if (rep.action === "special") add("特打・特守", T.special);
  if (info.phase.id === "springCamp" || info.phase.id === "fallCamp") {
    if (rep.spin) add("キャンプでのアピール", T.campPractice);
    else if (!rep.forcedRest) add("キャンプで休んだ", T.campRest);
  }
  // 休養が続く（ケガの休養と、試合に出ている週の休養は数えない）
  if (rep.action === "rest" && !rep.forcedRest && !rep.games) p.life.restStreak++;
  else p.life.restStreak = 0;
  if (p.life.restStreak >= T.restStreak) add("休養が続いている", T.restStreakPenalty);
  if (rep.injury) add(`ケガ（${rep.injury.name}）`, T.injury);
  if (trustBonus(p, cfg)) add("チームの太陽", trustBonus(p, cfg));
  // 練習での評価：二軍・一軍ベンチの選手が、同じポジションのスタメンと互角以上の力を見せている
  if (L && (p.life.status === "farm" || p.life.status === "bench") && !p.life.injury && matchesRival(L, p, cfg).ok) add("練習での評価", T.ability);

  const delta = reasons.reduce((s, r) => s + r.value, 0);
  p.life.trust = clamp(p.life.trust + delta, T.min, T.max);
  return { delta, reasons };
}

/** その週の成績を履歴に残す（見直しで「直近の成績」を見るため） */
export function recordWeek(p, L, week, perf) {
  for (const level of ["active", "farm", "ex", "post"]) {
    const l = perf[level];
    if (l && l.pa > 0) p.life.recent.push({ year: L.year, week, level, ...l });
  }
  if (p.life.recent.length > 30) p.life.recent.splice(0, p.life.recent.length - 30);
}

// ---------------------------------------------------------------- 起用の見直し

/**
 * 主人公がスタメンを狙える場所。本来の守備位置のスタメンか、指名打者と比べて「互角以上」ならそこ
 * @returns { ok, pos, rival }（ok が false なら pos は本来の守備位置、rival はその位置のスタメン）
 */
export function matchesRival(L, p, cfg = CONFIG) {
  const others = teamPlayers(L, p.teamId, "active").filter((x) => x !== p && !x.injured);
  const lu = buildLineup(others, 0, cfg);
  const m = cfg.trust.abilityMargin;
  const atPos = lu.lineup.find((e) => e.pos === p.pos);
  if (!atPos || positionValue(p, p.pos, cfg) >= positionValue(atPos.p, p.pos, cfg) - m) return { ok: true, pos: p.pos, rival: atPos ? atPos.p : null };
  const dh = lu.lineup.find((e) => e.pos === DH);
  if (!dh || battingRating(p) >= battingRating(dh.p) - m) return { ok: true, pos: DH, rival: dh ? dh.p : null };
  return { ok: false, pos: p.pos, rival: atPos.p };
}

const fielderValue = (p) => battingRating(p) + 0.3 * fieldingRating(p);

/** 主人公を一軍へ。代わりに一軍のいちばん下の野手を二軍へ（捕手は2人残す） */
function moveUp(L, p, cfg) {
  if (p.level === "active") return;
  const act = teamPlayers(L, p.teamId, "active").filter((x) => x.role === "f" && !x.hero);
  const cs = act.filter((x) => x.pos === "捕手").length;
  const cand = act.filter((x) => !(x.pos === "捕手" && cs <= cfg.league.roster.minActiveCatchers));
  if (cand.length) cand.reduce((a, b) => (fielderValue(b) < fielderValue(a) ? b : a)).level = "farm";
  p.level = "active";
}

/** 主人公を二軍へ。代わりに二軍のいちばん良い野手を一軍へ */
function moveDown(L, p) {
  if (p.level === "farm") return;
  const farm = teamPlayers(L, p.teamId, "farm").filter((x) => x.role === "f" && !x.hero && !x.injured);
  if (farm.length) farm.reduce((a, b) => (fielderValue(b) > fielderValue(a) ? b : a)).level = "active";
  p.level = "farm";
}

/**
 * 週末の起用の見直し。1週に1段だけ動く
 * @param {object} ctx { week, info, perf（その週の成績）, inSeason（公式戦の時期か） }
 * @returns 変化があれば { from, to, reason }、なければ null
 */
export function reviewStatus(L, p, ctx, cfg = CONFIG) {
  const T = cfg.trust, life = p.life, lg = T.leagueOps;
  const from = life.status;
  let to = null, reason = null;

  const farmRecent = recentLine(p, "farm", T.recentWeeks);
  const exRecent = recentLine(p, "ex", T.recentWeeks);
  const actRecent = recentLine(p, "active", T.recentWeeks);
  const benchRecent = recentLine(p, "active", T.benchSlumpWeeks);
  const farmGood = farmRecent.pa >= 10 ? lineOps(farmRecent) >= lg + T.farmGoodOps
    : exRecent.pa >= 8 && lineOps(exRecent) >= lg + T.farmGoodOps;
  const wk = ctx.perf.active;
  const weekSlump = wk && wk.pa >= T.slumpPA && lineOps(wk) < lg + T.slumpOps;
  if (from === "starter") life.slumpWeeks = weekSlump ? (life.slumpWeeks || 0) + 1 : 0;

  // ---- 下がる ----
  if (isActiveStatus(from) && life.injury && life.injury.weeksLeft >= T.seriousInjuryWeeks) {
    to = "farm"; reason = `ケガ（${life.injury.name}）で登録抹消`;
  } else if (from === "bench" && life.trust < T.benchDown) {
    to = "farm"; reason = "信頼を失って二軍へ";
  } else if (from === "bench" && benchRecent.pa >= T.benchSlumpPA && lineOps(benchRecent) < lg + T.benchSlumpOps) {
    to = "farm"; reason = "結果が出ずに二軍へ";
  } else if (from === "starter" && (life.slumpWeeks >= 2 || life.trust < T.starterDown)) {
    to = "bench"; reason = life.slumpWeeks >= 2 ? "2週続けて不振でスタメン落ち" : "信頼を失ってスタメン落ち";
  } else if (from === "core") {
    const long = recentLine(p, "active", T.longSlumpWeeks);
    if (long.pa >= 40 && lineOps(long) < lg + T.longSlumpOps) { to = "starter"; reason = "長い不振で打順が下がった"; }
  }

  // ---- 上がる ----
  if (!to && !life.injury) {
    if (from === "ikusei") {
      const I = cfg.ikusei;
      const ikuseiGood = farmRecent.pa >= 10 && lineOps(farmRecent) >= lg + I.farmOps;
      if (ctx.week <= I.deadlineWeek && ctx.inSeason && overall(p) >= I.minOverall && life.trust >= I.minTrust && ikuseiGood) {
        to = "farm"; reason = "支配下登録！";
      }
    } else if (from === "farm") {
      const C = T.farmCallUp;
      const hot = recentLine(p, "farm", C.weeks);
      if (life.trust >= T.toBench && farmGood) { to = "bench"; reason = "一軍昇格！"; }
      else if (ctx.inSeason && life.trust >= C.minTrust && hot.pa >= C.pa && lineOps(hot) >= lg + C.ops) {
        to = "bench"; reason = "二軍で打ちまくって一軍昇格！";
        life.trust = Math.max(life.trust, T.benchDown + C.cushion);
      }
    } else if (from === "bench") {
      const m = matchesRival(L, p, cfg);
      if (life.trust >= T.toStarter && m.ok) {
        to = "starter";
        life.playPos = m.pos;
        reason = m.pos === DH ? "指名打者でスタメンに" : m.rival ? `${m.rival.name}からポジションを奪ってスタメンに` : "スタメンに抜てき";
      }
    } else if (from === "starter") {
      if (life.trust >= T.toCore && actRecent.pa >= 20 && lineOps(actRecent) >= lg + T.coreOps) { to = "core"; reason = "中軸を任される"; }
    }
  }

  if (!to) {
    // スタメン・主力は、守る場所（本来の位置か指名打者か）を毎週見直す
    if (from === "starter" || from === "core") life.playPos = matchesRival(L, p, cfg).pos;
    return null;
  }
  if (from === "ikusei") {
    p.ikusei = false;
    life.salary = Math.max(life.salary, cfg.minSalary);
    // 支配下登録で背番号が2桁に（番号は能力などから決まった形で選ぶ）
    const [lo, hi] = cfg.hero.registeredNumbers;
    p.number = lo + (p.id % (hi - lo + 1));
  }
  life.status = to;
  life.slumpWeeks = 0;
  if (isActiveStatus(to)) moveUp(L, p, cfg);
  else moveDown(L, p);
  return { from, to, reason };
}
