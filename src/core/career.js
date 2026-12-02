// 1人の選手生活の進行。画面から呼ぶのはここ。
// 1週間 = startWeek（行動・スロット） → nextGame を試合の数だけ → finishWeek（信頼度・起用の見直し・週を進める）
import { CONFIG, weeksPerYear } from "./config.js";
import { Rng } from "./rng.js";
import { weekInfo, leagueDaysForWeek } from "./calendar.js";
import {
  createLeague, playDay, weeklyRosterMoves, closeRegularSeason, startPostseason, playPostseasonGame,
  playAllStar, offseason, teamPlayers, summarize,
} from "./league/season.js";
import { playGame } from "./league/game.js";
import { createHero } from "./hero/create.js";
import { practiceWeek, finishHeroWeek, heroYearEnd } from "./hero/week.js";
import { initTrust, weeklyTrust, reviewStatus, recordWeek, blankLine, tallyPA } from "./hero/trust.js";

const EXHIBITION_GAMES = 4; // オープン戦の週の試合数

/**
 * 新しい選手生活を始める
 * @param {string} seed 乱数のシード
 * @param {object} heroOpts createHero に渡す { name, pos, hand, type, draftClass, age? }
 */
export function newCareer(seed, heroOpts, cfg = CONFIG) {
  const rng = Rng.fromSeed(seed);
  const L = createLeague(rng, cfg);
  const p = createHero(L, rng, heroOpts, cfg);
  initTrust(p, cfg);
  return { version: 1, seed: String(seed), rng, L, heroId: p.id, week: 0, ws: null, retired: false, log: [] };
}

export const heroOf = (G) => G.L.players[G.heroId];

// ---------------------------------------------------------------- 主人公の起用と記録

/** 主人公の球団の試合で、主人公をどう使うか */
function sideFor(G, cfg) {
  return (teamId, level) => {
    const p = heroOf(G);
    if (teamId !== p.teamId || p.injured) return null;
    const st = p.life.status;
    if (level === "farm") return p.level === "farm" ? { force: { id: p.id, mode: "start" } } : null;
    if (p.level !== "active") return null;
    if (st === "bench") return { force: { id: p.id, mode: "bench" }, pinch: { p, chance: cfg.bench.pinchChance, fromInning: cfg.bench.pinchFromInning } };
    if (st === "starter") return { force: { id: p.id, mode: "bottom", pos: p.life.playPos } };
    if (st === "core") return { force: { id: p.id, mode: "top", pos: p.life.playPos } };
    return null;
  };
}

/** 主人公の打席に体調の補正をかけ、結果を集計する hooks */
function heroHooks(G, line, cfg) {
  const p = heroOf(G);
  return {
    beforePA(ctx) {
      if (ctx.batter !== p) return;
      const eff = cfg.condition.abilityEffect[p.life.condition];
      ctx.mod.contact += eff;
      ctx.mod.power += eff;
      ctx.mod.speed += eff;
    },
    afterPA(ctx, r) {
      if (ctx.batter !== p) return;
      const diffBefore = Math.abs(ctx.score[0] - ctx.score[1]);
      tallyPA(line, r.ev, r.scored, ctx.inning >= 7 && diffBefore <= 2);
      if (line.onPA) line.onPA(ctx, r);
    },
  };
}

function newPerf() {
  return { active: blankLine(), farm: blankLine(), ex: blankLine(), post: blankLine(), allStar: blankLine() };
}

// ---------------------------------------------------------------- 週の流れ

