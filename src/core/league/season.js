// リーグ全体：作成、1日ずつの試合、一軍と二軍の入れ替え、順位、タイトルと表彰、
// オールスター、ポストシーズン、オフ（成長・引退・新人）
import { CONFIG } from "../config.js";
import { createPlayer, growNpc, overall, battingRating, fieldingRating, pitchingRating, positionFit, OUTFIELD, OUTFIELD_ANY } from "./player.js";
import { blankBatting, blankPitching, addStats, avg, obp, ops, era, mainPosition, ensureTwoWayStats, batStatsOf, pitStatsOf } from "./stats.js";
import { makeSchedule, seasonDays } from "./schedule.js";
import { playGame, gameIter } from "./game.js";
import { monthForLeagueDay } from "../calendar.js";
import { DH } from "./lineup.js";
import { getActiveRoster, populateLeagueFromRoster } from "../roster.js";
import { initRecords, snapshotGamePlayers, updateGameStreaks, checkSeasonRecords } from "./records.js";
import { ensureManagers, ageManagers } from "./managers.js";

// ---------------------------------------------------------------- 作成

/** 新しいリーグを作る（1年目の開幕前） */
export function createLeague(rng, cfg = CONFIG, roster = undefined) {
  const pack = roster !== undefined ? roster : getActiveRoster();
  const L = {
    version: 1,
    year: 1,
    nextId: 1,
    players: {},
    teams: cfg.teams.map((t) => ({ id: t.id, league: t.league, players: [], rec: blankRecord(), farmRec: blankRecord(), rot: 0, farmRot: 0 })),
    day: 0,
    sched: null,
    phase: "regular",
    allStar: null,
    awards: null,
    post: null,
    history: [],
    retiredNotables: [],
    intlHistory: [],
    pitcherSkills: true, // 第2弾 N5：架空の投手も特殊能力を持つ
  };
  if (pack) {
    populateLeagueFromRoster(L, rng, pack, cfg);
    startSeason(L, cfg);
    initRecords(L, cfg);
    ensureManagers(L, cfg);
    return L;
  }
  const G = cfg.league.generate, R = cfg.league.roster;
  for (const T of L.teams) {
    const base = G.activeLevel + rng.gauss() * G.teamSpread;
    const add = (o, level) => {
      const p = createPlayer(L, rng, { ...o, teamId: T.id }, cfg);
      p.level = level;
      // 最初からいる選手は、年齢からプロ入りの年を逆算する（新人王の資格のため）
      p.joinedYear = L.year - Math.max(0, p.age - 18);
      T.players.push(p.id);
    };
    // 一軍のスタメン級（各守備位置1人）と控え5人
    for (const pos of cfg.positions) add({ role: "f", pos, age: rng.int(23, 34), level: base }, "active");
    for (const pos of ["捕手", "遊撃手", "二塁手", "中堅手", "三塁手"]) add({ role: "f", pos, age: rng.int(21, 33), level: base - G.benchDrop }, "active");
    // 二軍の野手：守備位置の内訳の残り
    const mix = { ...R.positionMix };
    for (const pos of cfg.positions) mix[pos]--;
    for (const pos of ["捕手", "遊撃手", "二塁手", "中堅手", "三塁手"]) mix[pos]--;
    for (const pos of cfg.positions) for (let i = 0; i < mix[pos]; i++) add({ role: "f", pos, age: rng.int(18, 27), level: G.farmLevel }, "farm");
    // 投手：一軍12人（上位7人は基準どおり）と二軍
    for (let i = 0; i < R.activePitchers; i++) add({ role: "p", age: rng.int(22, 34), level: base - (i >= 7 ? G.pitcherDrop : 0) }, "active");
    for (let i = R.activePitchers; i < R.orgPitchers; i++) add({ role: "p", age: rng.int(18, 27), level: G.farmLevel }, "farm");
  }
  startSeason(L, cfg);
  initRecords(L, cfg);
  ensureManagers(L, cfg);
  return L;
}

function blankRecord() {
  return { w: 0, l: 0, t: 0, rs: 0, ra: 0, loseStreak: 0 };
}

