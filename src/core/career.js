// 1人の選手生活の進行。画面から呼ぶのはここ。
// 1週間 = startWeek（行動・練習） → 試合の数だけ nextGame（おまかせ）か beginGame＋stepGame（実況・指示）
//        → finishWeek（信頼度・起用の見直し・週を進める）
import { CONFIG, weeksPerYear } from "./config.js";
import { Rng } from "./rng.js";
import { weekInfo, leagueDaysForWeek, phaseWeek } from "./calendar.js";
import {
  createLeague, playDayIter, weeklyRosterMoves, closeRegularSeason, startPostseason, playPostseasonGame,
  playAllStar, offseason, teamPlayers, summarize,
} from "./league/season.js";
import { gameIter } from "./league/game.js";
import { choosePitch, applyDirect, narrate, resultText, pitcherType, tacticsAvailable } from "./league/atbat.js";
import { avg as batAvg, f3, ensureTwoWayStats, batStatsOf, pitStatsOf } from "./league/stats.js";
import { DH } from "./league/lineup.js";
import { twoWayPitchMode, canTwoWayBat, twoWayBatPos, twoWayBatTier, abilityLabel } from "./hero/abilities.js";
import { sortedPitches } from "./league/pitches.js";
import { pitchFatigueMul } from "./league/skills.js";
import { createHero } from "./hero/create.js";
import { applyPlan, stayChance, batterLean, isPinch, pitchMenu, newCount, throwPitch } from "./hero/pitchcall.js";
import { practiceWeek, finishHeroWeek, heroYearEnd, expectedGain, expectedExp, mateMatchForAction } from "./hero/week.js";
import { matesCandidates } from "./hero/mates.js";
import { initTrust, weeklyTrust, reviewStatus, recordWeek, blankLine, blankPitchLine, tallyPA, decidePitchRole } from "./hero/trust.js";
import { ensureMentor, weeklyEvents, finishWinter, lastLesson } from "./hero/events.js";
import { openContract, closeContract, contractStartWeek } from "./hero/contract.js";
import { gameIssue, weeklyIssue, archiveSeason, milestonesCrossed, pitchMilestonesCrossed, managerChangeIssue } from "./newspaper.js";
import { addShard } from "./hero/upgrade.js";
import { initManagers, ensureManagers, runPostseasonManagerChanges, expireManagerInterview } from "./league/managers.js";

/** 節目の記録1つで栄光のかけら（小）。一覧はそのまま返す（フェーズ1） */
function gloryForMilestones(p, list) {
  if (Array.isArray(list) && list.length) addShard(p, "glory", "s", list.length);
  return list;
}
import { retirementCheck, retireNow, canAskPosting } from "./hero/retire.js";
import { overall } from "./league/player.js";
import { weeklyFamily, familyCost } from "./hero/family.js";
import { weeklyScandal } from "./hero/scandal.js";
import { weeklyGoals } from "./hero/goals.js";
import { weeklyDilemma } from "./hero/dilemmas.js";
import { maybeOfferDoctor, expireDoctorOffer } from "./hero/doctor.js";
import { pendingTreatment, applyTreatment, settlePendingTreatment } from "./hero/injuryTreatment.js";
import { expireMountainCampOffer } from "./hero/mountainCamp.js";
import { weeklyEncounters, expireEncounterPending } from "./hero/encounters.js";
import { ensureAllCaptains, reviewSpringCampCaptains, expireCaptainOffer, checkCaptainLoseStreak } from "./hero/captain.js";
import { isIntlWeek, intlStageLabel, createIntlTournament, playIntlSingleGameIter, finalizeIntlTournament } from "./hero/intl.js";
import { ensureRivals, noteDuel, rivalSide, trackRivalStarts, weeklyRivals, rivalsYearEnd, rivalsAfterOff } from "./hero/rivals.js";
import { monthlyCosts, checkRent, renewStaff, weeklyFans, yearEndFans, yearEndLife, openCampChoice, settleCamp, finishCamp, socialAward, fansText } from "./hero/life.js";
import { pickInterview, autoAnswerInterview } from "./hero/interview.js";
import { giveKeyItem, weeklyFanGift } from "./hero/items.js";
import { advanceLabMission } from "./hero/hobbyCraftLab.js";
import { ensureHeroRecordState, weeklyHeroRecords } from "./league/records.js";
import { ensurePosBattle, startWeekPosBattle, resolvePosBattleWeek, weeklyPosBattle, syncPosBattleAfterOffseason } from "./hero/posBattle.js";
import { checkAchievements } from "./hero/achievements.js";
import { addAlbum, milestoneWeight } from "./hero/album.js";
import {
  ensureTeamEvents,
  rollTeamEvent,
  autoAnswerTeamEvent,
  expireTeamEventPending,
  checkTeamEventProspects,
} from "./hero/teamEvents.js";
import {
  ensureDisciple,
  maybeOfferDisciple,
  autoAnswerDiscipleOffer,
  expireDiscipleOffer,
  checkDiscipleGraduation,
  checkDiscipleMilestones,
} from "./hero/disciple.js";
import {
  applyLegacyRecords,
  sanitizeLegacyForSave,
  applyLegacyInheritance,
  checkLegacyNewsEvents,
  weeklyParentComment,
} from "./hero/legacy.js";
import { familyName } from "./names.js";

const EXHIBITION_GAMES = 4; // オープン戦の週の試合数

function markFeat(p, key) {
  if (!p?.life) return;
  (p.life.feats ||= {})[key] = true;
}

/**
 * 新しい選手生活を始める
 * @param {string} seed 乱数のシード
 * @param {object} heroOpts createHero に渡す { name, pos, hand, type, draftClass, age? }
 */
export function newCareer(seed, heroOpts, cfg = CONFIG) {
  const rng = Rng.fromSeed(seed);
  const legacy = heroOpts?.legacy || null;
  const L = createLeague(rng, cfg);
  if (legacy) applyLegacyRecords(L, legacy, cfg);
  const p = createHero(L, rng, legacy ? { ...heroOpts, legacySeed: seed } : heroOpts, cfg);
  initTrust(p, cfg);
  ensureAllCaptains(L, cfg);
  initManagers(L, cfg, seed, legacy);
  const G = { version: 1, seed: String(seed), rng, L, heroId: p.id, week: 0, ws: null, retired: false, log: [] };
  if (legacy) {
    G.legacy = sanitizeLegacyForSave(legacy, cfg);
    applyLegacyInheritance(G, legacy, cfg);
  }
  ensureMentor(G, cfg);
  ensureDisciple(p);
  ensureRivals(G, cfg);
  ensurePosBattle(L, p, 0, cfg);
  return G;
}

export const heroOf = (G) => G.L.players[G.heroId];

// ---------------------------------------------------------------- 主人公の起用と記録

/**
 * 投手の主人公をこの試合でどう使うか（第2弾）。serial は主人公の球団の試合の通し番号
 *   先発：前の先発から startGap 試合あいていれば先発、それ以外は投げない
 *   中継ぎ：前の2試合続けて投げていれば休み（3連投しない）。疲れすぎていれば休み
 */
export function pitchMode(p, serial, level, cfg = CONFIG) {
  const H = cfg.heroPitch, life = p.life;
  if (life.fatigue >= H.tiredSkip) return "out";
  const st = life.status;
  const farm = level === "farm" || st === "farm" || st === "ikusei";
  const role = farm ? decidePitchRole(p, cfg) : life.pitchRole || "sp";
  const log = life.pitchLog || [];
  let straight = 0;
  for (let s = serial - 1; s >= serial - H.maxStraight && log.includes(s); s--) straight++;
  if (straight >= H.maxStraight) return "out"; // 中継ぎから先発に回った直後も、3連投はしない
  const starter = role === "sp" && (farm || st === "starter" || st === "core");
  if (starter) return life.lastStart == null || serial - life.lastStart >= H.startGap ? "start" : "out";
  if (farm) return "middle";
  if (st === "bench") return life.trust < cfg.trust.pitch.mopupBelow ? "mopup" : "middle";
  return st === "core" ? "closer" : "setup";
}

/** 投手の主人公の、この試合の起用を決めて spec にする（試合の通し番号を1つ進める） */
function heroPitchSpec(p, level, cfg) {
  const life = p.life;
  life.serial = (life.serial || 0) + 1;
  const mode = pitchMode(p, life.serial, level, cfg);
  if (mode === "start") life.lastStart = life.serial;
  life.curMode = mode;
  return { heroPitch: { p, mode } };
}

