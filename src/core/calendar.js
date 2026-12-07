// 1年の暦：1ターン＝1週（週数は CONFIG.calendar で決まる）。週の番号は 0 から
import { CONFIG, weeksPerYear } from "./config.js";

/** 週の番号から、その週の時期と中身を返す */
export function weekInfo(week, cfg = CONFIG) {
  let w = week;
  for (let i = 0; i < cfg.calendar.length; i++) {
    const ph = cfg.calendar[i];
    if (w < ph.weeks) {
      return {
        week,
        phase: ph,
        phaseIndex: i,
        weekInPhase: w,
        month: ph.months ? ph.months[w] : ph.month,
        growth: ph.growth,
        games: ph.games,
        specialPractice: !!ph.specialPractice,
      };
    }
    w -= ph.weeks;
  }
  throw new Error(`週の番号が範囲外: ${week}（1年は${weeksPerYear(cfg)}週）`);
}

/** 時期 id から、その時期の開始週・終了週（排他）・週数を返す（見つからなければ null） */
export function phaseRange(phaseId, cfg = CONFIG) {
  let start = 0;
  for (const ph of cfg.calendar) {
    if (ph.id === phaseId) return { start, end: start + ph.weeks, weeks: ph.weeks };
    start += ph.weeks;
  }
  return null;
}

/** 時期 id と時期内の位置（負なら末尾から、-1 が最終週）から暦の週番号を返す */
export function phaseWeek(phaseId, weekInPhase = 0, cfg = CONFIG) {
  const r = phaseRange(phaseId, cfg);
  if (!r) throw new Error(`時期が見つからない: ${phaseId}`);
  const idx = weekInPhase < 0 ? r.weeks + weekInPhase : weekInPhase;
  return r.start + Math.max(0, Math.min(r.weeks - 1, idx));
}

/** 公式戦（前半・交流戦・後半）の週の一覧 */
function leagueWeeks(cfg) {
  const out = [];
  for (let w = 0; w < weeksPerYear(cfg); w++) {
    const g = weekInfo(w, cfg).games;
    if (g === "league" || g === "interleague") out.push(w);
  }
  return out;
}

/**
 * その週に行う公式戦の日の範囲 [始め, 終わり)。公式戦の週でなければ null。
 * 前半・交流戦・後半それぞれの日数を、その時期の週に均等に割り振る
 */
export function leagueDaysForWeek(week, cfg = CONFIG) {
  const S = cfg.league.schedule;
  const info = weekInfo(week, cfg);
  if (info.games !== "league" && info.games !== "interleague") return null;
  const weeks = leagueWeeks(cfg);
  const byPhase = {};
  for (const w of weeks) {
    const id = weekInfo(w, cfg).phase.id;
    (byPhase[id] = byPhase[id] || []).push(w);
  }
  const phaseDays = {};
  let start = 0;
  for (const id of Object.keys(byPhase)) {
    const n = id === "seasonFirst" ? S.firstHalfDays : id === "interleague" ? S.interleagueDays : S.leagueDays - S.firstHalfDays;
    phaseDays[id] = { start, n };
    start += n;
  }
  const list = byPhase[info.phase.id];
  const { start: s0, n } = phaseDays[info.phase.id];
  const k = list.indexOf(week);
  const from = s0 + Math.round((n * k) / list.length);
  const to = s0 + Math.round((n * (k + 1)) / list.length);
  return [from, to];
}

let dayMonthCache = null, dayMonthCfg = null;
/** 公式戦の日の番号（0〜）から、暦の月を返す */
export function monthForLeagueDay(day, cfg = CONFIG) {
  if (dayMonthCfg !== cfg) {
    dayMonthCfg = cfg;
    dayMonthCache = [];
    for (let w = 0; w < weeksPerYear(cfg); w++) {
      const range = leagueDaysForWeek(w, cfg);
      if (!range) continue;
      const m = weekInfo(w, cfg).month;
      for (let d = range[0]; d < range[1]; d++) dayMonthCache[d] = m;
    }
  }
  return dayMonthCache[day] ?? null;
}

/** 表示用：「1年目 4月 第2週」 */
export function weekLabel(year, week, cfg = CONFIG) {
  const info = weekInfo(week, cfg);
  // 同じ月の何週目か
  let n = 0;
  for (let w = 0; w < week; w++) if (weekInfo(w, cfg).month === info.month) n++;
  return `${year}年目 ${info.month}月 第${n + 1}週`;
}