/** シーズンの初め：日程・成績・新人王の資格を整える */
function startSeason(L, cfg = CONFIG) {
  L.day = 0;
  L.sched = makeSchedule(cfg);
  L.phase = "regular";
  L.allStar = null;
  L.awards = null;
  L.post = null;
  const RK = cfg.league.rookie;
  for (const T of L.teams) {
    T.rec = blankRecord();
    T.farmRec = blankRecord();
    T.rot = 0;
    T.farmRot = 0;
  }
  for (const p of Object.values(L.players)) {
    const blank = p.role === "p" ? blankPitching : blankBatting;
    p.s = blank(); p.fs = blank(); p.ps = blank();
    if (p.twoWay) {
      const blank2 = p.role === "p" ? blankBatting : blankPitching;
      const st2 = ensureTwoWayStats(p);
      st2.s = blank2(); st2.fs = blank2(); st2.ps = blank2();
    }
    p.rookieEligible = L.year - p.joinedYear <= 5 && (p.c.pa || 0) <= RK.maxPrevPA && (p.c.out || 0) <= RK.maxPrevOuts;
  }
}

// ---------------------------------------------------------------- 参照

export function teamPlayers(L, teamId, level = null) {
  const T = L.teams[teamId];
  const out = [];
  for (const id of T.players) {
    const p = L.players[id];
    if (!level || p.level === level) out.push(p);
  }
  return out;
}

/** 試合に出られる選手（ケガ人などを除く） */
function available(L, teamId, level) {
  return teamPlayers(L, teamId, level).filter((p) => !p.injured);
}

export function isRegularSeasonOver(L, cfg = CONFIG) {
  return L.day >= seasonDays(cfg);
}

// ---------------------------------------------------------------- 1日

/**
 * 1日分の試合（一軍と二軍）を行う
 * @param {object} opts
 *   farm: false で二軍を省く。球団番号の配列なら、その球団がいる二軍の試合だけ行う
 *   hooksFor(homeId, awayId, level) → hooks（打席ごとの補正・記録・一時停止）
 *   sideFor(teamId, level) → { force, pinch }（主人公の起用）
 *   farmResults: 配列を渡すと二軍の結果もそこに入れる
 * @returns 一軍の試合結果 [{ home, away, res }]
 */
export function playDay(L, rng, opts = {}, cfg = CONFIG) {
  const it = playDayIter(L, rng, opts, cfg);
  let r = it.next();
  while (!r.done) r = it.next(undefined);
  return r.value;
}

/** playDay の、主人公の打席で止められる形（止まり方は game.js の gameIter と同じ） */
export function* playDayIter(L, rng, opts = {}, cfg = CONFIG) {
  if (isRegularSeasonOver(L, cfg)) return [];
  const results = [];
  const month = opts.month ?? monthForLeagueDay(L.day, cfg);
  const side = (teamId, level, rot, opp, players = null) => ({ players: players || available(L, teamId, level), rot, teamId, ...(opts.sideFor ? opts.sideFor(teamId, level, opp) : null) });
  for (const [h, a] of L.sched[L.day]) {
    const H = L.teams[h], A = L.teams[a];
    const hooks = opts.hooksFor ? opts.hooksFor(h, a, "active") : null;
    const hAct = available(L, h, "active"), aAct = available(L, a, "active");
    const snap = snapshotGamePlayers(hAct, aAct);
    const res = yield* gameIter(rng, side(h, "active", H.rot, a, hAct), side(a, "active", A.rot, h, aAct), { stat: "s", hooks, month }, cfg);
    updateGameStreaks(L, snap, cfg);
    H.rot++; A.rot++;
    record(H.rec, A.rec, res);
    results.push({ home: h, away: a, res });

    const farm = opts.farm === undefined ? true : opts.farm;
    if (farm === true || (Array.isArray(farm) && (farm.includes(h) || farm.includes(a)))) {
      const fh = opts.hooksFor ? opts.hooksFor(h, a, "farm") : null;
      const fr = yield* gameIter(rng, side(h, "farm", H.farmRot, a), side(a, "farm", A.farmRot, h), { stat: "fs", hooks: fh, month }, cfg);
      H.farmRot++; A.farmRot++;
      record(H.farmRec, A.farmRec, fr);
      if (opts.farmResults) opts.farmResults.push({ home: h, away: a, res: fr });
    }
  }
  L.day++;
  return results;
}