/** 主人公の球団の試合で、主人公をどう使うか */
function sideFor(G, cfg) {
  return (teamId, level, opp) => {
    const p = heroOf(G);
    if (teamId !== p.teamId) return rivalSide(G, teamId, level, opp, cfg); // ライバルの投手は、主人公の球団との試合で先発しやすい
    if (p.injured) return null;
    // 投手：主人公の立場の試合なら、投げないときも spec を返す（ふつうの投手として使われないように）
    if (p.role === "p") {
      if (level !== p.level) return null;
      const spec = heroPitchSpec(p, level, cfg);
      if (p.twoWay && canTwoWayBat(p, cfg)) {
        const pMode = spec.heroPitch.mode;
        const life = p.life;
        const restDays = cfg.hero?.twoWay?.restAfterStart ?? 1;
        const isRest = pMode !== "start" && life.lastStart != null && life.serial - life.lastStart > 0 && life.serial - life.lastStart <= restDays;
        if (pMode !== "start" && !isRest) {
          const st = twoWayBatTier(p, cfg);
          const pos = twoWayBatPos(p, cfg);
          if (level === "farm") spec.force = { id: p.id, mode: "start", pos };
          else if (st === "core") spec.force = { id: p.id, mode: "top", pos };
          else if (st === "starter") spec.force = { id: p.id, mode: "bottom", pos };
          else if (st === "bench") spec.pinch = { p, chance: cfg.bench.pinchChance, fromInning: cfg.bench.pinchFromInning };
        }
      }
      return spec;
    }
    const st = p.life.status;
    if (p.twoWay) {
      if (level !== p.level) return null;
      const life = p.life;
      life.serial = (life.serial || 0) + 1;
      const twMode = twoWayPitchMode(p, cfg);
      let pMode = "out";
      if (twMode && life.fatigue < cfg.heroPitch.tiredSkip) {
        if (twMode === "sp") {
          if (life.lastStart == null || life.serial - life.lastStart >= cfg.heroPitch.startGap) {
            life.lastStart = life.serial;
            pMode = "start";
          }
        } else {
          const gap = cfg.hero?.twoWay?.reliefGap ?? cfg.heroPitch.startGap ?? 6;
          if (life.lastRelief == null || life.serial - life.lastRelief >= gap) pMode = "middle";
        }
      }
      life.curMode = pMode;
      const restDays = cfg.hero?.twoWay?.restAfterStart ?? 1;
      const isRest = pMode === "out" && life.lastStart != null && life.serial - life.lastStart > 0 && life.serial - life.lastStart <= restDays;
      if (isRest) return { force: { id: p.id, mode: "bench" } };
      if (pMode === "start") {
        const mode = level === "farm" ? "start" : st === "core" ? "top" : "bottom";
        return { force: { id: p.id, mode, pos: DH }, heroPitch: { p, mode: "start" } };
      }
      let fSpec = null;
      if (level === "farm") fSpec = { force: { id: p.id, mode: "start" } };
      else if (st === "bench") fSpec = { force: { id: p.id, mode: "bench" }, pinch: { p, chance: cfg.bench.pinchChance, fromInning: cfg.bench.pinchFromInning } };
      else if (st === "starter") fSpec = { force: { id: p.id, mode: "bottom", pos: p.life.playPos } };
      else if (st === "core") fSpec = { force: { id: p.id, mode: "top", pos: p.life.playPos } };
      if (!fSpec) return null;
      if (pMode === "middle") fSpec.heroPitch = { p, mode: "middle" };
      return fSpec;
    }
    if (level === "farm") return p.level === "farm" ? { force: { id: p.id, mode: "start" } } : null;
    if (p.level !== "active") return null;
    if (st === "bench") return { force: { id: p.id, mode: "bench" }, pinch: { p, chance: cfg.bench.pinchChance, fromInning: cfg.bench.pinchFromInning } };
    if (st === "starter") return { force: { id: p.id, mode: "bottom", pos: p.life.playPos } };
    if (st === "core") return { force: { id: p.id, mode: "top", pos: p.life.playPos } };
    return null;
  };
}

/**
 * 主人公の打席に体調の補正をかけ、結果を集計する hooks
 * @param {object} live 実況・指示のとき { narr（演出用の乱数） }。おまかせなら null
 * @param {boolean} pause 主人公の打席で止めるか
 */
function heroHooks(G, lines, cfg, live = null, pause = false, opts = {}) {
  const p = heroOf(G);
  const isIntl = !!opts.intl;
  const { bat, pitch } = lines && ("bat" in lines || "pitch" in lines)
    ? lines
    : (p.role === "p" ? { bat: null, pitch: lines } : { bat: lines, pitch: null });
  return {
    pauseAt(ctx) {
      return pause && (ctx.batter === p || ctx.pitcher === p);
    },
    // 投手の主人公：降板のときに「もう1イニング」を頼めるか・通るか
    askPull(c) {
      return pause && !isIntl && c === p;
    },
    grantStay() {
      live.lastStay = live.narr.chance(stayChance(p, cfg));
      return live.lastStay;
    },
    beforePA(ctx) {
      if (ctx.pitcher === p) {
        ctx.mod.pitcher += cfg.condition.abilityEffect[p.life.condition]; // 投手の主人公の体調
        const inp = live && ctx.input;
        if (inp && inp.pinch) {
          // ピンチの1球ごと：四球・三振・打球の別と、打球の補正は決まっている
          ctx.mod.force = inp.pinch.force;
          ctx.mod.contact += inp.pinch.contact;
          ctx.mod.power += inp.pinch.power;
        } else if (inp && inp.plan) ctx.read = applyPlan(ctx.mod, inp.plan, ctx, live.narr, cfg);
      }
      if (ctx.batter !== p) return;
      const eff = cfg.condition.abilityEffect[p.life.condition];
      ctx.mod.contact += eff;
      ctx.mod.power += eff;
      ctx.mod.speed += eff;
      if (live) {
        // 勝負球は試合の計算が決めたもの（ctx.pitch）。読みが当たったかをここで見る
        ctx.read = ctx.input ? applyDirect(ctx.mod, ctx.input, ctx.pitch, cfg) : null;
      }
    },
    afterPA(ctx, r) {
      if (!isIntl && bat) {
        noteDuel(G, ctx, r, cfg); // ライバルとの対決
        // 新聞の材料：主人公の球団のリードの移り変わりと、試合の最後の打席
        if (ctx.batting) {
          const myTop = ctx.batting.teamId === p.teamId ? ctx.top : !ctx.top;
          const myIdx = myTop ? 0 : 1;
          const before = ctx.score[myIdx] - ctx.score[1 - myIdx];
          const after = r.score[myIdx] - r.score[1 - myIdx];
          if (before <= 0 && after > 0) bat.leadBy = ctx.batter === p ? "hero" : "other";
          else if (after <= 0) bat.leadBy = null;
          bat.lastPA = { hero: ctx.batter === p, scored: r.scored, ev: r.ev };
        }
      } else if (!isIntl) {
        noteDuel(G, ctx, r, cfg);
      }
      if (ctx.pitcher === p && r.ev !== "INNING_OVER" && pitch) {
        if (isIntl) tallyIntlPitch(pitch, ctx, r);
        else tallyPitch(p, pitch, ctx, r);
      }
      if (ctx.batter !== p || !bat) return;
      const diffBefore = Math.abs(ctx.score[0] - ctx.score[1]);
      tallyPA(bat, r.ev, r.scored, ctx.inning >= 7 && diffBefore <= 2);
    },
  };
}

/** 投手の主人公の1打席分の投球を数える（試合の通し番号が変わったら登板1回） */
function tallyPitch(p, line, ctx, r) {
  const life = p.life;
  if (line.lastSerial !== life.serial) {
    line.lastSerial = life.serial;
    line.g++;
    if (life.curMode === "start") line.gs++;
    else if (life.curMode && life.curMode !== "out") life.lastRelief = life.serial;
    life.pitchLog = (life.pitchLog || []).filter((s) => s >= life.serial - 5);
    life.pitchLog.push(life.serial);
  }
  line.bf = (line.bf || 0) + 1;
  line.out += Math.max(0, r.outs - ctx.outs);
  line.r += r.scored;
  line.er += r.scored;
  if (r.ev === "1B" || r.ev === "2B" || r.ev === "3B" || r.ev === "HR" || r.ev === "BUNT_HIT") line.h++;
  if (r.ev === "HR") line.hr++;
  if (r.ev === "BB") line.bb++;
  if (r.ev === "K") line.so++;
}

/** 国際大会の投球記録（リーグ通算や連投ログは動かさない） */
function tallyIntlPitch(line, ctx, r) {
  if (!line._counted) {
    line._counted = true;
    line.g++;
    if (ctx.inning === 1 || ctx.isStarter) line.gs++;
  }
  line.bf = (line.bf || 0) + 1;
  line.out += Math.max(0, r.outs - ctx.outs);
  line.r += r.scored;
  line.er += r.scored;
  if (r.ev === "1B" || r.ev === "2B" || r.ev === "3B" || r.ev === "HR" || r.ev === "BUNT_HIT") line.h++;
  if (r.ev === "HR") line.hr++;
  if (r.ev === "BB") line.bb++;
  if (r.ev === "K") line.so++;
}

