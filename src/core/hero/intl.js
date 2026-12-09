// 日本代表と国際大会（T-032）。DOM は使わない
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { weekInfo } from "../calendar.js";
import { clamp, overall, abilityKeys, battingRating, fieldingRating, pitchingRating, OUTFIELD, OUTFIELD_ANY } from "../league/player.js";
import { blankBatting, blankPitching, avg, ops, era } from "../league/stats.js";
import { rollNpcSkills, rollNpcTendencies } from "../league/skills.js";
import { ensurePitches } from "../league/pitches.js";
import { summarize, valueScore } from "../league/season.js";
import { gameIter } from "../league/game.js";
import { blankLine, blankPitchLine, decidePitchRole } from "./trust.js";
import { addFans } from "./life.js";
import { giveKeyItem } from "./items.js";
import { addAlbum } from "./album.js";
import { familyName } from "../names.js";

const PLACEMENT_LABELS = {
  champion: "優勝",
  runnerUp: "準優勝",
  semi: "ベスト4",
  group: "予選敗退",
};

const KANJI_OR_HIRA_RE = /[\u3040-\u309F\u4E00-\u9FFF\u3400-\u4DBF々]/;
const FOREIGN_NAME_RE = /^[ァ-ヴー・･A-Za-zＡ-Ｚａ-ｚ.\-－\s]+$/;

/** その年が国際大会の開催年か（2年目、以後4年ごと） */
export function isIntlYear(year, cfg = CONFIG) {
  const I = cfg.intl;
  if (!I || !Number.isFinite(year)) return false;
  return year >= I.firstYear && (year - I.firstYear) % I.interval === 0;
}

/** その年・その週が国際大会の週か（3月・オープン戦第2週） */
export function isIntlWeek(year, week, cfg = CONFIG) {
  const I = cfg.intl;
  if (!I || !isIntlYear(year, cfg) || !Number.isFinite(week)) return false;
  try {
    const info = weekInfo(week, cfg);
    return info.phase.id === I.phaseId && info.weekInPhase === I.weekInPhase;
  } catch {
    return false;
  }
}

/** 大会参加チーム（日本・架空の国）を id で引く */
export function intlTeamById(id, cfg = CONFIG) {
  const I = cfg.intl;
  if (!I || typeof id !== "string") return null;
  if (I.japan && I.japan.id === id) return I.japan;
  return (I.nations || []).find((n) => n.id === id) || null;
}

/** 描画用の全参加チーム辞書 { [id]: teamObj } */
export function intlTeamsMap(cfg = CONFIG) {
  const I = cfg.intl || {};
  const map = {};
  if (I.japan) map[I.japan.id] = I.japan;
  for (const n of I.nations || []) map[n.id] = n;
  return map;
}

export function intlPlacementLabel(placement) {
  return PLACEMENT_LABELS[placement] || "出場";
}

export function intlStageLabel(stage, gameNo = 1) {
  if (stage === "group") return `予選第${gameNo}戦`;
  if (stage === "semi") return "準決勝";
  if (stage === "final") return "決勝";
  return "国際大会";
}

/**
 * 外国人選手かどうかの判定。
 * 1) 明示の foreign フラグ / JP 以外の国籍
 * 2) 主人公は明示指定がなければ対象外（日本人扱い）
 * 3) 名前に漢字・ひらがなが含まれず、カタカナ・英字のみなら外国人選手とみなす
 */
export function isForeignPlayer(p) {
  if (!p) return false;
  if (p.foreign === true) return true;
  if (typeof p.nationality === "string" && p.nationality && p.nationality !== "JP") return true;
  if (p.hero) return false;
  const name = String(p.name || "").trim();
  if (!name) return false;
  if (KANJI_OR_HIRA_RE.test(name)) return false;
  return FOREIGN_NAME_RE.test(name);
}