function record(hr, ar, res) {
  hr.rs += res.homeScore; hr.ra += res.awayScore;
  ar.rs += res.awayScore; ar.ra += res.homeScore;
  if (res.tie) { hr.t++; ar.t++; }
  else if (res.homeScore > res.awayScore) {
    hr.w++; ar.l++;
    hr.loseStreak = 0;
    ar.loseStreak = (ar.loseStreak || 0) + 1;
  } else {
    ar.w++; hr.l++;
    ar.loseStreak = 0;
    hr.loseStreak = (hr.loseStreak || 0) + 1;
  }
}

// ---------------------------------------------------------------- 一軍と二軍の入れ替え

const fielderValue = (p) => battingRating(p) + 0.3 * fieldingRating(p);
const pitcherValue = (p) => pitchingRating(p) + 0.1 * p.ab.stamina;

/** 毎週の入れ替え：二軍のいちばん良い選手が一軍のいちばん下を上回れば入れ替える（野手・投手1人ずつ） */
export function weeklyRosterMoves(L, cfg = CONFIG) {
  const moves = [];
  const margin = 2;
  for (const T of L.teams) {
    for (const role of ["f", "p"]) {
      const val = role === "f" ? fielderValue : pitcherValue;
      const all = teamPlayers(L, T.id).filter((p) => p.role === role && !p.hero && !p.injured);
      const act = all.filter((p) => p.level === "active");
      const farm = all.filter((p) => p.level === "farm");
      if (!farm.length || !act.length) continue;
      const up = farm.reduce((a, b) => (val(b) > val(a) ? b : a));
      const catchers = act.filter((p) => p.pos === "捕手").length;
      const downs = act.filter((p) => !(role === "f" && p.pos === "捕手" && up.pos !== "捕手" && catchers <= cfg.league.roster.minActiveCatchers));
      if (!downs.length) continue;
      const down = downs.reduce((a, b) => (val(b) < val(a) ? b : a));
      if (val(up) > val(down) + margin) {
        up.level = "active";
        down.level = "farm";
        moves.push({ teamId: T.id, up: up.id, down: down.id });
      }
    }
  }
  return moves;
}

/** 開幕前などに一軍を選び直す（野手は捕手2人以上） */
export function resetRosters(L, cfg = CONFIG) {
  const R = cfg.league.roster;
  for (const T of L.teams) {
    const ps = teamPlayers(L, T.id).filter((p) => !p.hero);
    const fs = ps.filter((p) => p.role === "f").sort((a, b) => fielderValue(b) - fielderValue(a));
    const pp = ps.filter((p) => p.role === "p").sort((a, b) => pitcherValue(b) - pitcherValue(a));
    // 二刀流の主人公も p.role（入団時の片方）だけで数えるため、野手・投手の両方に重複計上されず枠が壊れない
    const heroes = teamPlayers(L, T.id).filter((p) => p.hero && p.level === "active");
    const nf = R.activeFielders - heroes.filter((p) => p.role === "f").length;
    const np = R.activePitchers - heroes.filter((p) => p.role === "p").length;
    const cs = fs.filter((p) => p.pos === "捕手").slice(0, R.minActiveCatchers);
    const actF = new Set(cs);
    for (const p of fs) if (actF.size < nf) actF.add(p);
    const actP = new Set(pp.slice(0, np));
    for (const p of fs) p.level = actF.has(p) ? "active" : "farm";
    for (const p of pp) p.level = actP.has(p) ? "active" : "farm";
  }
}

// ---------------------------------------------------------------- 順位とランキング

/** リーグの順位。[{ teamId, rec, pct, gb }] */
export function standings(L, leagueId, recKey = "rec") {
  const t = L.teams
    .filter((T) => T.league === leagueId)
    .map((T) => {
      const r = T[recKey];
      return { teamId: T.id, rec: r, pct: r.w + r.l ? r.w / (r.w + r.l) : 0 };
    });
  t.sort((a, b) => b.pct - a.pct || b.rec.w - a.rec.w || (b.rec.rs - b.rec.ra) - (a.rec.rs - a.rec.ra));
  const top = t[0];
  for (const x of t) x.gb = (top.rec.w - x.rec.w + (x.rec.l - top.rec.l)) / 2;
  return t;
}