/** 投手の主人公の勝ち・負け・セーブ・ホールド・セーブ失敗を、試合の結果から数える */
function tallyDecision(p, line, res) {
  if (!res) return;
  if (res.win === p) line.w++;
  if (res.lose === p) line.l++;
  if (res.save === p) line.sv++;
  if ((res.holds || []).includes(p)) line.hld++;
  if ((res.blown || []).includes(p)) line.bs++;
}

function newPerf(p, secondary = false) {
  const isPit = secondary ? p && p.role !== "p" : p && p.role === "p";
  const b = isPit ? blankPitchLine : blankLine;
  return { active: b(), farm: b(), ex: b(), post: b(), allStar: b(), intl: b() };
}

/** 今週の active + post + intl の成績から科学ラボミッション用の weekStats を作る */
export function buildLabWeekStats(p, perf, perf2 = null) {
  const sum = (src, k) => [src?.active, src?.post, src?.intl].filter(Boolean).reduce((s, x) => s + (x[k] || 0), 0);
  if (p.twoWay) {
    const batSrc = p.role === "p" ? perf2 : perf;
    const pitSrc = p.role === "p" ? perf : perf2;
    return { hits: sum(batSrc, "h"), hr: sum(batSrc, "hr"), so: sum(pitSrc, "so"), wins: sum(pitSrc, "w") };
  }
  if (p.role === "p") return { hits: 0, hr: 0, so: sum(perf, "so"), wins: sum(perf, "w") };
  return { hits: sum(perf, "h"), hr: sum(perf, "hr"), wins: 0 };
}

// ---------------------------------------------------------------- 週の流れ

/** 今週の中身（試合の種類と数） */
export function weekPlan(G, cfg = CONFIG) {
  const info = weekInfo(G.week, cfg);
  const p = heroOf(G);
  if (isIntlWeek(G.L.year, G.week, cfg)) return { info, games: 1, intl: true };
  let games = 0;
  if (info.games === "league" || info.games === "interleague") {
    const [a, b] = leagueDaysForWeek(G.week, cfg);
    games = b - a;
  } else if (info.games === "exhibition") games = p.life.status === "ikusei" ? 0 : EXHIBITION_GAMES;
  else if (info.games === "allStar") games = 1;
  else if (info.games === "postseason") games = 1; // ポストシーズンは「1回」でまとめて進める
  return { info, games };
}

/**
 * 週の始め：行動を選んで練習する
 * @param choice { action, mode, extra, target }
 */
export function startWeek(G, choice, cfg = CONFIG) {
  if (G.ws) throw new Error("前の週が終わっていない");
  const p = heroOf(G);
  ensureManagers(G.L, cfg, G.seed);
  ensureMentor(G, cfg);
  ensureDisciple(p);
  ensureRivals(G, cfg); // 古いセーブでもここで2人を作る
  ensurePosBattle(G.L, p, G.week, cfg);
  ensureTeamEvents(p);
  ensureDisciple(p);
  const treatSettled = settlePendingTreatment(G, cfg);
  const pbStartNews = startWeekPosBattle(G, cfg);
  // ウインターリーグの話に答えないまま始まりの週が来たら、見送ったことにする
  const W = cfg.events.winter;
  const winterStart = W.startPhase ? phaseWeek(W.startPhase, W.startWeekInPhase ?? 0, cfg) : W.startWeek;
  if (p.life.winterOffer && G.week >= winterStart) p.life.winterOffer = false;
  const resolved = choice && choice.mode === "mates" && !choice.mate && choice.mateId != null
    ? { ...choice, mate: G.L.players[choice.mateId] || null }
    : choice;
  const disciplePlayer = p.life.disciple ? (G.L.players[p.life.disciple.id] || null) : null;
  const rep = practiceWeek(p, G.rng, { week: G.week, year: G.L.year, seed: G.seed, disciplePlayer, ...resolved }, cfg);
  if (rep.action === "outing" && !rep.forcedRest) {
    p.life.p3ActWeek = { year: G.L.year, week: G.week };
  }
  const plan = weekPlan(G, cfg);
  const days = plan.info.games === "league" || plan.info.games === "interleague" ? leagueDaysForWeek(G.week, cfg) : null;
  const intl = plan.intl ? createIntlTournament(G, cfg) : null;
  const gamesLeft = intl ? (intl.heroSelected ? cfg.intl.groupGames : 1) : plan.games;
  const te = p.life.teamEvents;
  let wsAnniv = null;
  if (
    (plan.info.games === "league" || plan.info.games === "interleague") &&
    p.level === "active" &&
    te?.anniversaryActive &&
    !te.anniversaryActive.used &&
    te.anniversaryActive.year === G.L.year &&
    te.anniversaryActive.teamId === p.teamId
  ) {
    wsAnniv = { years: te.anniversaryActive.years, teamId: te.anniversaryActive.teamId, played: false };
    te.anniversaryActive.used = true;
  }
  G.ws = {
    rep,
    perf: newPerf(p),
    perf2: p.twoWay ? newPerf(p, true) : null,
    plan,
    days,
    gamesLeft,
    gamesPlayed: 0,
    batGames: 0,
    pitchGames: 0,
    pitchStarts: 0,
    games: [],
    news: [...(treatSettled?.news || []), ...pbStartNews],
    pitchFatigue: 0,
    peakLoseStreak: 0,
    seasonClosed: false,
    intl,
    anniversary: wsAnniv,
  };
  return rep;
}

/**
 * 今週の試合を1つ、最後まで進める（おまかせ）。試合がもうなければ null
 * @returns { kind, level, heroLine（この試合の主人公の成績）, result（主人公の球団の試合。出ていなければ null） }
 */
export function nextGame(G, opts = {}, cfg = CONFIG) {
  if (!beginGame(G, { interactive: false }, cfg)) return null;
  let e;
  while ((e = stepGame(G, null, cfg)).type !== "end");
  return e.out;
}

/** 今週の試合を実況・指示で見られるか（一軍の公式戦かオープン戦、または国際大会に出場するとき） */
export function weekIsWatchable(G) {
  const ws = G.ws;
  if (!ws || ws.gamesLeft <= 0) return false;
  const p = heroOf(G);
  if (p.injured) return false;
  if (ws.intl) return ws.intl.heroSelected;
  const kind = ws.plan.info.games;
  return ((kind === "league" || kind === "interleague") && p.level === "active") || kind === "exhibition";
}

/**
 * 今週の次の試合を始める（実況・指示では、このあと stepGame で1打席ずつ進める）
 * @param opts { interactive: 主人公の打席で止めるか }
 * @returns 始められたら true（今週の試合がもうなければ false）
 */
export function beginGame(G, opts = {}, cfg = CONFIG) {
  const ws = G.ws;
  if (!ws || ws.gamesLeft <= 0) return false;
  if (ws.session) throw new Error("前の試合が終わっていない");
  const isIntl = !!ws.intl;
  const kind = isIntl ? "intl" : ws.plan.info.games;
  // 実況・指示で見せるのは一軍の公式戦・オープン戦・国際大会出場時（二軍・オールスター・ポストシーズンはまとめて進める）
  const p = heroOf(G);
  const interactive = isIntl
    ? (!!opts.interactive && ws.intl.heroSelected && !p.injured)
    : (!!opts.interactive && (((kind === "league" || kind === "interleague") && p.level === "active") || kind === "exhibition"));
  const live = interactive ? { narr: Rng.fromSeed(`${G.seed}-${G.L.year}-${G.week}-${ws.gamesLeft}-${ws.games.length}`) } : null;
  ws.session = { it: gameGen(G, interactive, live, cfg), interactive, live, kind };
  return true;
}

/**
 * 試合を次の区切りまで進める
 * @param input 指示モードの指示（{ pitch, loc, style, tactic }）。実況・おまかせなら null
 * @returns { type: "pa", info }（主人公の打席の前）
 *        | { type: "paResult", info, lines }（主人公の打席の後。lines は実況）
 *        | { type: "end", out }（試合が終わった。out は nextGame と同じ形）
 */
export function stepGame(G, input = null, cfg = CONFIG) {
  const ws = G.ws;
  const s = ws && ws.session;
  if (!s) throw new Error("試合が始まっていない");
  const r = s.it.next(input);
  if (r.done) {
    ws.session = null;
    return { type: "end", out: r.value };
  }
  const ev = r.value;
  if (ev.type === "pull") return { type: "pull", info: paInfo(G, ev.ctx, cfg) };
  if (ev.type === "pa") { s.ctx = ev.ctx; s.count = null; return { type: "pa", info: paInfo(G, ev.ctx, cfg) }; }
  const ctx = ev.ctx;
  const lines = ctx.pitcher === heroOf(G) ? pitchLines(s.live.narr, ctx, ev.r, cfg)
    : narrate(s.live.narr, ctx, ev.r, ctx.pitch || choosePitch(s.live.narr, ctx.pitcher, cfg), ctx.input, ctx.read || { right: 0, wrong: 0 });
  return { type: "paResult", info: { ...paInfo(G, ctx, cfg), after: { ev: ev.r.ev, outs: ev.r.outs, score: ev.r.score, bases: ev.r.bases.map((x) => (x ? x.name : null)) } }, lines };
}