/** 前年の成績・タイトル・能力から日本代表選出スコアを計算する */
export function intlSelectionScore(L, p, cfg = CONFIG) {
  const S = cfg.intl.select;
  const prevYear = L.year - 1;
  const baseAbil = p.role === "p"
    ? pitchingRating(p) + 0.1 * (p.ab.stamina || 0)
    : battingRating(p) + 0.3 * fieldingRating(p);
  let score = baseAbil * S.abilityWeight;

  let prevStat = 0;
  if (p.prevYear === prevYear && Number.isFinite(p.prevScore)) {
    prevStat = p.prevScore;
  } else if (Array.isArray(p.history)) {
    const h = p.history.find((x) => x.year === prevYear);
    if (h && h.s) prevStat = h.s.g > 0 ? valueScore({ role: p.role, s: h.s }) : 0;
  }
  score += Math.max(0, prevStat) * S.prevStatWeight;

  for (const t of p.titles || []) {
    if (t.year !== prevYear) continue;
    if (t.name === "MVP") score += S.mvpBonus;
    else if (t.name === "最優秀投手賞" || t.name.startsWith("ベストナイン") || t.name.startsWith("守備の名手賞")) score += S.bestNineBonus;
    else if (t.name !== "社会貢献賞") score += S.titleBonus;
  }

  if (p.level === "active") score += S.activeBonus;
  if (p.ikusei || p.life?.status === "ikusei") score += S.ikuseiPenalty;
  return Math.round(score * 10) / 10;
}

function posMatches(p, targetPos, cfg = CONFIG) {
  if (p.pos === targetPos) return true;
  const ofAny = cfg.outfieldPos || OUTFIELD_ANY;
  return p.pos === ofAny && OUTFIELD.includes(targetPos);
}

/** 28人の日本代表（投手13・野手15、外国人除外・ケガ人除外）を確定順で選ぶ */
export function selectJapanRoster(L, cfg = CONFIG) {
  const R = cfg.intl.roster;
  const candidates = Object.values(L.players || {})
    .filter((p) => p && p.teamId != null && !isForeignPlayer(p) && !p.injured && !(p.life && p.life.injury));

  const scored = candidates.map((p) => ({ p, score: intlSelectionScore(L, p, cfg) }));
  scored.sort((a, b) => b.score - a.score || a.p.id - b.p.id);
  const scores = Object.fromEntries(scored.map((x) => [x.p.id, x.score]));

  const pitcherPool = scored.filter((x) => x.p.role === "p").map((x) => x.p);
  const fielderPool = scored.filter((x) => x.p.role === "f").map((x) => x.p);

  const pitchers = pitcherPool.slice(0, R.pitchers);
  const fielders = [];
  const pickedIds = new Set(pitchers.map((p) => p.id));

  // 捕手を最低人数確保
  for (const p of fielderPool) {
    if (fielders.filter((x) => x.pos === "捕手").length >= R.minCatchers) break;
    if (p.pos === "捕手" && !pickedIds.has(p.id)) {
      fielders.push(p);
      pickedIds.add(p.id);
    }
  }
  // 全守備位置から最低1人ずつ確保
  for (const pos of cfg.positions || []) {
    if (fielders.length >= R.fielders) break;
    const countAtPos = fielders.filter((x) => posMatches(x, pos, cfg)).length;
    if (countAtPos >= R.minPerPos) continue;
    const cand = fielderPool.find((p) => !pickedIds.has(p.id) && posMatches(p, pos, cfg));
    if (cand) {
      fielders.push(cand);
      pickedIds.add(cand.id);
    }
  }
  // 残りの野手枠をスコア上位から埋める
  for (const p of fielderPool) {
    if (fielders.length >= R.fielders) break;
    if (!pickedIds.has(p.id)) {
      fielders.push(p);
      pickedIds.add(p.id);
    }
  }

  const players = [...fielders, ...pitchers];
  // 合計人数に足りない場合のみ追加補充
  for (const x of scored) {
    if (players.length >= R.total) break;
    if (!pickedIds.has(x.p.id)) {
      players.push(x.p);
      pickedIds.add(x.p.id);
    }
  }

  return {
    players,
    ids: players.map((p) => p.id),
    pitchers,
    fielders,
    scores,
  };
}

/** ホーム画面用の選出プレビュー（乱数非消費） */
export function previewIntlSelection(L, hero, cfg = CONFIG) {
  const roster = selectJapanRoster(L, cfg);
  const heroSelected = Boolean(hero && !hero.injured && !(hero.life && hero.life.injury) && roster.ids.includes(hero.id));
  return { ...roster, heroSelected };
}

function leagueAverageOverall(L) {
  const act = Object.values(L.players || {}).filter((p) => p && p.level === "active");
  if (!act.length) return 65;
  return act.reduce((s, p) => s + overall(p), 0) / act.length;
}