/** 部門ごとのランキングの定義 */
export const CATEGORIES = [
  { id: "avg", name: "打率", title: "首位打者", role: "f", value: (s) => avg(s), qualify: "pa" },
  { id: "hr", name: "本塁打", title: "本塁打王", role: "f", value: (s) => s.hr },
  { id: "rbi", name: "打点", title: "打点王", role: "f", value: (s) => s.rbi },
  { id: "h", name: "安打", title: "最多安打", role: "f", value: (s) => s.h },
  { id: "sb", name: "盗塁", title: "盗塁王", role: "f", value: (s) => s.sb },
  { id: "obp", name: "出塁率", title: "最高出塁率", role: "f", value: (s) => obp(s), qualify: "pa" },
  { id: "ops", name: "OPS", role: "f", value: (s) => ops(s), qualify: "pa" },
  { id: "era", name: "防御率", title: "最優秀防御率", role: "p", value: (s) => era(s), qualify: "out", lowerIsBetter: true },
  { id: "w", name: "勝利", title: "最多勝", role: "p", value: (s) => s.w },
  { id: "so", name: "奪三振", title: "最多奪三振", role: "p", value: (s) => s.so },
  { id: "sv", name: "セーブ", title: "最多セーブ", role: "p", value: (s) => s.sv, min: 1 },
  { id: "hld", name: "ホールド", title: "最多ホールド", role: "p", value: (s) => s.hld || 0, min: 1 }, // 第2弾 N5
  { id: "wpct", name: "勝率", title: "最高勝率", role: "p", value: (s) => (s.w + s.l ? s.w / (s.w + s.l) : 0), need: (s) => s.w >= 10 }, // 10勝以上
];

/** 規定打席・規定投球回（その時点のチームの試合数から） */
export function qualifying(L, cfg = CONFIG) {
  const g = Math.max(1, L.day);
  return { pa: Math.round(cfg.league.qualify.paPerGame * g), out: cfg.league.qualify.outsPerGame * g };
}

export function leagueMembers(L, leagueId) {
  const out = [];
  for (const T of L.teams) if (T.league === leagueId) for (const id of T.players) out.push(L.players[id]);
  return out;
}

/** 1つの部門の上位 n 人。[{ p, value }] */
export function leaders(L, leagueId, catId, n = 5, cfg = CONFIG) {
  const cat = CATEGORIES.find((c) => c.id === catId);
  const q = qualifying(L, cfg);
  const list = [];
  for (const p of leagueMembers(L, leagueId)) {
    const s = cat.role === "f" ? batStatsOf(p, "s") : pitStatsOf(p, "s");
    if (!s) continue;
    if (cat.qualify === "pa" && s.pa < q.pa) continue;
    if (cat.qualify === "out" && s.out < q.out) continue;
    const v = cat.value(s);
    if (cat.min && v < cat.min) continue;
    if (cat.need && !cat.need(s)) continue;
    if (!cat.qualify && !v) continue;
    list.push({ p, value: v });
  }
  list.sort((a, b) => (cat.lowerIsBetter ? a.value - b.value : b.value - a.value));
  return list.slice(0, n);
}

// ---------------------------------------------------------------- 表彰

function batValueScore(s) {
  return s.h + s.bb + s.hr * 3 + s.rbi * 0.6 + s.sb * 0.5 + s.d * 0.6 - s.e * 0.5;
}

function pitValueScore(s) {
  return s.w * 11 + s.sv * 4 + s.so * 0.5 + (s.out / 3) * 0.6 - s.er * 1.6;
}

/** 野手と投手の「活躍度」（MVP・ベストナインの判断に使う） */
export function valueScore(p) {
  if (p.twoWay) {
    const bs = batStatsOf(p, "s");
    const ps = pitStatsOf(p, "s");
    return (bs ? batValueScore(bs) : 0) + (ps ? pitValueScore(ps) : 0);
  }
  const s = p.s;
  if (p.role === "f") return batValueScore(s);
  return pitValueScore(s);
}

/** 先発投手の活躍度（最優秀投手賞） */
export function starterScore(s) {
  return s.w * 4 + (s.out / 3) * 0.3 + s.so * 0.15 - era(s) * 12;
}

function giveTitle(L, p, name) {
  p.titles.push({ year: L.year, name });
}