/** 今週の中身（試合の種類と数） */
export function weekPlan(G, cfg = CONFIG) {
  const info = weekInfo(G.week, cfg);
  const p = heroOf(G);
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
 * 週の始め：行動を選んで練習する（スロットを回す）
 * @param choice { action, extra, target }
 */
export function startWeek(G, choice, cfg = CONFIG) {
  if (G.ws) throw new Error("前の週が終わっていない");
  const p = heroOf(G);
  const rep = practiceWeek(p, G.rng, { week: G.week, ...choice }, cfg);
  const plan = weekPlan(G, cfg);
  const days = plan.info.games === "league" || plan.info.games === "interleague" ? leagueDaysForWeek(G.week, cfg) : null;
  G.ws = { rep, perf: newPerf(), plan, days, gamesLeft: plan.games, gamesPlayed: 0, games: [], news: [] };
  return rep;
}

/**
 * 今週の試合を1つ進める。試合がもうなければ null
 * @returns { kind, level, heroLine（この試合の主人公の成績）, result（主人公の球団の試合。出ていなければ null） }
 */
export function nextGame(G, opts = {}, cfg = CONFIG) {
  const ws = G.ws;
  if (!ws || ws.gamesLeft <= 0) return null;
  const p = heroOf(G), L = G.L, rng = G.rng;
  const line = blankLine();
  if (opts.onPA) line.onPA = opts.onPA; // 実況用（M5）
  const hooks = heroHooks(G, line, cfg);
  const kind = ws.plan.info.games;
  let out = null;
  const before = { s: p.s.g, fs: p.fs.g, ps: p.ps.g, se: p.s.e, fe: p.fs.e };

  if (kind === "league" || kind === "interleague") {
    const farmResults = [];
    const results = playDay(L, rng, {
      farm: [p.teamId],
      farmResults,
      sideFor: sideFor(G, cfg),
      hooksFor: (h, a, level) => ((h === p.teamId || a === p.teamId) && level === p.level ? hooks : null),
    }, cfg);
    const list = p.level === "farm" ? farmResults : results;
    const g = list.find((x) => x.home === p.teamId || x.away === p.teamId);
    out = { kind, level: p.level, day: L.day - 1, result: g ? { home: g.home, away: g.away, ...summarize(g.res) } : null };
    if (L.day % 6 === 0) weeklyRosterMoves(L, cfg);
  } else if (kind === "exhibition") {
    // オープン戦：主人公の球団の一軍に主人公を加えて、ほかの球団と戦う（成績には数えない）
    const opp = (p.teamId + 1 + rng.int(0, cfg.teams.length - 2)) % cfg.teams.length;
    const mine = teamPlayers(L, p.teamId, "active").filter((x) => !x.injured && x !== p);
    if (!p.injured) mine.push(p);
    const res = playGame(rng, { players: mine, teamId: p.teamId, rot: ws.gamesPlayed, force: p.injured ? null : { id: p.id, mode: "start" } },
      { players: teamPlayers(L, opp, "active").filter((x) => !x.injured), teamId: opp, rot: ws.gamesPlayed }, { stat: null, hooks }, cfg);
    out = { kind, level: "ex", result: { home: p.teamId, away: opp, ...summarize(res) } };
  } else if (kind === "allStar") {
    const as = playAllStar(L, rng, { hooks }, cfg);
    const picked = as.rosters.some((r) => r.includes(p.id));
    out = { kind, level: "allStar", picked, result: null };
    if (picked) G.ws.news.push({ type: "allStar", text: "オールスターに選ばれた！" });
  } else if (kind === "postseason") {
    // 1週目：シーズンを締めて、日本シリーズの前まで。2週目：残り全部
    if (L.phase === "regular") {
      closeRegularSeason(L, cfg);
      // タイトル・MVP・新人王・ベストナイン・守備の名手賞
      for (const t of p.titles) if (t.year === L.year) G.ws.news.push({ type: "title", text: `${t.name}を獲得！` });
      startPostseason(L, cfg);
    }
    const firstWeek = ws.plan.info.weekInPhase === 0;
    const games = [];
    while (!L.post.done && !(firstWeek && L.post.stage === "series")) {
      const b = { ...line };
      const g = playPostseasonGame(L, rng, {
        sideFor: sideFor(G, cfg),
        hooksFor: (h, a) => (h === p.teamId || a === p.teamId ? hooks : null),
      }, cfg);
      if (!g) break;
      if (g.home === p.teamId || g.away === p.teamId) {
        // この試合の主人公の成績（週の合計からの差）
        const per = blankLine();
        for (const k in per) per[k] = (line[k] || 0) - (b[k] || 0);
        games.push({ home: g.home, away: g.away, stage: g.series.stage, ...summarize(g.res), heroLine: per });
      }
    }
    out = { kind, level: "post", games, result: null };
  }

  // 主人公が出た試合の数（疲れの計算）と、失策
  const appeared = (p.s.g - before.s) + (p.fs.g - before.fs) + (p.ps.g - before.ps) + (kind === "exhibition" || kind === "allStar" ? (line.pa > 0 ? 1 : 0) : 0);
  ws.gamesPlayed += appeared;
  line.e = (p.s.e - before.se) + (p.fs.e - before.fe);
  line.games = appeared;
  const lv = out.level === "active" ? "active" : out.level === "farm" ? "farm" : out.level === "ex" ? "ex" : out.level === "post" ? "post" : "allStar";
  const P = ws.perf[lv];
  for (const k in P) P[k] += line[k] || 0;
  delete line.onPA;
  out.heroLine = line;
  ws.gamesLeft--;
  ws.games.push(out);
  return out;
}

/**
 * 週の終わり：疲れ・ケガ・体調、信頼度、起用の見直し。週を1つ進める（年の終わりならオフの処理も）
 * @returns 週のまとめ { rep, trust, status, news, yearEnd }
 */
export function finishWeek(G, cfg = CONFIG) {
  const ws = G.ws;
  if (!ws) throw new Error("週が始まっていない");
  while (ws.gamesLeft > 0) nextGame(G, {}, cfg);
  const p = heroOf(G), L = G.L, rng = G.rng;
  const info = ws.plan.info;
  const rep = finishHeroWeek(p, rng, ws.rep, ws.gamesPlayed, cfg);
  const trust = weeklyTrust(p, ws.perf, rep, info, cfg, L);
  recordWeek(p, L, G.week, ws.perf);
  const inSeason = info.games === "league" || info.games === "interleague";
  const status = reviewStatus(L, p, { week: G.week, info, perf: ws.perf, inSeason }, cfg);
  const news = ws.news.slice();
  if (status) news.push({ type: "status", text: status.reason, from: status.from, to: status.to });

  const summary = { year: L.year, week: G.week, rep, perf: ws.perf, games: ws.games, trust, status, news, yearEnd: null };
  if (rep.injury) news.push({ type: "injury", text: `ケガ（${rep.injury.name}・${rep.injury.weeks}週）` });
  // できごとの記録（画面の「できごと」に出す）
  G.log = G.log || [];
  for (const n of news) G.log.push({ year: L.year, week: G.week, ...n });
  if (G.log.length > 300) G.log.splice(0, G.log.length - 300);
  G.ws = null;
  G.week++;
  if (G.week >= weeksPerYear(cfg)) {
    summary.yearEnd = yearEnd(G, cfg);
    for (const n of summary.yearEnd.news) G.log.push({ year: summary.yearEnd.year, week: 40, ...n });
  }
  return summary;
}

/** 年の終わり：主人公の年齢と衰え、リーグのオフ（成長・引退・新人）、次の年へ */
function yearEnd(G, cfg) {
  const p = heroOf(G), L = G.L;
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
      bestNine: aw.bestNine.filter((t) => t.playerId === p.id),
      goldGlove: aw.goldGlove.filter((t) => t.playerId === p.id),
      champions: aw.champions,
    } : null,
    seriesWinner: L.post ? L.post.champion : null,
    heroTitles: p.titles.filter((t) => t.year === L.year).map((t) => t.name),
    standings: L.history[0] && L.history[0].year === L.year ? L.history[0].standings : null,
    decline: heroYearEnd(p, G.rng, cfg),
    news: [],
  };
  if (p.life.status === "ikusei" && L.year - p.joinedYear + 1 >= cfg.ikusei.releaseYears) {
    out.news.push({ type: "danger", text: "支配下登録されないまま3年目が終わった。戦力外の危機…" });
  }
  out.leagueNews = offseason(L, G.rng, cfg); // 主人公の立場（一軍か二軍か）は次の年に持ち越す
  G.week = 0;
  return out;
}

/** 1週間をまとめて進める（自動プレイ・テスト用） */
export function advanceWeek(G, choice, cfg = CONFIG) {
  startWeek(G, choice, cfg);
  return finishWeek(G, cfg);
}