/**
 * ピンチの1球を投げる（指示モード・投手の主人公。打席の前で止まっているとき）
 * @param choice { pitch: "fast" か変化球の名前, zone }
 * @returns 1球ごとの状態（done が入ったら、pinchInput(状態) を stepGame に渡して打席を終える）
 */
export function pitchOnce(G, choice, cfg = CONFIG) {
  const s = G.ws && G.ws.session;
  if (!s || !s.ctx || s.ctx.pitcher !== heroOf(G)) throw new Error("投げる場面ではない");
  s.count = s.count || newCount();
  return throwPitch(s.count, choice, s.ctx, s.live.narr, cfg);
}

/** 投手の主人公の打者ごとの実況：ピンチの1球ごとはその記録、ふだんはカウントの流れ＋読み合いの結果 */
function pitchLines(rng, ctx, r, cfg) {
  const inp = ctx.input;
  if (inp && inp.pinch) {
    const head = narrate(rng, ctx, r, ctx.pitch, null, { right: 0, wrong: 0 })[0];
    if (r.ev === "INNING_OVER") return [head, "この回の攻撃はここまで。"];
    const out = [head, ...inp.pinch.log];
    if (inp.pinch.force === "INPLAY") out.push(resultText(rng, r, ctx));
    return out;
  }
  const lines = narrate(rng, ctx, r, ctx.pitch || choosePitch(rng, ctx.pitcher, cfg), null, { right: 0, wrong: 0 });
  const rd = ctx.read;
  if (rd && (rd.right || rd.wrong)) {
    const g = `${rd.guess.kind === "fast" ? "直球" : "変化球"}・${rd.guess.loc === "in" ? "内角" : "外角"}`;
    lines.push(`（打者の狙い：${g} → ${rd.wrong && !rd.right ? "外した！" : rd.right && !rd.wrong ? "読まれた…" : "半分読まれた"}）`);
  }
  return lines;
}

/** 打席の前の状況（画面に出す分） */
function paInfo(G, ctx, cfg) {
  const p = heroOf(G);
  const pitching = ctx.pitcher === p; // 投手の主人公が投げている
  const myTop = pitching ? !ctx.top : ctx.top; // 主人公の球団が表の攻撃か
  const live = G.ws && G.ws.session && G.ws.session.live;
  const isIntl = !!(G.ws && G.ws.session && G.ws.session.kind === "intl");
  const stay = live ? live.lastStay : null;
  if (live) live.lastStay = null;
  const bt = ctx.batter;
  return {
    pitching,
    intl: isIntl,
    stageLabel: isIntl && G.ws.intl ? intlStageLabel(G.ws.intl.stage, G.ws.intl.gameIndex + 1) : null,
    stay, // 直前の「もう1イニング」の答え（true 通った・false 通らなかった・null 頼んでいない）
    pinch: pitching && isPinch(ctx.bases),
    opp: pitching && bt ? { id: bt.id, name: bt.name, line: bt.s && bt.s.ab ? `打率${f3(batAvg(bt.s))} ${bt.s.hr}本` : "", hint: batterLean(bt, p, cfg).hint } : null,
    menu: pitching ? pitchMenu(p) : null,
    inning: ctx.inning, top: ctx.top, outs: ctx.outs,
    atStart: !!ctx.atStart, // 降板の打診が回の頭か
    bases: ctx.bases.map((x) => (x ? x.name : null)),
    baseIds: ctx.bases.map((x) => (x ? x.id : null)),
    score: ctx.score, // [ビジター, ホーム]
    my: myTop ? 0 : 1, // score の中で主人公の球団はどちらか
    teams: [ctx.top ? ctx.batting.teamId : ctx.fielding.teamId, ctx.top ? ctx.fielding.teamId : ctx.batting.teamId], // [ビジター, ホーム]
    order: ctx.order,
    batterId: p.id,
    batter: p.name,
    rivalId: pitching ? (bt && bt.rivalKind === "duel" ? bt.id : null) : ctx.pitcher.rivalKind === "duel" ? ctx.pitcher.id : null,
    rival: pitching ? (bt && bt.rivalKind === "duel" ? bt.name : null) : ctx.pitcher.rivalKind === "duel" ? ctx.pitcher.name : null, // 宿命の対決
    pitcher: { id: ctx.pitcher.id, name: ctx.pitcher.name, type: pitcherType(ctx.pitcher, cfg), pitches: ["ストレート", ...sortedPitches(ctx.pitcher).map((x) => `${x.name}${x.lv}`)] },
    tactics: tacticsAvailable(ctx.bases, ctx.outs),
  };
}