/** レギュラーシーズンの締め：タイトル・MVP・新人王・ベストナイン・守備の名手賞 */
export function closeRegularSeason(L, cfg = CONFIG) {
  const RK = cfg.league.rookie;
  const days = seasonDays(cfg);
  const awards = { year: L.year, titles: [], mvp: [], rookie: [], bestNine: [], goldGlove: [], bestPitcher: [], champions: [] };

  for (const lg of cfg.leagues) {
    const members = leagueMembers(L, lg.id);
    awards.champions.push(standings(L, lg.id)[0].teamId);

    for (const cat of CATEGORIES) {
      if (!cat.title) continue;
      const top = leaders(L, lg.id, cat.id, 2, cfg);
      if (!top.length) continue;
      // 同じ数字で並んだら両方に
      for (const x of top.filter((x) => x.value === top[0].value)) {
        awards.titles.push({ league: lg.id, title: cat.title, playerId: x.p.id, value: x.value });
        giveTitle(L, x.p, cat.title);
      }
    }

    const ranked = members.slice().sort((a, b) => valueScore(b) - valueScore(a));
    if (ranked[0]) { awards.mvp.push({ league: lg.id, playerId: ranked[0].id }); giveTitle(L, ranked[0], "MVP"); }

    const rk = ranked.find((p) => {
      if (!p.rookieEligible) return false;
      const bs = batStatsOf(p, "s"), ps = pitStatsOf(p, "s");
      return (bs && bs.pa >= RK.minPA) || (ps && (ps.out >= RK.minOuts || ps.sv >= RK.minSaves));
    });
    if (rk) { awards.rookie.push({ league: lg.id, playerId: rk.id }); giveTitle(L, rk, "新人王"); }

    // ベストナイン：守備位置（いちばん多く守った位置）ごとに活躍度がいちばんの選手。投手も1人
    const half = Math.floor(days / 2);
    for (const pos of [...cfg.positions, DH]) {
      const c = members.filter((p) => {
        const bs = batStatsOf(p, "s");
        return bs && mainPosition(bs) === pos && (bs.pos[pos] || 0) >= half * 0.6;
      });
      c.sort((a, b) => batValueScore(batStatsOf(b, "s")) - batValueScore(batStatsOf(a, "s")));
      if (c[0]) { awards.bestNine.push({ league: lg.id, pos, playerId: c[0].id }); giveTitle(L, c[0], `ベストナイン（${pos}）`); }
    }
    const pit = members
      .filter((p) => {
        const ps = pitStatsOf(p, "s");
        return p.role === "p" || (p.twoWay && ps && ps.g > 0);
      })
      .sort((a, b) => pitValueScore(pitStatsOf(b, "s")) - pitValueScore(pitStatsOf(a, "s")));
    if (pit[0]) { awards.bestNine.push({ league: lg.id, pos: "投手", playerId: pit[0].id }); giveTitle(L, pit[0], "ベストナイン（投手）"); }

    // 最優秀投手賞（第2弾 N5）：シーズンでいちばんの先発。規定投球回以上で、勝ち・防御率・投球回・奪三振から
    const q = qualifying(L, cfg);
    const sp = members
      .filter((p) => {
        const ps = pitStatsOf(p, "s");
        return ps && ps.gs >= 15 && ps.out >= q.out;
      })
      .sort((a, b) => starterScore(pitStatsOf(b, "s")) - starterScore(pitStatsOf(a, "s")));
    if (sp[0]) { awards.bestPitcher = awards.bestPitcher || []; awards.bestPitcher.push({ league: lg.id, playerId: sp[0].id }); giveTitle(L, sp[0], "最優秀投手賞"); }

    // 守備の名手賞：その位置を半分以上守った選手で、守備力が高く失策が少ない選手
    for (const pos of cfg.positions) {
      const c = members.filter((p) => {
        const bs = batStatsOf(p, "s");
        return bs && (bs.pos[pos] || 0) >= half;
      });
      const score = (p) => {
        const fitFrom = p.role === "p" && p.twoWay && p.subPos ? p.subPos : p.pos;
        const bs = batStatsOf(p, "s");
        return fieldingRating(p) * positionFit(fitFrom, pos, cfg) - bs.e * 0.4;
      };
      c.sort((a, b) => score(b) - score(a));
      if (c[0]) { awards.goldGlove.push({ league: lg.id, pos, playerId: c[0].id }); giveTitle(L, c[0], `守備の名手賞（${pos}）`); }
    }
  }

  // 一軍の成績を通算に足す
  for (const p of Object.values(L.players)) {
    const sub = p.twoWay ? ensureTwoWayStats(p) : null;
    const anyG = p.s.g > 0 || (sub && sub.s.g > 0);
    p.prevYear = L.year;
    p.prevScore = anyG ? Math.round(valueScore(p) * 10) / 10 : 0;
    if (p.s.g > 0) addStats(p.c, p.s);
    if (sub && sub.s.g > 0) addStats(sub.c, sub.s);
    if (anyG) p.years++;
    if (p.keepHistory) {
      p.history = p.history || [];
      p.history.push({
        year: L.year, teamId: p.teamId, age: p.age,
        s: structuredClone(p.s), fs: structuredClone(p.fs),
        ...(sub ? { s2: structuredClone(sub.s), fs2: structuredClone(sub.fs) } : {}),
      });
    }
  }

  checkSeasonRecords(L, cfg);
  L.awards = awards;
  L.phase = "post";
  return awards;
}

