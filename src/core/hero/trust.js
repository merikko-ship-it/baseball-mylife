// 監督の信頼度と起用の見直し（毎週末）
// 立場：育成 → 二軍 → 一軍ベンチ → スタメン（6〜9番） → 主力（1〜5番）
// 投手（第2弾）は同じ id で：二軍 → 一軍の中継ぎ（敗戦処理）→ 先発ローテ／勝ちパターン → エース／守護神
import { CONFIG } from "../config.js";
import { phaseWeek } from "../calendar.js";
import { clamp, overall } from "../league/player.js";
import { buildLineup, positionValue, DH } from "../league/lineup.js";
import { teamPlayers } from "../league/season.js";
import { battingRating, fieldingRating, pitchingRating } from "../league/player.js";
import { trustBonus } from "../league/skills.js";
import { isCaptain } from "./captain.js";
import { itemTrustLossMul } from "./items.js";
import { managerTrustAdjustment, heroPosEvalBonus } from "../league/managers.js";

export const statusIndex = (id, cfg = CONFIG) => cfg.statuses.findIndex((s) => s.id === id);
export const statusName = (id, cfg = CONFIG) => cfg.statuses.find((s) => s.id === id).name;
export const isActiveStatus = (id) => id === "bench" || id === "starter" || id === "core";

/** 立場の呼び名（投手は先発か中継ぎかで変わる） */
export function statusLabel(p, cfg = CONFIG, id = p.life.status) {
  if (p.role !== "p") return statusName(id, cfg);
  const N = cfg.pitcherStatusNames[id];
  if (!N) return statusName(id, cfg);
  if (id === "bench") return p.life.trust < cfg.trust.pitch.mopupBelow ? N.low : N.high;
  return N[p.life.pitchRole || "sp"];
}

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
  return { pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, bb: 0, so: 0, rbi: 0, sb: 0, e: 0, clutch: 0, games: 0 };
}

/** 投手の週の成績（第2弾）。リーグの成績（blankPitching）と同じ項目 */
export function blankPitchLine() {
  return { g: 0, gs: 0, w: 0, l: 0, sv: 0, hld: 0, bs: 0, out: 0, er: 0, r: 0, h: 0, bb: 0, so: 0, hr: 0, games: 0 };
}

/** 9回あたりの失点（アウトがなければ null） */
export const ra9 = (l) => (l.out ? (l.r * 27) / l.out : null);