/** 1試合の中身（種類ごと）。主人公の打席で止まるのは interactive のときだけ */
function* gameGen(G, interactive, live, cfg) {
  const ws = G.ws;
  const p = heroOf(G), L = G.L, rng = G.rng;
  const pitcher = p.role === "p";
  if (p.twoWay) ensureTwoWayStats(p);
  const line = pitcher ? blankPitchLine() : blankLine();
  const subLine = p.twoWay ? (pitcher ? blankLine() : blankPitchLine()) : null;
  const batLine = pitcher ? subLine : line;
  const pitLine = pitcher ? line : subLine;
  const isIntl = !!ws.intl;
  const hookLines = p.twoWay ? { bat: batLine, pitch: pitLine } : line;
  const hooks = heroHooks(G, hookLines, cfg, live, interactive, { intl: isIntl });
  const quiet = heroHooks(G, hookLines, cfg, null, false, { intl: isIntl }); // 二軍・まとめて進める試合用
  const kind = ws.plan.info.games;
  let out = null;
  const batS = batStatsOf(p, "s"), batFs = batStatsOf(p, "fs"), batPs = batStatsOf(p, "ps");
  const before = {
    s: batS ? batS.g : 0,
    fs: batFs ? batFs.g : 0,
    ps: batPs ? batPs.g : 0,
    se: batS ? batS.e : 0,
    fe: batFs ? batFs.e : 0,
    ssb: batS ? batS.sb : 0,
    fsb: batFs ? batFs.sb : 0,
  };

  if (isIntl) {
    const intl = ws.intl;
    if (intl.heroSelected) {
      const g = yield* playIntlSingleGameIter(G, intl, { hooks, month: ws.plan.info.month, heroLine: line }, cfg);
      if (pitcher && g && g.res) tallyDecision(p, line, g.res);
      if (intl.done) ws.gamesLeft = 1;
      else if (ws.gamesLeft <= 1) ws.gamesLeft = 2;
      out = { kind: "intl", level: "intl", picked: true, stage: g.stage, stageLabel: g.stageLabel, opp: g.opp, result: g.record, done: intl.done };
    } else {
      while (!intl.done) {
        yield* playIntlSingleGameIter(G, intl, { hooks: null, month: ws.plan.info.month }, cfg);
      }
      ws.gamesLeft = 1;
      out = { kind: "intl", level: "intl", picked: false, result: null, games: intl.games.map((x) => ({ ...x })), done: true };
    }
  } else if (kind === "league" || kind === "interleague") {
    const farmResults = [];
    const results = yield* playDayIter(L, rng, {
      farm: [p.teamId],
      farmResults,
      sideFor: sideFor(G, cfg),
      hooksFor: (h, a, level) => ((h === p.teamId || a === p.teamId) && level === p.level ? (level === "active" ? hooks : quiet) : null),
    }, cfg);
    trackRivalStarts(G);
    ws.peakLoseStreak = Math.max(ws.peakLoseStreak || 0, L.teams[p.teamId]?.rec?.loseStreak || 0);
    const list = p.level === "farm" ? farmResults : results;
    const g = list.find((x) => x.home === p.teamId || x.away === p.teamId);
    if (pitLine && g) tallyDecision(p, pitLine, g.res);
    out = { kind, level: p.level, day: L.day - 1, result: g ? { home: g.home, away: g.away, ...summarize(g.res) } : null };
    if (p.level === "active") out.dayScores = results.map((x) => ({ home: x.home, away: x.away, hs: x.res.homeScore, as: x.res.awayScore }));
    if (L.day % 6 === 0) weeklyRosterMoves(L, cfg);
  } else if (kind === "exhibition") {
    // オープン戦：主人公の球団の一軍に主人公を加えて、ほかの球団と戦う（成績には数えない）
    const opp = (p.teamId + 1 + rng.int(0, cfg.teams.length - 2)) % cfg.teams.length;
    const mine = teamPlayers(L, p.teamId, "active").filter((x) => !x.injured && x !== p);
    if (!p.injured) mine.push(p);
    let heroSide = {};
    if (!p.injured) {
      if (pitcher) {
        heroSide = heroPitchSpec(p, "ex", cfg);
        if (p.twoWay && heroSide.heroPitch.mode !== "start" && canTwoWayBat(p, cfg)) {
          heroSide.force = { id: p.id, mode: "start", pos: twoWayBatPos(p, cfg) };
        }
      } else if (p.twoWay) {
        const twMode = twoWayPitchMode(p, cfg);
        if (twMode === "sp" && ws.pitchStarts === 0 && ws.gamesPlayed === 0) {
          p.life.curMode = "start";
          heroSide = { force: { id: p.id, mode: "start", pos: DH }, heroPitch: { p, mode: "start" } };
        } else if (twMode === "rp" && ws.pitchGames === 0) {
          p.life.curMode = "middle";
          heroSide = { force: { id: p.id, mode: "start" }, heroPitch: { p, mode: "middle" } };
        } else {
          heroSide = { force: { id: p.id, mode: "start" } };
        }
      } else {
        heroSide = { force: { id: p.id, mode: "start" } };
      }
    }
    const res = yield* gameIter(rng, { players: mine, teamId: p.teamId, rot: ws.gamesPlayed, ...heroSide },
      { players: teamPlayers(L, opp, "active").filter((x) => !x.injured), teamId: opp, rot: ws.gamesPlayed }, { stat: null, hooks, month: ws.plan.info.month }, cfg);
    if (pitLine && !pitcher && res) tallyDecision(p, pitLine, res);
    out = { kind, level: "ex", result: { home: p.teamId, away: opp, ...summarize(res) } };
  } else if (kind === "allStar") {
    const as = playAllStar(L, rng, { hooks: quiet }, cfg);
    const picked = as.rosters.some((r) => r.includes(p.id));
    out = { kind, level: "allStar", picked, result: null };
    if (picked) {
      markFeat(p, "allStar");
      ws.news.push({ type: "allStar", text: "オールスターに選ばれた！" });
    }
  } else if (kind === "postseason") {
    // 1週目：シーズンを締めて、日本シリーズの前まで。2週目：残り全部
    if (L.phase === "regular") {
      closeRegularSeason(L, cfg);
      ws.seasonClosed = true;
      // タイトル・MVP・新人王・ベストナイン・守備の名手賞
      const yearTitles = p.titles.filter((t) => t.year === L.year);
      for (const t of yearTitles) {
        ws.news.push({ type: "title", text: `${t.name}を獲得！` });
        addShard(p, cfg.expGrowth.titleShard.kind, cfg.expGrowth.titleShard.size); // フェーズ1：タイトル・表彰で栄光のかけら（大）
      }
      const nm = familyName(p.name);
      const nonMvp = yearTitles.find((t) => t.name && t.name !== "MVP");
      if (nonMvp) {
        addAlbum(p, {
          year: L.year,
          age: p.age,
          week: G.week,
          kind: "firstTitle",
          title: `${nm}、初のタイトル「${nonMvp.name}」`,
          text: `${L.year}年目のシーズンで${nonMvp.name}に輝き、球界に名を刻んだ。`,
        }, cfg);
      }
      if (yearTitles.some((t) => t.name === "MVP")) {
        addAlbum(p, {
          year: L.year,
          age: p.age,
          week: G.week,
          kind: "mvp",
          title: `${nm}、リーグMVPに輝く！`,
          text: `${L.year}年目の圧倒的な働きが認められ、最高の栄誉を手にした。`,
        }, cfg);
      }
      startPostseason(L, cfg);
    }
    const firstWeek = ws.plan.info.weekInPhase === 0;
    const games = [];
    while (!L.post.done && !(firstWeek && L.post.stage === "series")) {
      const b = { ...line };
      const b2 = subLine ? { ...subLine } : null;
      const g = playPostseasonGame(L, rng, {
        sideFor: sideFor(G, cfg),
        hooksFor: (h, a) => (h === p.teamId || a === p.teamId ? quiet : null),
      }, cfg);
      if (!g) break;
      if (g.home === p.teamId || g.away === p.teamId) {
        if (pitLine) tallyDecision(p, pitLine, g.res);
        // この試合の主人公の成績（週の合計からの差）
        const per = pitcher ? blankPitchLine() : blankLine();
        for (const k in per) per[k] = (line[k] || 0) - (b[k] || 0);
        const per2 = subLine ? (pitcher ? blankLine() : blankPitchLine()) : null;
        if (per2) for (const k in per2) per2[k] = (subLine[k] || 0) - (b2[k] || 0);
        games.push({ home: g.home, away: g.away, stage: g.series.stage, ...summarize(g.res), heroLine: per, ...(per2 ? { heroSubLine: per2 } : {}) });
      }
    }
    if (L.post.done && L.post.champion === p.teamId) {
      const ringNews = giveKeyItem(G, "championRing", { from: `${L.year}年日本一` }, cfg);
      if (ringNews) ws.news.push(ringNews);
      const teamNick = cfg.teams?.[p.teamId]?.nickname || "チーム";
      addAlbum(p, {
        year: L.year,
        age: p.age,
        week: G.week,
        kind: "japanChamp",
        title: `${teamNick}、悲願の日本一！`,
        text: `${L.year}年目の頂上決戦を制し、仲間と歓喜の瞬間を迎えた。`,
      }, cfg);
    }
    out = { kind, level: "post", games, result: null };
  }

  // 主人公が出た試合の数（疲れの計算）と、失策。投手は登板の数と、投げた打者の数で疲れる
  const batAppeared = batLine
    ? (batS ? batS.g - before.s : 0) + (batFs ? batFs.g - before.fs : 0) + (batPs ? batPs.g - before.ps : 0)
      + (isIntl || kind === "exhibition" || kind === "allStar" ? (batLine.pa > 0 ? 1 : 0) : 0)
    : 0;
  const pitAppeared = pitLine ? pitLine.g : 0;
  const appeared = p.twoWay ? Math.max(batAppeared, pitAppeared) : (pitcher ? pitAppeared : batAppeared);
  ws.gamesPlayed += appeared;
  ws.batGames += batAppeared;
  ws.pitchGames += pitAppeared;
  ws.pitchStarts += pitLine ? pitLine.gs : 0;
  if (pitLine && pitLine.g > 0) {
    ws.pitchFatigue += (pitLine.g * cfg.heroPitch.fatigue.perApp + (pitLine.bf || 0) * cfg.heroPitch.fatigue.perBF) * pitchFatigueMul(p, cfg);
  }
  if (pitLine) {
    p.life.curMode = null;
    delete pitLine.lastSerial;
    delete pitLine.bf;
    delete pitLine._counted;
  }
  if (batLine) {
    batLine.e = (batS ? batS.e - before.se : 0) + (batFs ? batFs.e - before.fe : 0);
    batLine.sb = (batS ? batS.sb - before.ssb : 0) + (batFs ? batFs.sb - before.fsb : 0);
    batLine.games = batAppeared;
  }
  if (pitLine) pitLine.games = pitAppeared;
  const lv = out.level === "active" ? "active" : out.level === "farm" ? "farm" : out.level === "ex" ? "ex" : out.level === "post" ? "post" : out.level === "intl" ? "intl" : "allStar";
  const P = ws.perf[lv];
  for (const k in P) P[k] += typeof line[k] === "number" ? line[k] : 0;
  if (ws.perf2 && subLine) {
    const P2 = ws.perf2[lv];
    for (const k in P2) P2[k] += typeof subLine[k] === "number" ? subLine[k] : 0;
  }
  // 新聞の材料（一軍の公式戦に出た日）
  const batFacts = batLine && out.level === "active" && batAppeared && out.result
    ? (() => {
        const r = out.result, won = (r.home === p.teamId) === (r.homeScore > r.awayScore) && !r.tie;
        const bs = batStatsOf(p, "s") || p.s, bc = batStatsOf(p, "c") || p.c;
        const walkoff = !!(r.walkoff && r.home === p.teamId && batLine.lastPA && batLine.lastPA.hero && batLine.lastPA.scored > 0);
        if (walkoff) markFeat(p, "walkoff");
        return {
          walkoff,
          walkoffHr: !!(r.walkoff && batLine.lastPA && batLine.lastPA.hero && batLine.lastPA.ev === "HR"),
          goAhead: won && batLine.leadBy === "hero",
          firstHit: batLine.h > 0 && (bc.h || 0) + bs.h - batLine.h === 0,
          firstHr: batLine.hr > 0 && (bc.hr || 0) + bs.hr - batLine.hr === 0,
          milestones: gloryForMilestones(p, milestonesCrossed(p, batLine)),
        };
      })()
    : null;
  // 投手の新聞の材料（一軍の公式戦で投げた日）
  const pitFacts = pitLine && out.level === "active" && pitLine.g && out.result
    ? pitchFacts(p, pitLine, out.result)
    : null;
  if (batFacts || pitFacts) {
    const mergedMs = [...(pitFacts?.milestones || []), ...(batFacts?.milestones || [])];
    out.facts = { ...(batFacts || {}), ...(pitFacts || {}), milestones: mergedMs };
  }
  if (batLine) {
    delete batLine.leadBy;
    delete batLine.lastPA;
  }
  out.heroLine = line;
  if (subLine) out.heroSubLine = subLine;
  if ((kind === "league" || kind === "interleague") && out.level === "active" && appeared > 0) {
    if (ws.anniversary && !ws.anniversary.played) {
      out.anniversary = { years: ws.anniversary.years, teamId: ws.anniversary.teamId };
      ws.anniversary.played = true;
    }
    const nm = familyName(p.name);
    addAlbum(p, {
      year: L.year,
      age: p.age,
      week: G.week,
      kind: "firstActive",
      title: `${nm}、一軍初出場！`,
      text: "憧れの一軍の舞台へ。プロとしての新たな戦いが始まった。",
    }, cfg);
  }
  if (out.facts || out.anniversary) {
    const gIss = gameIssue(G, out);
    if (gIss) out.issueId = gIss.id;
  }
  if (out.facts) {
    const nm = familyName(p.name);
    if (out.facts.firstHit) {
      const ballNews = giveKeyItem(G, "rookieBall", { from: "一軍初安打" }, cfg);
      if (ballNews) ws.news.push(ballNews);
      addAlbum(p, {
        year: L.year,
        age: p.age,
        week: G.week,
        kind: "firstHit",
        title: `${nm}、プロ初安打！`,
        text: "一軍の舞台で放った記念すべき第一歩の一打。",
      }, cfg);
    } else if (out.facts.firstWin || out.facts.firstSave) {
      const ballNews = giveKeyItem(G, "rookieBall", { from: out.facts.firstWin ? "一軍初勝利" : "一軍初セーブ" }, cfg);
      if (ballNews) ws.news.push(ballNews);
      if (out.facts.firstWin) {
        addAlbum(p, {
          year: L.year,
          age: p.age,
          week: G.week,
          kind: "firstWin",
          title: `${nm}、プロ初勝利！`,
          text: "マウンドでつかみ取った、生涯忘れられない初白星。",
        }, cfg);
      }
    }
    if (out.facts.firstHr) {
      addAlbum(p, {
        year: L.year,
        age: p.age,
        week: G.week,
        kind: "firstHr",
        title: `${nm}、プロ初本塁打！`,
        text: "スタンドへ飛び込んだ記念のアーチ。大歓声の中を駆け抜けた。",
      }, cfg);
    }
    if (out.facts.perfect || out.facts.noHitter) {
      const baseW = cfg?.album?.weights?.noHitter ?? 98;
      addAlbum(p, {
        year: L.year,
        age: p.age,
        week: G.week,
        kind: "noHitter",
        title: out.facts.perfect ? `${nm}、伝説の完全試合！` : `${nm}、ノーヒットノーラン達成！`,
        text: out.facts.perfect ? "一人の走者も許さない完璧な投球で球史に名を刻んだ。" : "相手打線を無安打に封じ込めた歴史的快投。",
        weight: out.facts.perfect ? baseW + 1 : baseW,
      }, cfg);
    }
    for (const ms of out.facts.milestones || []) {
      if (String(ms).startsWith("通算")) {
        addAlbum(p, {
          year: L.year,
          age: p.age,
          week: G.week,
          kind: "milestone",
          title: `${nm}、${ms}を達成！`,
          text: `日々の積み重ねが実り、${ms}という大きな節目に到達した。`,
          weight: milestoneWeight(ms, cfg),
        }, cfg);
      }
    }
  }
  ws.gamesLeft--;
  ws.games.push(out);
  return out;
}