// ---------------------------------------------------------------- オールスター

/** 両リーグの選手を選ぶ。[リーグ0の選手, リーグ1の選手] */
export function selectAllStars(L, cfg = CONFIG) {
  const A = cfg.league.allStar;
  const q = qualifying(L, cfg);
  return cfg.leagues.map((lg) => {
    const m = leagueMembers(L, lg.id);
    const f = m
      .filter((p) => {
        const bs = batStatsOf(p, "s");
        return bs && bs.pa >= q.pa * 0.5;
      })
      .sort((a, b) => batValueScore(batStatsOf(b, "s")) - batValueScore(batStatsOf(a, "s")));
    const chosen = [];
    // 各守備位置から1人ずつ、残りは活躍度の順
    for (const pos of cfg.positions) {
      const x = f.find((p) => mainPosition(batStatsOf(p, "s")) === pos && !chosen.includes(p));
      if (x) chosen.push(x);
    }
    for (const p of f) if (chosen.length < A.fielders && !chosen.includes(p)) chosen.push(p);
    const pit = m
      .filter((p) => {
        const ps = pitStatsOf(p, "s");
        return !chosen.includes(p) && ps && ps.g > 0;
      })
      .sort((a, b) => pitValueScore(pitStatsOf(b, "s")) - pitValueScore(pitStatsOf(a, "s")))
      .slice(0, A.pitchers);
    return chosen.concat(pit);
  });
}

/** オールスター（成績には数えない） */
export function playAllStar(L, rng, opts = {}, cfg = CONFIG) {
  const rosters = selectAllStars(L, cfg);
  for (const r of rosters) for (const p of r) p.allStarCount = (p.allStarCount || 0) + 1;
  const games = [];
  const month = (cfg.calendar || []).find((c) => c.games === "allStar")?.month ?? null;
  for (let g = 0; g < cfg.league.allStar.games; g++) {
    const home = g % 2;
    const res = playGame(rng, { players: rosters[home], rot: g, allStar: home }, { players: rosters[1 - home], rot: g, allStar: 1 - home }, { stat: null, hooks: opts.hooks, month }, cfg);
    games.push({ home, res: summarize(res) });
  }
  L.allStar = { year: L.year, rosters: rosters.map((r) => r.map((p) => p.id)), games };
  return L.allStar;
}

/** 試合結果からセーブに残す分だけ取り出す */
export function summarize(res) {
  return {
    awayScore: res.awayScore, homeScore: res.homeScore, innings: res.innings, walkoff: res.walkoff,
    line: res.line, hits: res.hits, errors: res.errors, tie: res.tie,
    win: res.win && res.win.id, lose: res.lose && res.lose.id, save: res.save && res.save.id,
    cg: res.cg || [],
  };
}

// ---------------------------------------------------------------- ポストシーズン

function newSeries(stage, league, high, low, wins, adv = 0) {
  return { stage, league, high, low, need: wins, wins: [adv, 0], games: [], winner: null };
}

/** ポストシーズンの組み合わせを作る（レギュラーシーズン終了後） */
export function startPostseason(L, cfg = CONFIG) {
  const PS = cfg.league.postseason;
  const seeds = cfg.leagues.map((lg) => standings(L, lg.id).slice(0, 3).map((x) => x.teamId));
  L.post = {
    seeds,
    stage: "first",
    series: seeds.map((s, lg) => newSeries("first", lg, s[1], s[2], PS.firstStage.wins)),
    champion: null,
    done: false,
  };
  return L.post;
}

