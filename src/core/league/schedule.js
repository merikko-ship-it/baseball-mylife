// 日程：同じリーグ内125試合（各球団と25試合）＋交流戦18試合（他リーグの各球団と3試合）
// 前半 → 交流戦 → 後半 の順に並べる。1日に全12球団が1試合ずつ戦う
import { CONFIG } from "../config.js";

/** 6球団の総当たりを5日分（円順列方式）。各日 [ホーム, ビジター] が3組 */
function roundRobin(ids) {
  const t = ids.slice(), out = [];
  for (let r = 0; r < t.length - 1; r++) {
    const day = [];
    for (let i = 0; i < t.length / 2; i++) day.push([t[i], t[t.length - 1 - i]]);
    out.push(day);
    t.splice(1, 0, t.pop());
  }
  return out;
}

/** 1シーズンの日程を作る。返り値は日ごとの [ホーム, ビジター] の配列 */
export function makeSchedule(cfg = CONFIG) {
  const S = cfg.league.schedule;
  const lg = cfg.leagues.map((l) => cfg.teams.filter((t) => t.league === l.id).map((t) => t.id));
  const A = roundRobin(lg[0]), B = roundRobin(lg[1]);
  const cycles = S.leagueDays / A.length; // 25
  const leagueDays = [];
  for (let k = 0; k < cycles; k++) {
    for (let r = 0; r < A.length; r++) {
      // 1周ごとにホームとビジターを入れ替える
      leagueDays.push(A[r].concat(B[r]).map((m) => (k % 2 ? [m[1], m[0]] : m)));
    }
  }
  const inter = [];
  const per = S.interleagueDays / lg[0].length; // 3（同じ相手と続けて戦う回数）
  for (let s = 0; s < lg[0].length; s++) {
    for (let k = 0; k < per; k++) {
      const day = [];
      for (let i = 0; i < lg[0].length; i++) {
        const a = lg[0][i], b = lg[1][(i + s) % lg[1].length];
        day.push((s + k) % 2 ? [b, a] : [a, b]);
      }
      inter.push(day);
    }
  }
  return leagueDays.slice(0, S.firstHalfDays).concat(inter, leagueDays.slice(S.firstHalfDays));
}

/** 日の番号（0始まり）が交流戦かどうか */
export function isInterleagueDay(day, cfg = CONFIG) {
  const S = cfg.league.schedule;
  return day >= S.firstHalfDays && day < S.firstHalfDays + S.interleagueDays;
}

/** シーズンの総日数（143） */
export function seasonDays(cfg = CONFIG) {
  const S = cfg.league.schedule;
  return S.leagueDays + S.interleagueDays;
}