/** 投手の主人公が投げた試合のできごと（新聞の見出し用）。連続無失点の回数もここで数える */
function pitchFacts(p, line, r) {
  const cg = (r.cg || []).includes(p.id) && line.gs > 0;
  const shutout = cg && line.r === 0;
  const noHitter = cg && line.h === 0;
  const perfect = cg && line.h === 0 && line.bb === 0 && line.r === 0;
  if (shutout) markFeat(p, "shutout");
  if (noHitter) markFeat(p, "noHitter");
  if (perfect) markFeat(p, "perfect");
  const life = p.life;
  const before = life.scoreless || 0;
  life.scoreless = line.r === 0 ? before + line.out : 0;
  const STREAK = [27, 60, 90, 120, 150]; // 9回・20回・30回・40回・50回
  const streakHit = line.r === 0 ? STREAK.filter((m) => before < m && life.scoreless >= m).pop() : null;
  const ps = pitStatsOf(p, "s") || p.s, pc = pitStatsOf(p, "c") || p.c;
  return {
    pitched: true,
    cg, shutout,
    noHitter,
    perfect,
    k10: line.so >= 10,
    firstWin: line.w > 0 && (pc.w || 0) + ps.w - line.w === 0,
    firstSave: line.sv > 0 && (pc.sv || 0) + ps.sv - line.sv === 0,
    streak: streakHit ? Math.floor(life.scoreless / 3) : 0,
    milestones: gloryForMilestones(p, pitchMilestonesCrossed(p, line)),
  };
}

/**
 * 週の終わり：疲れ・ケガ・体調、信頼度、起用の見直し。週を1つ進める（年の終わりならオフの処理も）
 * @returns 週のまとめ { rep, trust, status, news, yearEnd }
 */