/** ポストシーズンを1試合進める。全部終わっていれば null */
export function playPostseasonGame(L, rng, opts = {}, cfg = CONFIG) {
  const P = L.post;
  if (!P || P.done) return null;
  const S = P.series.find((x) => x.stage === P.stage && x.winner === null);
  const n = S.games.length;
  // 日本シリーズは 2-3-2 で本拠地を入れ替える。それ以外は上位球団の本拠地
  const highHome = S.stage !== "series" || n < 2 || n >= 5;
  const h = highHome ? S.high : S.low, a = highHome ? S.low : S.high;
  const H = L.teams[h], A = L.teams[a];
  const hooks = opts.hooksFor ? opts.hooksFor(h, a, "post") : null;
  const sf = (t) => (opts.sideFor ? opts.sideFor(t, "active", t === h ? a : h) : null);
  const month = (cfg.calendar || []).find((c) => c.games === "postseason")?.month ?? null;
  const res = playGame(rng, { players: available(L, h, "active"), rot: H.rot, teamId: h, ...sf(h) }, { players: available(L, a, "active"), rot: A.rot, teamId: a, ...sf(a) }, { stat: "ps", hooks, month, postseason: true }, cfg);
  H.rot++; A.rot++;
  if (!res.tie) {
    const winTeam = res.homeScore > res.awayScore ? h : a;
    S.wins[winTeam === S.high ? 0 : 1]++;
  }
  S.games.push({ home: h, away: a, res: summarize(res) });

  // 決着：先に必要な勝ち数。引き分けが続いて試合数の上限に達したら、勝ち数の多い方（同じなら上位）
  if (S.wins[0] >= S.need) S.winner = S.high;
  else if (S.wins[1] >= S.need) S.winner = S.low;
  else if (S.games.length >= stageConfig(S.stage, cfg).maxGames) S.winner = S.wins[1] > S.wins[0] ? S.low : S.high;

  if (S.winner !== null && P.series.filter((x) => x.stage === P.stage).every((x) => x.winner !== null)) advanceStage(L, cfg);
  return { series: S, home: h, away: a, res };
}

function stageConfig(stage, cfg) {
  const PS = cfg.league.postseason;
  return stage === "first" ? PS.firstStage : stage === "final" ? PS.finalStage : PS.series;
}

function advanceStage(L, cfg) {
  const P = L.post, PS = cfg.league.postseason;
  if (P.stage === "first") {
    P.stage = "final";
    for (let lg = 0; lg < P.seeds.length; lg++) {
      const first = P.series.find((x) => x.stage === "first" && x.league === lg);
      P.series.push(newSeries("final", lg, P.seeds[lg][0], first.winner, PS.finalStage.wins, PS.finalStage.topSeedAdvantage));
    }
  } else if (P.stage === "final") {
    P.stage = "series";
    const champs = P.series.filter((x) => x.stage === "final").map((x) => x.winner);
    // 本拠地の先攻は年ごとにリーグを入れ替える
    const hi = L.year % 2 ? champs[0] : champs[1];
    const lo = hi === champs[0] ? champs[1] : champs[0];
    P.series.push(newSeries("series", null, hi, lo, PS.series.wins));
  } else {
    P.champion = P.series.find((x) => x.stage === "series").winner;
    P.done = true;
    L.history.unshift({
      year: L.year,
      champions: L.awards ? L.awards.champions : [],
      seriesWinner: P.champion,
      standings: cfg.leagues.map((lg) => standings(L, lg.id).map((x) => ({ teamId: x.teamId, w: x.rec.w, l: x.rec.l, t: x.rec.t }))),
    });
    if (L.history.length > 100) L.history.length = 100;
  }
}

export function playPostseason(L, rng, opts = {}, cfg = CONFIG) {
  if (!L.post) startPostseason(L, cfg);
  while (playPostseasonGame(L, rng, opts, cfg));
  return L.post;
}

// ---------------------------------------------------------------- オフ