function makeTempPlayer(rng, opts, cfg) {
  const g = cfg.league.generate;
  const role = opts.role;
  const pos = role === "p" ? "投手" : opts.pos;
  const keys = abilityKeys(role, cfg);
  const good = rng.int(0, keys.length - 1);
  const ab = {};
  keys.forEach((k, i) => {
    let v = opts.level + rng.gauss() * (g.abilitySd * 0.75);
    if (i === good) v += g.goodBonus;
    if (role === "f") v += (cfg.league.positionProfile[pos] || {})[k] || 0;
    ab[k] = Math.round(clamp(v, 35, 96));
  });
  if (role === "p" && ab.stamina < 40) ab.stamina = 40 + rng.int(0, 12);
  const pot = { ...ab };
  const throwsLeft = rng.chance(role === "p" ? 0.3 : 0.2);
  const bats = throwsLeft ? (rng.chance(0.8) ? "L" : "R") : rng.chance(0.32) ? "L" : rng.chance(0.08) ? "S" : "R";

  const p = {
    id: opts.id,
    name: opts.name,
    gender: "male",
    foreign: true,
    role,
    pos,
    throws: throwsLeft ? "L" : "R",
    bats,
    age: rng.int(22, 33),
    ab,
    pot,
    gtype: "normal",
    teamId: opts.teamId,
    level: "active",
    s: role === "p" ? blankPitching() : blankBatting(),
    fs: role === "p" ? blankPitching() : blankBatting(),
    ps: role === "p" ? blankPitching() : blankBatting(),
    c: role === "p" ? blankPitching() : blankBatting(),
    titles: [],
  };
  rollNpcSkills(rng, p, cfg);
  rollNpcTendencies(rng, p, cfg);
  ensurePitches(p, cfg);
  if (opts.bigStage) {
    p.skills = p.skills || {};
    p.skills.bigStage = true;
  }
  return p;
}

/** 架空の対戦国チーム（28人）を L.players を汚さずに生成する */
export function buildNationTeam(nation, L, rng, cfg = CONFIG, idBase = -1000) {
  const baseLevel = clamp(leagueAverageOverall(L) + (nation.levelBonus || 6), 56, 86);
  const fn = cfg.intl.foreignNames;
  const usedNames = new Set();
  const nextName = () => {
    for (let i = 0; i < 30; i++) {
      const nm = `${rng.pick(fn.given)}・${rng.pick(fn.family)}`;
      if (!usedNames.has(nm)) { usedNames.add(nm); return nm; }
    }
    return `${rng.pick(fn.given)}・${rng.pick(fn.family)}`;
  };

  const posList = [
    "捕手", "捕手", "捕手",
    "一塁手", "一塁手",
    "二塁手", "二塁手",
    "三塁手",
    "遊撃手", "遊撃手",
    "左翼手", "左翼手",
    "中堅手", "中堅手",
    "右翼手",
  ]; // 15野手
  const players = [];
  let idx = 0;
  for (const pos of posList) {
    const isStarter = idx === 0 || idx === 3 || idx === 5 || idx === 7 || idx === 8 || idx === 10 || idx === 12 || idx === 14;
    players.push(makeTempPlayer(rng, {
      id: idBase - idx,
      name: nextName(),
      role: "f",
      pos,
      teamId: nation.id,
      level: baseLevel + (isStarter ? 2 : -3),
      bigStage: nation.tier === "knockout" && isStarter && rng.chance(0.25),
    }, cfg));
    idx++;
  }
  const pCount = cfg.intl.roster.pitchers;
  for (let i = 0; i < pCount; i++) {
    players.push(makeTempPlayer(rng, {
      id: idBase - idx,
      name: nextName(),
      role: "p",
      teamId: nation.id,
      level: baseLevel + (i < 7 ? 2 : -2),
      bigStage: nation.tier === "knockout" && i < 4 && rng.chance(0.25),
    }, cfg));
    idx++;
  }
  return { nation, players };
}