/** 打席の結果を1行に足す（game.js の afterPA から） */
export function tallyPA(line, ev, scored, clutch) {
  line.pa++;
  if (ev === "BB") { line.bb++; return; }
  if (ev === "SAC") { line.rbi += scored; return; }
  line.ab++;
  if (ev === "K") line.so++;
  if (ev === "1B" || ev === "2B" || ev === "3B" || ev === "HR" || ev === "BUNT_HIT") {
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
  const out = p.role === "p" ? blankPitchLine() : blankLine();
  const list = p.life.recent.filter((r) => r.level === level).slice(-n);
  for (const r of list) for (const k in out) out[k] += r[k] || 0;
  out.weeks = list.length;
  return out;
}

/** 二刀流の副役割：直近 n 週の成績をまとめる */
function recentSubLine(p, level, n) {
  const out = p.role === "p" ? blankLine() : blankPitchLine();
  const list = (p.life.recent2 || []).filter((r) => r.level === level).slice(-n);
  for (const r of list) for (const k in out) out[k] += r[k] || 0;
  out.weeks = list.length;
  return out;
}

// ---------------------------------------------------------------- 信頼度

function batTrust(perf, weights, add, cfg, p = null) {
  const T = cfg.trust;
  for (const lv of Object.keys(weights)) {
    const l = perf[lv];
    if (!l || l.pa < T.minPA) continue;
    const diff = lineOps(l) - T.leagueOps;
    const w = weights[lv] * (lv === "farm" && diff < 0 ? T.farmNegMul / T.farmMul : 1) * Math.min(1, l.pa / T.fullPA);
    const v = clamp(diff * T.perOps * w, -T.maxPerWeek, T.maxPerWeek);
    const label = { active: "一軍の成績", post: "ポストシーズンの成績", ex: "オープン戦の成績", farm: "二軍の成績" }[lv];
    add(`${label}（OPS ${lineOps(l).toFixed(3).replace(/^0/, "")}）`, Math.round(v * 10) / 10, "batOps");
    if (l.clutch) add(`チャンスでの一打 ${l.clutch}本`, l.clutch * T.clutch, "clutch");
    if (l.sb && T.steal) add(`盗塁 ${l.sb}`, Math.round(l.sb * T.steal * 10) / 10, "steal");
    const goodField = l.goodField || (lv === "active" && (l.games || 0) >= 4 && !l.e && p && (p.ab?.fielding ?? 0) >= 70 && p.life?.playPos !== DH ? 1 : 0);
    if (goodField && T.goodDefense) add("好守で貢献", Math.round(goodField * T.goodDefense * 10) / 10, "goodField");
    if (l.e) add(`失策 ${l.e}`, l.e * T.error, "error");
  }
}

/**
 * 週末の信頼度の変化
 * @param perf その週の成績 { active, farm, ex, post }（blankLine の形）
 * @param rep 週の記録（hero/week.js）
 * @returns { delta, reasons: [{ text, value }] }
 */
export function weeklyTrust(p, perf, rep, info, cfg = CONFIG, L = null, perf2 = null) {
  const T = cfg.trust;
  const tagged = [];
  const add = (text, value, tag = null) => { if (value) tagged.push({ text, value, tag }); };

  const weights = { active: 1, post: 1, ex: 0.8, farm: T.farmMul };
  if (p.role === "p") {
    pitchTrust(perf, weights, add, cfg);
    if (p.twoWay && perf2) batTrust(perf2, weights, add, cfg, p);
  } else {
    batTrust(perf, weights, add, cfg, p);
    if (p.twoWay && perf2) pitchTrust(perf2, weights, add, cfg);
  }
  if (rep.action === "special") add(p.role === "p" ? "ブルペン特訓" : "特打・特守", T.special, "special");
  if (info.phase.id === "springCamp" || info.phase.id === "fallCamp") {
    if (rep.practiced ?? Boolean(rep.spin)) add("キャンプでのアピール", T.campPractice, "campPractice");
    else if (!rep.forcedRest) add("キャンプで休んだ", T.campRest, "campRest");
  }
  // 休養が続く（ケガの休養と、試合に出ている週の休養は数えない）
  if (rep.action === "rest" && !rep.forcedRest && !rep.games) p.life.restStreak++;
  else p.life.restStreak = 0;
  if (p.life.restStreak >= T.restStreak) add("休養が続いている", T.restStreakPenalty, "restStreak");
  if (rep.injury) add(`ケガ（${rep.injury.name}）`, T.injury, "injury");
  if (trustBonus(p, cfg)) add("チームの太陽", trustBonus(p, cfg), "sun");
  // 練習での評価：二軍・一軍ベンチの選手が、同じポジションのスタメンと互角以上の力を見せている
  if (L && (p.life.status === "farm" || p.life.status === "bench") && !p.life.injury && (p.role === "p" ? matchesRivalPitcher(L, p, cfg) : matchesRival(L, p, cfg)).ok) add("練習での評価", T.ability, "ability");

  const reasons = tagged.map(({ text, value }) => ({ text, value }));
  let delta = tagged.reduce((s, r) => s + r.value, 0);

  const mgrAdj = managerTrustAdjustment(p, tagged, rep, info, L, cfg);
  if (mgrAdj.styleAdj !== 0) {
    reasons.push({ text: `監督の方針（${mgrAdj.styleName}）`, value: mgrAdj.styleAdj });
    delta = Math.round((delta + mgrAdj.styleAdj) * 10) / 10;
  }
  if (mgrAdj.appealActive && delta > 0) {
    const extra = Math.round(delta * (mgrAdj.appealMul - 1) * 10) / 10;
    if (extra > 0) {
      reasons.push({ text: `新監督アピール期間（×${mgrAdj.appealMul}）`, value: extra });
      delta = Math.round((delta + extra) * 10) / 10;
    }
  }

  if (delta > 0 && isCaptain(p)) {
    const mul = cfg.captain?.trustMul ?? 1.1;
    const extra = Math.round(delta * (mul - 1) * 10) / 10;
    if (extra > 0) {
      reasons.push({ text: `キャプテン（×${mul}）`, value: extra });
      delta = Math.round((delta + extra) * 10) / 10;
    }
  } else if (delta < 0) {
    const lossMul = itemTrustLossMul(p, cfg);
    if (lossMul < 1) {
      const mitigated = Math.round(delta * lossMul * 10) / 10;
      const saved = Math.round((mitigated - delta) * 10) / 10;
      if (saved > 0) {
        reasons.push({ text: `主将の腕章（×${lossMul}）`, value: saved });
        delta = mitigated;
      }
    }
  }
  p.life.trust = clamp(p.life.trust + delta, T.min, T.max);
  return { delta, reasons };
}

/** 投手の週の成績から信頼度を動かす：失点の少なさ（アウト数で重み）と、勝ち・セーブ・ホールド・セーブ失敗 */
function pitchTrust(perf, weights, add, cfg) {
  const T = cfg.trust, P = T.pitch;
  for (const lv of Object.keys(weights)) {
    const l = perf[lv];
    if (!l || l.out < P.minOuts) continue;
    const diff = P.leagueRA9 - ra9(l);
    const w = weights[lv] * (lv === "farm" && diff < 0 ? T.farmNegMul / T.farmMul : 1) * Math.min(1, l.out / P.fullOuts);
    const v = clamp(diff * P.perRun * w, -T.maxPerWeek, T.maxPerWeek);
    const label = { active: "一軍の投球", post: "ポストシーズンの投球", ex: "オープン戦の投球", farm: "二軍の投球" }[lv];
    add(`${label}（${Math.floor(l.out / 3)}回${l.out % 3 ? `${l.out % 3}/3` : ""}・${l.r}失点）`, Math.round(v * 10) / 10, "pitchPerf");
    if (lv === "farm" || lv === "ex") continue; // 勝ち星・セーブは一軍の試合だけ
    if (l.w) add(`勝ち ${l.w}`, l.w * P.win, "pitchPerf");
    if (l.l) add(`負け ${l.l}`, l.l * P.loss, "pitchPerf");
    if (l.sv) add(`セーブ ${l.sv}`, l.sv * P.save, "pitchPerf");
    if (l.hld) add(`ホールド ${l.hld}`, l.hld * P.hold, "pitchPerf");
    if (l.bs) add(`リードを守れず ${l.bs}`, l.bs * P.blown, "pitchPerf");
  }
}

/** その週の成績を履歴に残す（見直しで「直近の成績」を見るため） */
export function recordWeek(p, L, week, perf, perf2 = null) {
  for (const level of ["active", "farm", "ex", "post"]) {
    const l = perf[level];
    if (l && (l.pa > 0 || (p.role === "p" && l.g > 0))) p.life.recent.push({ year: L.year, week, level, ...l });
    if (p.twoWay && perf2) {
      const l2 = perf2[level];
      if (l2 && (p.role === "p" ? l2.pa > 0 : l2.g > 0)) {
        p.life.recent2 = p.life.recent2 || [];
        p.life.recent2.push({ year: L.year, week, level, ...l2 });
      }
    }
  }
  if (p.life.recent.length > 30) p.life.recent.splice(0, p.life.recent.length - 30);
  if (p.life.recent2 && p.life.recent2.length > 30) p.life.recent2.splice(0, p.life.recent2.length - 30);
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
  const posBonus = heroPosEvalBonus(p, p.pos, L?.year, cfg);
  if (!atPos || positionValue(p, p.pos, cfg) + posBonus >= positionValue(atPos.p, p.pos, cfg) - m) return { ok: true, pos: p.pos, rival: atPos ? atPos.p : null };
  const dh = lu.lineup.find((e) => e.pos === DH);
  if (!dh || battingRating(p) >= battingRating(dh.p) - m) return { ok: true, pos: DH, rival: dh ? dh.p : null };
  return { ok: false, pos: p.pos, rival: atPos.p };
}

const fielderValue = (p) => battingRating(p) + 0.3 * fieldingRating(p);

const pitcherValue = (p) => pitchingRating(p) + 0.1 * p.ab.stamina;

/** 主人公を一軍へ。代わりに一軍のいちばん下の野手を二軍へ（捕手は2人残す）。投手なら投手どうしで入れ替える */
function moveUp(L, p, cfg) {
  if (p.level === "active") return;
  if (p.role === "p") {
    const act = teamPlayers(L, p.teamId, "active").filter((x) => x.role === "p" && !x.hero);
    if (act.length) act.reduce((a, b) => (pitcherValue(b) < pitcherValue(a) ? b : a)).level = "farm";
    p.level = "active";
    return;
  }
  const act = teamPlayers(L, p.teamId, "active").filter((x) => x.role === "f" && !x.hero);
  const cs = act.filter((x) => x.pos === "捕手").length;
  const cand = act.filter((x) => !(x.pos === "捕手" && cs <= cfg.league.roster.minActiveCatchers));
  if (cand.length) cand.reduce((a, b) => (fielderValue(b) < fielderValue(a) ? b : a)).level = "farm";
  p.level = "active";
}

/** 主人公を二軍へ。代わりに二軍のいちばん良い野手（投手なら投手）を一軍へ */
function moveDown(L, p) {
  if (p.level === "farm") return;
  const role = p.role === "p" ? "p" : "f", val = role === "p" ? pitcherValue : fielderValue;
  const farm = teamPlayers(L, p.teamId, "farm").filter((x) => x.role === role && !x.hero && !x.injured);
  if (farm.length) farm.reduce((a, b) => (val(b) > val(a) ? b : a)).level = "active";
  p.level = "farm";
}

/**
 * 週末の起用の見直し。1週に1段だけ動く
 * @param {object} ctx { week, info, perf（その週の成績）, inSeason（公式戦の時期か） }
 * @returns 変化があれば { from, to, reason }、なければ null
 */
export function reviewStatus(L, p, ctx, cfg = CONFIG) {
  if (p.role === "p") return reviewPitcher(L, p, ctx, cfg);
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
  let weekSlump = wk && wk.pa >= T.slumpPA && lineOps(wk) < lg + T.slumpOps;
  if (weekSlump && p.twoWay && ctx.perf2?.active) {
    const pw = ctx.perf2.active, P = T.pitch;
    if ((pw.out >= P.weekSlump.spOuts && ra9(pw) <= P.leagueRA9) || pw.w > 0) weekSlump = false;
  }
  if (from === "starter") life.slumpWeeks = weekSlump ? (life.slumpWeeks || 0) + 1 : 0;

  // ---- 下がる ----
  const twoWayPitActiveOk = () => {
    if (!p.twoWay) return false;
    const P = T.pitch;
    const b = recentSubLine(p, "active", P.benchSlump.weeks);
    return b.out >= P.benchSlump.outs && ra9(b) <= P.leagueRA9;
  };
  const twoWayPitCoreOk = () => {
    if (!p.twoWay) return false;
    const P = T.pitch;
    const lg2 = recentSubLine(p, "active", P.longSlump.weeks);
    return lg2.out >= P.longSlump.outs.sp && ra9(lg2) <= P.leagueRA9;
  };
  if (isActiveStatus(from) && life.injury && life.injury.weeksLeft >= T.seriousInjuryWeeks) {
    to = "farm"; reason = `ケガ（${life.injury.name}）で登録抹消`;
  } else if (from === "bench" && life.trust < T.benchDown) {
    to = "farm"; reason = "信頼を失って二軍へ";
  } else if (from === "bench" && benchRecent.pa >= T.benchSlumpPA && lineOps(benchRecent) < lg + T.benchSlumpOps && !twoWayPitActiveOk()) {
    to = "farm"; reason = "結果が出ずに二軍へ";
  } else if (from === "starter" && (life.slumpWeeks >= 2 || life.trust < T.starterDown)) {
    to = "bench"; reason = life.slumpWeeks >= 2 ? "2週続けて不振でスタメン落ち" : "信頼を失ってスタメン落ち";
  } else if (from === "core") {
    const long = recentLine(p, "active", T.longSlumpWeeks);
    if (long.pa >= 40 && lineOps(long) < lg + T.longSlumpOps && !twoWayPitCoreOk()) { to = "starter"; reason = "長い不振で打順が下がった"; }
  }

  // ---- 上がる ----
  if (!to && !life.injury) {
    if (from === "ikusei") {
      const I = cfg.ikusei;
      const deadlineWeek = I.deadlinePhase ? phaseWeek(I.deadlinePhase, I.deadlineWeekInPhase ?? 0, cfg) : I.deadlineWeek;
      const ikuseiGood = farmRecent.pa >= 10 && lineOps(farmRecent) >= lg + I.farmOps;
      if (ctx.week <= deadlineWeek && ctx.inSeason && overall(p) >= I.minOverall && life.trust >= I.minTrust && ikuseiGood) {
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

// ---------------------------------------------------------------- 投手（第2弾）

/** 先発か中継ぎか：監督は主にスタミナで決める。契約更改で出した希望は、信頼度が高ければ通る */
export function decidePitchRole(p, cfg = CONFIG) {
  const P = cfg.trust.pitch, w = p.life.roleWish;
  if (w === "sp" && p.life.trust >= P.wishTrust && p.ab.stamina >= P.spWishStamina) return "sp";
  if (w === "rp" && p.life.trust >= P.wishTrust) return "rp";
  return p.ab.stamina >= P.spStamina ? "sp" : "rp";
}

/**
 * 投手の主人公が上の立場を狙えるか：先発なら一軍のローテのいちばん下と、中継ぎならチームで setupRank 番目の中継ぎと互角以上か
 * @returns { ok, role, rival }
 */
export function matchesRivalPitcher(L, p, cfg = CONFIG) {
  const R = cfg.league.roster, P = cfg.trust.pitch, m = cfg.trust.abilityMargin;
  const role = decidePitchRole(p, cfg);
  const others = teamPlayers(L, p.teamId, "active").filter((x) => x.role === "p" && x !== p && !x.injured)
    .sort((a, b) => pitchingRating(b) + 0.25 * b.ab.stamina - (pitchingRating(a) + 0.25 * a.ab.stamina));
  let rot = others.filter((x) => x.ab.stamina >= R.starterMinStamina).slice(0, R.rotation);
  if (rot.length < R.rotation) rot = others.slice(0, R.rotation);
  const pen = others.filter((x) => !rot.includes(x)).sort((a, b) => pitchingRating(b) - pitchingRating(a));
  const rival = role === "sp" ? rot[rot.length - 1] : pen[Math.min(P.setupRank, pen.length) - 1];
  const bonus = heroPosEvalBonus(p, role === "sp" ? "先発" : "中継ぎ", L?.year, cfg);
  return { ok: !rival || pitchingRating(p) + bonus >= pitchingRating(rival) - m, role, rival: rival || null };
}

/** 投手の週末の起用の見直し（野手の reviewStatus と同じ形。失点の少なさで見る） */
function reviewPitcher(L, p, ctx, cfg) {
  const T = cfg.trust, P = T.pitch, life = p.life, lg = P.leagueRA9;
  const from = life.status;
  const role = life.pitchRole || "sp";
  let to = null, reason = null;
  const r9 = (l, minOuts) => (l.out >= minOuts ? ra9(l) : null);

  const farmRecent = recentLine(p, "farm", T.recentWeeks);
  const exRecent = recentLine(p, "ex", T.recentWeeks);
  const fr = r9(farmRecent, 9) ?? r9(exRecent, 6);
  const farmGood = fr !== null && fr <= lg + P.farmGoodRA9;
  const wk = ctx.perf.active;
  const wr = wk ? r9(wk, role === "sp" ? P.weekSlump.spOuts : P.weekSlump.rpOuts) : null;
  let weekSlump = wr !== null && wr >= lg + P.weekSlump.ra9;
  if (weekSlump && p.twoWay && ctx.perf2?.active) {
    const bw = ctx.perf2.active;
    if (bw.pa >= T.slumpPA && lineOps(bw) >= T.leagueOps) weekSlump = false;
  }
  if (from === "starter") life.slumpWeeks = weekSlump ? (life.slumpWeeks || 0) + 1 : wk && wk.g ? 0 : life.slumpWeeks || 0;

  // ---- 下がる ----
  const twoWayBatActiveOk = () => {
    if (!p.twoWay) return false;
    const b = recentSubLine(p, "active", T.benchSlumpWeeks);
    return b.pa >= T.benchSlumpPA && lineOps(b) >= T.leagueOps;
  };
  const twoWayBatCoreOk = () => {
    if (!p.twoWay) return false;
    const lg2 = recentSubLine(p, "active", T.longSlumpWeeks);
    return lg2.pa >= 40 && lineOps(lg2) >= T.leagueOps;
  };
  if (isActiveStatus(from) && life.injury && life.injury.weeksLeft >= T.seriousInjuryWeeks) {
    to = "farm"; reason = `ケガ（${life.injury.name}）で登録抹消`;
  } else if (from === "bench" && life.trust < T.benchDown) {
    to = "farm"; reason = "信頼を失って二軍へ";
  } else if (from === "bench") {
    const b = recentLine(p, "active", P.benchSlump.weeks);
    if (b.out >= P.benchSlump.outs && ra9(b) >= lg + P.benchSlump.ra9 && !twoWayBatActiveOk()) { to = "farm"; reason = "打ち込まれて二軍へ"; }
  }
  if (!to && from === "starter" && (life.slumpWeeks >= 2 || life.trust < T.starterDown)) {
    to = "bench"; reason = life.slumpWeeks >= 2 ? (role === "sp" ? "2週続けて打ち込まれてローテを外れた" : "2週続けて打たれて勝ちパターンを外れた") : "信頼を失って配置転換";
  } else if (!to && from === "core") {
    const long = recentLine(p, "active", P.longSlump.weeks);
    if (long.out >= P.longSlump.outs[role] && ra9(long) >= lg + P.longSlump.ra9 && !twoWayBatCoreOk()) { to = "starter"; reason = role === "sp" ? "長い不振でエースの座を明け渡した" : "長い不振で抑えを外れた"; }
  }

  // ---- 上がる ----
  if (!to && !life.injury) {
    if (from === "ikusei") {
      const I = cfg.ikusei;
      const deadlineWeek = I.deadlinePhase ? phaseWeek(I.deadlinePhase, I.deadlineWeekInPhase ?? 0, cfg) : I.deadlineWeek;
      if (ctx.week <= deadlineWeek && ctx.inSeason && overall(p) >= I.minOverall && life.trust >= I.minTrust && fr !== null && fr <= lg) {
        to = "farm"; reason = "支配下登録！";
      }
    } else if (from === "farm") {
      const C = P.farmCallUp;
      const hot = recentLine(p, "farm", C.weeks);
      if (life.trust >= T.toBench && farmGood) { to = "bench"; reason = "一軍昇格！"; }
      else if (ctx.inSeason && life.trust >= C.minTrust && hot.out >= C.outs && ra9(hot) <= lg + C.ra9) {
        to = "bench"; reason = "二軍で好投を続けて一軍昇格！";
        life.trust = Math.max(life.trust, T.benchDown + C.cushion);
      }
    } else if (from === "bench") {
      const m = matchesRivalPitcher(L, p, cfg);
      if (life.trust >= T.toStarter && m.ok) {
        to = "starter";
        life.pitchRole = m.role;
        reason = m.role === "sp" ? (m.rival ? `${m.rival.name}に代わって先発ローテ入り` : "先発ローテ入り") : "勝ちパターンの中継ぎを任される";
      }
    } else if (from === "starter") {
      const a = recentLine(p, "active", T.recentWeeks);
      if (life.trust >= T.toCore && a.out >= P.coreOuts[role] && ra9(a) <= lg + P.coreRA9) { to = "core"; reason = role === "sp" ? "エースとして開幕から任される" : "守護神を任される"; }
    }
  }

  if (!to) return null;
  if (from === "ikusei") {
    p.ikusei = false;
    life.salary = Math.max(life.salary, cfg.minSalary);
    const [lo, hi] = cfg.hero.registeredNumbers;
    p.number = lo + (p.id % (hi - lo + 1));
  }
  life.status = to;
  life.slumpWeeks = 0;
  if (isActiveStatus(to)) moveUp(L, p, cfg);
  else moveDown(L, p);
  return { from, to, reason };
}