/** オフ：年齢・成長・引退・新人の入団・一軍の選び直し・次の年の準備 */
export function offseason(L, rng, cfg = CONFIG) {
  const O = cfg.league.offseason;
  const news = [];
  for (const T of L.teams) {
    for (const p of teamPlayers(L, T.id)) {
      if (p.hero) continue; // 主人公の成長と引退は別の仕組み
      if (p.pitchRole) delete p.pitchRole; // 実在データの初年度起用は1年目で終え、2年目以降は監督の判断に戻す
      p.age++;
      growNpc(p, rng, cfg);
      const o = overall(p);
      let why = null;
      if (p.age >= O.maxAge) why = "引退";
      else if (p.age >= O.retireAge && rng.chance(O.retirePerYear * (p.age - O.retireAge + 1) * (o >= O.starOvr ? O.retireStarFactor : 1))) why = "引退";
      else if (o < O.weakOvr && p.age >= O.weakAge && !p.rivalKind && rng.chance(O.weakChance)) why = "戦力外"; // ライバルは戦力外にしない
      if (why) {
        removePlayer(L, p);
        if (why === "引退") {
          L.retiredAlumni = L.retiredAlumni || [];
          L.retiredAlumni.unshift({ id: p.id, year: L.year, name: p.name, teamId: T.id, age: p.age, role: p.role });
          if (L.retiredAlumni.length > 120) L.retiredAlumni.length = 120;
        }
        if (p.years >= 10 || p.titles.length) {
          L.retiredNotables.unshift({ id: p.id, year: L.year, name: p.name, teamId: T.id, age: p.age, years: p.years, why, titles: p.titles.length, c: p.c, role: p.role });
          if (L.retiredNotables.length > 100) L.retiredNotables.length = 100;
          news.push({ type: "retire", playerId: p.id, name: p.name, teamId: T.id, why });
        }
      }
    }
    draftRookies(L, rng, T, cfg);
  }
  L.year++;
  ageManagers(L);
  resetRosters(L, cfg);
  startSeason(L, cfg);
  return news;
}

function removePlayer(L, p) {
  const T = L.teams[p.teamId];
  T.players.splice(T.players.indexOf(p.id), 1);
  delete L.players[p.id];
  if (L.streaks) {
    delete L.streaks.hit?.[p.id];
    delete L.streaks.scoreless?.[p.id];
  }
}

/** 抜けた人数の分だけ新人を入れる。野手は足りない守備位置から */
function draftRookies(L, rng, T, cfg) {
  const R = cfg.league.roster, O = cfg.league.offseason;
  const ps = teamPlayers(L, T.id).filter((p) => !p.hero); // 主人公は枠の外
  let nf = ps.filter((p) => p.role === "f").length;
  let np = ps.length - nf;
  const count = {};
  const ofAny = cfg.outfieldPos || OUTFIELD_ANY;
  for (const p of ps) if (p.role === "f") {
    if (p.pos === ofAny) {
      for (const k of OUTFIELD) count[k] = (count[k] || 0) + 1 / OUTFIELD.length;
    } else {
      count[p.pos] = (count[p.pos] || 0) + 1;
    }
  }
  const roll = () => {
    const r = O.rookies[rng.weighted(O.rookies.map((x) => x[0]))];
    return { age: r[1], level: r[2], potRange: [r[3], r[4]] };
  };
  while (nf < R.orgFielders) {
    // 内訳に比べていちばん足りない守備位置
    let pos = cfg.positions[0], need = -Infinity;
    for (const k of cfg.positions) {
      const d = R.positionMix[k] - (count[k] || 0) + rng.next() * 0.5;
      if (d > need) { need = d; pos = k; }
    }
    const p = createPlayer(L, rng, { role: "f", pos, teamId: T.id, ...roll() }, cfg);
    p.level = "farm";
    T.players.push(p.id);
    count[pos] = (count[pos] || 0) + 1;
    nf++;
  }
  while (np < R.orgPitchers) {
    const p = createPlayer(L, rng, { role: "p", teamId: T.id, ...roll() }, cfg);
    p.level = "farm";
    T.players.push(p.id);
    np++;
  }
}

/** 1シーズンを最初から最後まで（シミュレーション用） */
export function playFullSeason(L, rng, opts = {}, cfg = CONFIG) {
  const days = seasonDays(cfg);
  const asDay = cfg.league.schedule.firstHalfDays + cfg.league.schedule.interleagueDays;
  while (L.day < days) {
    playDay(L, rng, opts, cfg);
    if (L.day % 6 === 0) weeklyRosterMoves(L, cfg);
    if (L.day === asDay && opts.allStar !== false) playAllStar(L, rng, {}, cfg);
  }
  closeRegularSeason(L, cfg);
  if (opts.postseason !== false) playPostseason(L, rng, {}, cfg);
}