function shuffleWith(rng, list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** p.life.intl を初期化する */
export function ensureIntl(p) {
  if (!p || !p.life) return null;
  if (!p.life.intl || typeof p.life.intl !== "object") {
    p.life.intl = { count: 0, champions: 0, records: [] };
  }
  if (!Number.isFinite(p.life.intl.count)) p.life.intl.count = 0;
  if (!Number.isFinite(p.life.intl.champions)) p.life.intl.champions = 0;
  if (!Array.isArray(p.life.intl.records)) p.life.intl.records = [];
  return p.life.intl;
}

/** 国際大会の状態を作る（専用のシード乱数で本筋の G.rng を動かさない） */
export function createIntlTournament(G, cfg = CONFIG) {
  const L = G.L;
  const hero = L.players[G.heroId];
  const I = cfg.intl;
  const rng = Rng.fromSeed(`${G.seed}-intl-${L.year}`);
  const sel = previewIntlSelection(L, hero, cfg);

  const groupPool = shuffleWith(rng, (I.nations || []).filter((n) => n.tier === "group"));
  const koPool = shuffleWith(rng, (I.nations || []).filter((n) => n.tier === "knockout"));
  const fallbackPool = shuffleWith(rng, I.nations || []);
  const gNations = (groupPool.length >= I.groupGames ? groupPool : fallbackPool).slice(0, I.groupGames);
  const sNation = koPool[0] || fallbackPool[0];
  const fNation = koPool[1] || fallbackPool[1] || sNation;

  const groupOpps = gNations.map((n, i) => buildNationTeam(n, L, rng, cfg, -1000 - i * 100));
  const semiOpp = buildNationTeam(sNation, L, rng, cfg, -2000);
  const finalOpp = buildNationTeam(fNation, L, rng, cfg, -3000);

  return {
    year: L.year,
    rng,
    japanPlayers: sel.players,
    rosterIds: sel.ids,
    heroSelected: sel.heroSelected,
    groupOpps,
    semiOpp,
    finalOpp,
    stage: "group",
    gameIndex: 0,
    groupWins: 0,
    groupLosses: 0,
    groupTies: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    games: [],
    heroLine: hero && hero.role === "p" ? blankPitchLine() : blankLine(),
    heroPitchGames: [],
    done: false,
    finalized: false,
    placement: null,
    currentOppPlayers: null,
  };
}

/** 投手の主人公の国際大会での起用（リーグの serial/pitchLog には触らない） */
export function intlHeroPitchSpec(p, intl, cfg = CONFIG) {
  const role = p.life?.pitchRole || decidePitchRole(p, cfg);
  if (role === "sp") {
    const start = intl.gameIndex === 0 || intl.stage === "final";
    return { p, mode: start ? "start" : "out" };
  }
  const log = intl.heroPitchGames || [];
  const straight = log.includes(intl.gameIndex - 1) && log.includes(intl.gameIndex - 2);
  if (straight) return { p, mode: "out" };
  return { p, mode: p.life?.status === "core" ? "closer" : "setup" };
}

function addPerfLines(dst, src) {
  if (!dst || !src) return;
  for (const k of Object.keys(dst)) {
    if (typeof src[k] === "number") dst[k] = (dst[k] || 0) + src[k];
  }
}

function resolveKnockoutTie(res, rng, jpIsHome) {
  if (!res.tie) return res;
  const jpIdx = jpIsHome ? 1 : 0;
  const oppIdx = 1 - jpIdx;
  let jpWin;
  if (res.hits[jpIdx] !== res.hits[oppIdx]) jpWin = res.hits[jpIdx] > res.hits[oppIdx];
  else jpWin = rng.chance(0.5);
  const winIdx = jpWin ? jpIdx : oppIdx;
  if (winIdx === 1) res.homeScore += 1;
  else res.awayScore += 1;
  res.line[winIdx].push(1);
  res.line[1 - winIdx].push(0);
  res.innings = Math.max(res.innings, res.line[winIdx].length);
  res.tie = false;
  res.tiebreak = true;
  if (!res.win) res.win = res.starters[winIdx];
  if (!res.lose) res.lose = res.starters[1 - winIdx];
  return res;
}

/**
 * 国際大会を1試合進める（ジェネレーター）
 * @param opts { hooks, month, heroLine }
 */
export function* playIntlSingleGameIter(G, intl, opts = {}, cfg = CONFIG) {
  if (intl.done) return null;
  const I = cfg.intl;
  const jp = I.japan;
  const hero = G.L.players[G.heroId];
  const stage = intl.stage;
  const opp = stage === "group" ? intl.groupOpps[intl.gameIndex] : stage === "semi" ? intl.semiOpp : intl.finalOpp;
  const knockout = stage !== "group";
  const stageGameNo = stage === "group" ? intl.gameIndex + 1 : 1;
  const stageLabel = intlStageLabel(stage, stageGameNo);

  const jpIsHome = intl.gameIndex % 2 === 0;
  let heroSide = {};
  if (intl.heroSelected && hero && !hero.injured) {
    if (hero.role === "p") heroSide = { heroPitch: intlHeroPitchSpec(hero, intl, cfg) };
    else heroSide = { force: { id: hero.id, mode: "start" } };
  }

  const japanSpec = { players: intl.japanPlayers, teamId: jp.id, rot: intl.gameIndex, ...heroSide };
  const oppSpec = { players: opp.players, teamId: opp.nation.id, rot: intl.gameIndex };
  const homeSpec = jpIsHome ? japanSpec : oppSpec;
  const awaySpec = jpIsHome ? oppSpec : japanSpec;

  intl.currentOppPlayers = opp.players;
  const res = yield* gameIter(intl.rng, homeSpec, awaySpec, {
    stat: null,
    hooks: opts.hooks || null,
    month: opts.month ?? null,
    intl: true,
    maxInnings: knockout ? I.knockoutMaxInnings : undefined,
  }, cfg);
  intl.currentOppPlayers = null;

  if (knockout && res.tie) resolveKnockoutTie(res, intl.rng, jpIsHome);

  const jpScore = jpIsHome ? res.homeScore : res.awayScore;
  const oppScore = jpIsHome ? res.awayScore : res.homeScore;
  const won = !res.tie && jpScore > oppScore;

  if (res.tie) {
    intl.ties++;
    if (stage === "group") intl.groupTies++;
  } else if (won) {
    intl.wins++;
    if (stage === "group") intl.groupWins++;
  } else {
    intl.losses++;
    if (stage === "group") intl.groupLosses++;
  }

  const gameHeroLine = opts.heroLine ? structuredClone(opts.heroLine) : null;
  if (gameHeroLine) {
    delete gameHeroLine._counted;
    delete gameHeroLine.bf;
    if (hero && hero.role === "p" && gameHeroLine.g > 0) {
      if (res.win === hero) gameHeroLine.w++;
      if (res.lose === hero) gameHeroLine.l++;
      if (res.save === hero) gameHeroLine.sv++;
      if ((res.holds || []).includes(hero)) gameHeroLine.hld++;
      if ((res.blown || []).includes(hero)) gameHeroLine.bs++;
      intl.heroPitchGames.push(intl.gameIndex);
    }
    addPerfLines(intl.heroLine, gameHeroLine);
  }

  const rec = {
    stage,
    stageLabel,
    gameNo: intl.gameIndex + 1,
    home: homeSpec.teamId,
    away: awaySpec.teamId,
    oppId: opp.nation.id,
    oppName: opp.nation.name,
    oppShort: opp.nation.short,
    ...summarize(res),
    winName: res.win ? res.win.name : null,
    loseName: res.lose ? res.lose.name : null,
    saveName: res.save ? res.save.name : null,
    tiebreak: !!res.tiebreak,
    heroLine: gameHeroLine,
  };
  intl.games.push(rec);

  if (stage === "group") {
    if (intl.groupOpps && intl.games.length >= I.groupGames) {
      if (intl.groupWins >= 2 || (intl.groupWins === 1 && intl.groupTies >= 2)) {
        intl.stage = "semi";
      } else {
        intl.placement = "group";
        intl.done = true;
      }
    }
  } else if (stage === "semi") {
    if (won) intl.stage = "final";
    else {
      intl.placement = "semi";
      intl.done = true;
    }
  } else if (stage === "final") {
    intl.placement = won ? "champion" : "runnerUp";
    intl.done = true;
  }

  intl.gameIndex++;
  return { stage, stageLabel, opp: opp.nation, record: rec, res, done: intl.done };
}

/** 国際大会で活躍したかの判定 */
export function isHeroIntlActive(p, line, cfg = CONFIG) {
  const T = cfg.intl.activeThreshold;
  if (!p || !line || !T) return false;
  if (p.role === "p") {
    if (!line.g) return false;
    const e = line.out ? era(line) : Infinity;
    return (line.out >= T.pitcherOuts && e <= T.pitcherMaxEra) || (line.w + (line.sv || 0) >= T.pitcherWinOrSave && e <= T.pitcherMaxEra + 1.5);
  }
  if (!line.pa) return false;
  return line.h >= T.batterHits || line.hr >= T.batterHr || line.rbi >= T.batterRbi || (line.pa >= T.batterMinPA && ops(line) >= T.batterOps);
}

/** 画面・サマリー・新聞用のコンパクトな大会まとめ */
export function intlSummary(intl) {
  if (!intl) return null;
  return {
    year: intl.year,
    heroSelected: !!intl.heroSelected,
    heroActive: !!intl.heroActive,
    placement: intl.placement || "group",
    placementLabel: intlPlacementLabel(intl.placement),
    wins: intl.wins,
    losses: intl.losses,
    ties: intl.ties,
    games: intl.games.map((g) => ({ ...g })),
    heroLine: structuredClone(intl.heroLine),
    rosterIds: intl.rosterIds.slice(),
    finalOppName: intl.finalOpp?.nation?.short || "",
  };
}

/** 大会終了時の記録保存と報酬適用 */
export function finalizeIntlTournament(G, intl, cfg = CONFIG) {
  if (!intl) return { news: [], summary: null, rewards: null };
  if (intl.finalized) return { news: [], summary: intlSummary(intl), rewards: null };
  intl.finalized = true;

  const L = G.L;
  const p = L.players[G.heroId];
  const R = cfg.intl.rewards;
  const placement = intl.placement || "group";
  const heroActive = intl.heroSelected && isHeroIntlActive(p, intl.heroLine, cfg);
  intl.heroActive = heroActive;

  L.intlHistory = Array.isArray(L.intlHistory) ? L.intlHistory : [];
  L.intlHistory.unshift({
    year: intl.year,
    heroSelected: intl.heroSelected,
    heroActive,
    placement,
    wins: intl.wins,
    losses: intl.losses,
    ties: intl.ties,
    finalOppName: intl.finalOpp?.nation?.short || "",
  });
  if (L.intlHistory.length > 50) L.intlHistory.length = 50;

  const news = [];
  let rewards = null;
  const recordStr = `${intl.wins}勝${intl.losses}敗${intl.ties ? `${intl.ties}分` : ""}`;
  const placeLabel = intlPlacementLabel(placement);

  if (intl.heroSelected && p) {
    const rec = ensureIntl(p);
    rec.count++;
    if (placement === "champion") rec.champions++;

    let fans = R.selected.fans;
    let motivation = R.selected.motivation;
    let contractScore = R.selected.contractScore;
    if (heroActive) {
      fans += R.active.fans;
      motivation += R.active.motivation;
      contractScore += R.active.contractScore;
    }
    if (placement === "champion" || placement === "runnerUp" || placement === "semi") {
      fans += R[placement].fans;
      motivation += R[placement].motivation;
      contractScore += R[placement].contractScore;
    }

    const fanMilestones = addFans(p, fans, cfg);
    p.life.motivation = clamp((p.life.motivation ?? cfg.motivation.start) + motivation, cfg.motivation.min, cfg.motivation.max);
    rec.records.push({
      year: intl.year,
      placement,
      active: heroActive,
      wins: intl.wins,
      losses: intl.losses,
      ties: intl.ties,
      heroLine: structuredClone(intl.heroLine),
      contractScore,
    });
    rewards = { fans, motivation, contractScore };

    const activeNote = heroActive ? "大会を通じて活躍し、" : "";
    const resultMsg = placement === "champion"
      ? `日本代表が世界一！ ${activeNote}ファンと評価が大きく上がった`
      : `日本代表は${placeLabel}（${recordStr}）。${activeNote}国際舞台の経験が力になった`;
    news.push({
      type: "intl",
      main: true,
      selected: true,
      placement,
      active: heroActive,
      text: `日本代表として国際大会に出場！ ${resultMsg}`,
    });
    for (const m of fanMilestones) {
      const mTxt = m >= 10000 ? `${Math.floor(m / 1000) / 10}万人` : `${m.toLocaleString("ja-JP")}人`;
      news.push({ type: "fans", text: `ファンが${mTxt}を超えた！` });
    }
    if (placement === "champion") {
      const medalNews = giveKeyItem(G, "intlMedal", { year: intl.year, week: G.week ?? null, from: "国際大会優勝" }, cfg);
      if (medalNews) news.push(medalNews);
      addAlbum(p, {
        year: intl.year,
        age: p.age,
        week: G.week ?? 8,
        kind: "intlChamp",
        title: `${familyName(p.name)}、日本代表で世界一！`,
        text: `${intl.year}年目の国際大会で世界の頂点に立ち、金メダルを手にした。`,
        scene: "intlCeremony",
      }, cfg);
    }
  } else {
    news.push({
      type: "intl",
      main: true,
      selected: false,
      placement,
      active: false,
      text: `国際大会が閉幕。日本代表は${placeLabel}（${recordStr}）`,
    });
  }

  return { news, summary: intlSummary(intl), rewards };
}