export function finishWeek(G, cfg = CONFIG, opts = {}) {
  const ws = G.ws;
  if (!ws) throw new Error("週が始まっていない");
  // 途中の試合があれば最後まで進め、残りの試合はおまかせで
  if (ws.session) while (stepGame(G, null, cfg).type !== "end");
  while (ws.gamesLeft > 0) nextGame(G, {}, cfg);
  const p = heroOf(G), L = G.L, rng = G.rng;
  const info = ws.plan.info;
  const docExpired = expireDoctorOffer(p);
  const capExpired = expireCaptainOffer(G, cfg);
  const mcampExpired = expireMountainCampOffer(p);
  const encExpired = expireEncounterPending(p, cfg);
  const discExpired = opts.autoDisciple ? autoAnswerDiscipleOffer(G, cfg) : expireDiscipleOffer(G, cfg);
  expireTeamEventPending(p);
  ws.rep.pitchFatigue = ws.pitchFatigue || 0;
  ws.rep.batGames = ws.batGames || 0;
  ws.rep.pitchGames = ws.pitchGames || 0;
  ws.rep.pitchStarts = ws.pitchStarts || 0;
  ws.rep.year = L.year; // T-042：アンチエイジングのケガ倍率で使う
  ws.rep.seed = G.seed;
  // tickPhase3Week で weeksLeft が 0 になり消える前に、今週の試合結果をミッションへ加算する
  const labMissionRes = advanceLabMission(p, buildLabWeekStats(p, ws.perf, ws.perf2), cfg);
  const rep = finishHeroWeek(p, rng, ws.rep, ws.gamesPlayed, cfg);
  const recRes = weeklyHeroRecords(G, cfg, { seasonClosed: !!ws.seasonClosed });
  const interview = pickInterview(G, ws.games, cfg, { recordBreaks: recRes.broken });
  if (interview) rep.interview = interview;
  const trust = weeklyTrust(p, ws.perf, rep, info, cfg, L, ws.perf2);
  const pbPreNews = resolvePosBattleWeek(G, ws.perf, trust, rep, info, cfg);
  recordWeek(p, L, G.week, ws.perf, ws.perf2);
  const inSeason = info.games === "league" || info.games === "interleague";
  const status = reviewStatus(L, p, { week: G.week, info, perf: ws.perf, perf2: ws.perf2, inSeason }, cfg);
  const news = ws.news.slice();
  if (rep.healed && rep.healResult?.plan === "surgery") {
    const restoredText = Object.entries(rep.healResult.restored || {})
      .map(([k, v]) => `${abilityLabel(k, cfg)}+${Math.round(v * 10) / 10}`)
      .join("・");
    const parts = [restoredText ? `能力が回復（${restoredText}）` : null, rep.healResult.curedOldInjury ? "古傷も消えた！" : null].filter(Boolean);
    news.push({ type: "injury", text: `手術からのリハビリを終えて復帰！${parts.length ? `（${parts.join("・")}）` : ""}` });
  } else if (rep.healed && rep.healResult?.plan === "early") {
    news.push({ type: "injury", text: `痛みをおして復帰した（今後${cfg.injuryTreatment?.early?.riskWeeks ?? 8}週は再発に注意・調子ダウン）` });
  }
  news.push(...pbPreNews);
  news.push(...recRes.news);
  news.push(...docExpired, ...capExpired, ...mcampExpired, ...encExpired, ...discExpired);
  if (labMissionRes?.completed) {
    news.push({ type: "skill", text: `科学ラボの研究完了！極意特能「${labMissionRes.skillName}」を習得し、栄光のかけら（大）を獲得！` });
  }
  let intlSummaryData = null;
  if (ws.intl && !ws.intl.finalized) {
    const intlRes = finalizeIntlTournament(G, ws.intl, cfg);
    news.push(...intlRes.news);
    intlSummaryData = intlRes.summary;
  }
  if (status) news.push({ type: "status", text: status.reason, from: status.from, to: status.to });
  if (info.phase.id === "springCamp" && info.weekInPhase === (cfg.captain?.offerWeekInPhase ?? 0)) {
    news.push(...reviewSpringCampCaptains(G, cfg));
  }
  if (inSeason && ws.games.length > 0) {
    const capStreak = checkCaptainLoseStreak(G, cfg, ws.peakLoseStreak);
    if (capStreak.triggered) news.push(...capStreak.news);
  }
  news.push(...weeklyGoals(G, info, cfg)); // 監督からの課題（出す・判定する）
  news.push(...weeklyRivals(G, info, cfg)); // ライバル（対決の成果は覚醒の判定より前に）
  const ev = weeklyEvents(G, rep, ws.perf, info, rng, cfg);
  news.push(...ev.news);
  // 契約更改の時期（次の週から交渉できる）
  if (G.week === contractStartWeek(cfg) - 1) {
    const c = openContract(G, cfg);
    news.push({
      type: "contract",
      text: c.locked
        ? `複数年契約の継続確認（残り${c.multiYear.left}年・年俸 ${c.offer.toLocaleString("ja-JP")}万円）`
        : `契約更改の時期が来た（評価点 ${c.score}）`,
    });
  }

  news.push(...(rep.lifeNews || []));
  news.push(...weeklyFamily(G, rep, rng, cfg)); // 出会い・交際・子ども
  news.push(...weeklyScandal(G, rep, rng, cfg)); // のめりこみ・週刊誌
  news.push(...weeklyDilemma(G, info, cfg)); // 迷うできごと（損得が両方ある選択）
  news.push(...weeklyPosBattle(G, rep, Rng.fromSeed(`${G.seed}-pb-${L.year}-${G.week}`), cfg, { status, perf: ws.perf, trust, info }));
  // 自主トレの終わり（海外の施設・大物の教え）と、秋季キャンプの終わり（来年の自主トレ先を選べるように）
  if (info.phase.id === "selfTraining" && info.weekInPhase === info.phase.weeks - 1) news.push(...finishCamp(G, rng, cfg));
  const campCfg = cfg.life.camp;
  const campOpenWeek = campCfg.openPhase ? phaseWeek(campCfg.openPhase, campCfg.openWeekInPhase ?? -1, cfg) : campCfg.openWeek;
  if (G.week === campOpenWeek) news.push(...openCampChoice(G, cfg));
  // ファン：出た試合の数で増える
  let activeG = 0, farmG = 0;
  for (const g of ws.games) {
    const cnt = Math.max(g.heroLine?.games || 0, g.heroSubLine?.games || 0);
    if (g.level === "active" || g.level === "post") activeG += cnt;
    else if (g.level === "farm") farmG += cnt;
  }
  news.push(...weeklyFans(p, activeG, farmG, cfg));
  news.push(...weeklyFanGift(G, null, cfg, { year: L.year, week: G.week }));
  const legacyComment = G.legacy ? weeklyParentComment(G, ws.perf, ws.perf2, info, cfg) : null;
  if (legacyComment) news.push(legacyComment);
  const legacyEv = G.legacy ? checkLegacyNewsEvents(G, cfg) : { events: [], news: [] };
  if (legacyEv.news.length) news.push(...legacyEv.news);
  if (info.phase.id === "offseason" && info.weekInPhase === 0) {
    news.push(...checkTeamEventProspects(G, cfg));
  }
  const money = payMonth(G, info, cfg, news);
  const summary = { year: L.year, week: G.week, rep, perf: ws.perf, ...(ws.perf2 ? { perf2: ws.perf2 } : {}), games: ws.games, trust, status, news, money, awakening: ev.awakening, yearEnd: null, duels: ws.duels || [] };
  if (ws.anniversary) summary.paperAnniversary = ws.anniversary;
  if (legacyEv.events.length) summary.legacyEvents = legacyEv.events;
  if (recRes.events.length) summary.recordEvents = recRes.events;
  if (intlSummaryData) summary.intl = intlSummaryData;
  if (p.life.paperScandal) { summary.paperScandal = p.life.paperScandal; p.life.paperScandal = null; } // 週の途中で記事になった
  if (p.life.paperTrade) { summary.paperTrade = p.life.paperTrade; p.life.paperTrade = null; } // 週のあいだに移籍した
  if (p.life.paperPosBattle) { summary.paperPosBattle = p.life.paperPosBattle; p.life.paperPosBattle = null; }
  if (p.life.paperPosBattleVisit) { summary.paperPosBattleVisit = p.life.paperPosBattleVisit; p.life.paperPosBattleVisit = null; }
  const mgrChangesRes = (info.phase.id === "postseason" && info.weekInPhase === info.phase.weeks - 1 && L.post && L.post.done)
    ? runPostseasonManagerChanges(G, cfg)
    : { changes: [], news: [], heroChanged: false };
  if (mgrChangesRes.news.length) news.push(...mgrChangesRes.news);
  if (mgrChangesRes.changes.length && !mgrChangesRes.heroChanged) {
    managerChangeIssue(G, mgrChangesRes.changes, cfg);
  }
  summary.issue = weeklyIssue(G, summary).id;
  if (mgrChangesRes.changes.length && mgrChangesRes.heroChanged) {
    const mgrIss = managerChangeIssue(G, mgrChangesRes.changes, cfg);
    if (mgrIss) summary.issue = mgrIss.id;
  }
  if (interview) {
    interview.weeklyIssueId = summary.issue;
    if (opts.autoInterview) {
      const ivRes = autoAnswerInterview(G, interview, cfg);
      if (ivRes) {
        if (ivRes.trustDelta) {
          summary.trust.delta += ivRes.trustDelta;
          summary.trust.reasons.push({ text: "ヒーローインタビュー", value: ivRes.trustDelta });
        }
        for (const m of ivRes.fanMilestones || []) {
          news.push({ type: "fans", text: `ファンが${fansText(m)}を超えた！` });
        }
        news.push({ type: "interview", text: `ヒーローインタビュー（${interview.sceneLabel}）：${ivRes.summaryText}` });
        if (ivRes.charUnlocked) {
          news.push({ type: "interview", text: `お立ち台での受け答えから「${ivRes.charUnlocked.name}」のキャラが定着した！` });
        }
      }
    }
  }
  if (rep.injury) {
    news.push({ type: "injury", text: `ケガ（${rep.injury.name}・${rep.injury.weeks}週）` });
    if (opts.autoTreatment && pendingTreatment(p, cfg)) {
      const tr = applyTreatment(G, "rest", null, cfg);
      news.push(...tr.news);
    }
    const docRng = Rng.fromSeed(`${G.seed}-doc-offer-${L.year}-${G.week}-${p.life.injuries || 0}`);
    const docOffer = maybeOfferDoctor(p, docRng, cfg, { year: L.year, week: G.week });
    if (docOffer) {
      summary.doctorOffer = docOffer;
      news.push({ type: "doctor", text: `海外の最先端クリニックの医師から新しい治療の案内が届いた（費用 ${docOffer.cost.toLocaleString("ja-JP")}万円）` });
    }
  } else if (!p.life.injury) {
    const encRes = weeklyEncounters(G, info, null, cfg, { year: L.year, week: G.week });
    if (encRes.mountainCampOffer) summary.mountainCampOffer = encRes.mountainCampOffer;
    if (encRes.pending) summary.encounterPending = encRes.pending;
    if (encRes.news.length) news.push(...encRes.news);
    const teInv = rollTeamEvent(G, info, cfg);
    if (teInv) {
      if (opts.autoTeamEvent) {
        const teRes = autoAnswerTeamEvent(G, cfg);
        if (teRes?.news?.length) news.push(...teRes.news);
      } else {
        summary.teamEvent = teInv;
      }
    }
  }
  for (const e of rep.skillEvents || []) if (e.type !== "cue") news.push({ type: "skill", text: e.text });
  if (rep.taught) news.push({ type: "skill", text: rep.taught.text });
  if (rep.discipleTaught) news.push({ type: "disciple", discipleId: rep.discipleTaught.toId, text: rep.discipleTaught.text });
  news.push(...checkDiscipleGraduation(G, cfg));
  news.push(...checkDiscipleMilestones(G, cfg, { trust, week: G.week }));
  const discOfferRes = maybeOfferDisciple(G, info, cfg);
  if (discOfferRes) {
    if (opts.autoDisciple) {
      news.push(...autoAnswerDiscipleOffer(G, cfg));
    } else {
      summary.discipleOffer = discOfferRes.offer;
      news.push(...discOfferRes.news);
    }
  }
  const achRes = checkAchievements(G, cfg, { year: L.year, week: G.week });
  if (achRes.news.length) news.push(...achRes.news);
  if (achRes.unlocked.length) {
    summary.achievements = achRes.unlocked.map((x) => ({
      id: x.def.id,
      icon: x.def.icon,
      name: x.def.name,
      cat: x.def.cat,
      rewardText: x.reward?.label || "",
    }));
  }
  // できごとの記録（画面の「できごと」に出す）
  G.log = G.log || [];
  for (const n of news) G.log.push({ year: L.year, week: G.week, ...n });
  if (G.log.length > 300) G.log.splice(0, G.log.length - 300);
  G.ws = null;
  G.week++;
  if (G.week >= weeksPerYear(cfg)) {
    summary.yearEnd = yearEnd(G, cfg);
    for (const n of summary.yearEnd.news) G.log.push({ year: summary.yearEnd.year, week: weeksPerYear(cfg) - 1, ...n });
  }
  return summary;
}

/**
 * 月の変わり目のお金：この週で月が終わるなら、年俸の月割りが入り、寮費が出る。年のはじめの週には用具代
 * @returns その週のお金の動き [{ text, amount }]（なければ空）
 */
function payMonth(G, info, cfg, news = []) {
  const p = heroOf(G), life = p.life, M = cfg.money;
  const out = [];
  if (G.week === 0) out.push({ text: "用具代", amount: -M.equipmentPerYear });
  const last = G.week >= weeksPerYear(cfg) - 1;
  const nextMonth = last ? null : weekInfo(G.week + 1, cfg).month;
  if (last || nextMonth !== info.month) {
    out.push({ text: `${info.month}月の給料（年俸の12分の1）`, amount: Math.round((life.salary / 12) * 10) / 10 });
    out.push(...monthlyCosts(p, cfg)); // 寮費か家賃
    if (familyCost(p, cfg)) out.push({ text: "家族の生活費", amount: -familyCost(p, cfg) });
  }
  for (const x of out) life.money += x.amount;
  news.push(...checkRent(p, cfg)); // 家賃が払えなければ寮へ
  return out;
}

/** 年の終わり：主人公の年齢と衰え、リーグのオフ（成長・引退・新人）、次の年へ */
function yearEnd(G, cfg) {
  const p = heroOf(G), L = G.L;
  // 引退・戦力外の判定と、ポスティングの申し出（年齢を足す前の、このシーズンの年齢で）
  const seasonAge = p.age;
  const retire = retirementCheck(G, p.life.lastOverall ?? null, cfg);
  const posting = !retire && canAskPosting(G, cfg);
  p.life.lastOverall = overall(p);
  // オフで引退する選手もいるので、表彰は名前に直してから残す
  const nameOf = (id) => { const x = L.players[id]; return x ? { id, name: x.name, teamId: x.teamId } : { id, name: "?", teamId: null }; };
  const aw = L.awards;
  const out = {
    year: L.year,
    season: p.history[p.history.length - 1] || null,
    awards: aw ? {
      titles: aw.titles.map((t) => ({ ...t, ...nameOf(t.playerId) })),
      mvp: aw.mvp.map((t) => ({ ...t, ...nameOf(t.playerId) })),
      rookie: aw.rookie.map((t) => ({ ...t, ...nameOf(t.playerId) })),
      bestPitcher: (aw.bestPitcher || []).map((t) => ({ ...t, ...nameOf(t.playerId) })),
      bestNine: aw.bestNine.filter((t) => t.playerId === p.id),
      goldGlove: aw.goldGlove.filter((t) => t.playerId === p.id),
      champions: aw.champions,
    } : null,
    seriesWinner: L.post ? L.post.champion : null,
    heroTitles: p.titles.filter((t) => t.year === L.year).map((t) => t.name),
    standings: L.history[0] && L.history[0].year === L.year ? L.history[0].standings : null,
    news: [...closeContract(p), ...expireManagerInterview(G, cfg), ...expireMountainCampOffer(p), ...expireEncounterPending(p, cfg), ...expireDiscipleOffer(G, cfg), ...expireTeamEventPending(p), ...finishWinter(p, cfg), ...nextPitchRole(p, cfg)], // 契約更改の締めと、ウインターリーグの成果（衰えより先に）
    decline: heroYearEnd(p, G.rng, cfg, L.year),
    retire, seasonAge, posting,
  };
  if (retire && retire.type !== "offer") {
    retireNow(G, retire.reason, seasonAge);
    out.news.push({ type: retire.type === "forced" ? "retire" : "danger", text: retire.reason });
  }
  // 先輩を控えておく（オフに引退したら「最後の教え」）
  const m = p.life.mentor && L.players[p.life.mentor.id];
  const savedMentor = m ? { id: m.id, name: m.name, affinity: p.life.mentor.affinity, ab: { ...m.ab }, skills: { ...(m.skills || {}) }, rivalTeam: m.rivalTeam, face: { id: m.id, teamId: m.teamId, age: m.age, gender: m.gender, role: m.role, ...(m.look ? { look: m.look } : {}) } } : null;
  if (!G.retired && p.life.status === "ikusei" && L.year - p.joinedYear + 1 >= cfg.ikusei.releaseYears) {
    out.news.push({ type: "danger", text: "支配下登録されないまま3年目が終わった。戦力外の危機…" });
  }
  archiveSeason(G); // 新聞は節目の号だけ残す
  out.news.push(...rivalsYearEnd(G, cfg));
  out.leagueNews = offseason(L, G.rng, cfg); // 主人公の立場（一軍か二軍か）は次の年に持ち越す
  out.news.push(...checkDiscipleGraduation(G, cfg, { year: out.year }));
  if (savedMentor && !L.players[savedMentor.id]) {
    p.life.pastMentorIds = p.life.pastMentorIds || [];
    if (!p.life.pastMentorIds.includes(savedMentor.id)) p.life.pastMentorIds.push(savedMentor.id);
  }
  out.news.push(...rivalsAfterOff(G));
  syncPosBattleAfterOffseason(G, cfg);
  out.news.push(...lastLesson(G, savedMentor, G.rng, cfg));
  // ファンは1年の評価で増える。特注の道具はその年かぎり
  out.news.push(...yearEndFans(p, p.life.contract && p.life.contract.year === L.year ? p.life.contract.score : 0, cfg));
  yearEndLife(p);
  if (p.life.teamEvents) p.life.teamEvents.anniversaryActive = null;
  settleCamp(p, cfg); // 自主トレ先を決めていなければ地元で
  out.news.push(...socialAward(p, L.year, cfg));
  const yearAchRes = checkAchievements(G, cfg, { year: out.year, week: weeksPerYear(cfg) - 1 });
  if (yearAchRes.news.length) out.news.push(...yearAchRes.news);
  if (yearAchRes.unlocked.length) {
    out.achievements = yearAchRes.unlocked.map((x) => ({
      id: x.def.id,
      icon: x.def.icon,
      name: x.def.name,
      cat: x.def.cat,
      rewardText: x.reward?.label || "",
    }));
  }
  // 専属スタッフの来年の1年分（足りなければ契約が切れる）
  const st = renewStaff(p, cfg);
  out.news.push(...st.money.map((x) => ({ type: "money", text: `${x.text}を払った（${-x.amount}万円）` })), ...st.news);
  ensureMentor(G, cfg);
  // ウインターリーグ帰りは、春に疲れが残る
  if (p.life.winterTired) { p.life.fatigue = Math.max(p.life.fatigue, cfg.events.winter.carryFatigue); p.life.winterTired = false; }
  G.week = 0;
  return out;
}

/** 投手：来季の先発・中継ぎを決め直す（契約更改の希望もここで効く）。一軍の先発ローテ・勝ちパターン以上なら、変わったことを知らせる */
function nextPitchRole(p, cfg) {
  if (p.role !== "p") return [];
  const before = p.life.pitchRole || null;
  const role = decidePitchRole(p, cfg);
  p.life.pitchRole = role;
  if (!before || before === role || (p.life.status !== "starter" && p.life.status !== "core")) return [];
  const wished = p.life.roleWish === role;
  return [{ type: "status", text: `来季は${role === "sp" ? "先発" : "中継ぎ"}に${wished ? "（希望が通った）" : "配置転換"}` }];
}

/** 引退を勧められて、引退を選ぶ */
export function chooseRetire(G, reason, age) {
  return retireNow(G, reason, age);
}

export { expectedGain, expectedExp, matesCandidates, mateMatchForAction };

/** 1週間をまとめて進める（自動プレイ・テスト用） */
export function advanceWeek(G, choice, cfg = CONFIG, opts = {}) {
  startWeek(G, choice, cfg);
  return finishWeek(G, cfg, opts);
}
