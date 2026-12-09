// リーグ記録の本（L.records）と、主人公の記録挑戦・更新演出（DOM 不使用・本筋 rng 非消費）
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { randomName } from "./names.js";
import { clamp } from "./player.js";
import { avg, era, f3, batStatsOf, pitStatsOf } from "./stats.js";
import { seasonDays } from "./schedule.js";
import { addFans, fansText } from "../hero/life.js";
import { giveKeyItem } from "../hero/items.js";
import { addAlbum } from "../hero/album.js";
import { familyName } from "../names.js";

export const RECORD_DEFS = [
  // シーズン記録（打者）
  { id: "seasonHr", name: "シーズン本塁打", shortName: "本塁打", group: "seasonBat", role: "f", statKey: "hr", unit: "本", kind: "season" },
  { id: "seasonH", name: "シーズン安打", shortName: "安打", group: "seasonBat", role: "f", statKey: "h", unit: "本", kind: "season" },
  { id: "seasonAvg", name: "シーズン打率", shortName: "打率", group: "seasonBat", role: "f", qualify: "pa", rate: "avg", unit: "", kind: "season" },
  { id: "seasonRbi", name: "シーズン打点", shortName: "打点", group: "seasonBat", role: "f", statKey: "rbi", unit: "打点", kind: "season" },
  { id: "seasonSb", name: "シーズン盗塁", shortName: "盗塁", group: "seasonBat", role: "f", statKey: "sb", unit: "盗塁", kind: "season" },
  // シーズン記録（投手）
  { id: "seasonW", name: "シーズン勝利", shortName: "勝利", group: "seasonPit", role: "p", statKey: "w", unit: "勝", kind: "season" },
  { id: "seasonSo", name: "シーズン奪三振", shortName: "奪三振", group: "seasonPit", role: "p", statKey: "so", unit: "個", kind: "season" },
  { id: "seasonEra", name: "シーズン防御率", shortName: "防御率", group: "seasonPit", role: "p", qualify: "out", rate: "era", lowerIsBetter: true, unit: "", kind: "season" },
  { id: "seasonSv", name: "シーズンセーブ", shortName: "セーブ", group: "seasonPit", role: "p", statKey: "sv", unit: "S", kind: "season" },
  // 連続記録
  { id: "hitStreak", name: "連続試合安打", shortName: "連続安打", group: "streak", role: "f", unit: "試合", kind: "streak" },
  { id: "scoreless", name: "連続イニング無失点", shortName: "連続無失点", group: "streak", role: "p", unit: "回", kind: "streak" },
  // 通算記録
  { id: "careerHr", name: "通算本塁打", shortName: "通算本塁打", group: "career", role: "f", statKey: "hr", unit: "本", kind: "career" },
  { id: "careerH", name: "通算安打", shortName: "通算安打", group: "career", role: "f", statKey: "h", unit: "本", kind: "career" },
  { id: "careerW", name: "通算勝利", shortName: "通算勝利", group: "career", role: "p", statKey: "w", unit: "勝", kind: "career" },
  { id: "careerSv", name: "通算セーブ", shortName: "通算セーブ", group: "career", role: "p", statKey: "sv", unit: "S", kind: "career" },
];

export const RECORD_GROUPS = [
  { id: "seasonBat", title: "⚾ シーズン記録（打者）" },
  { id: "seasonPit", title: "⚾ シーズン記録（投手）" },
  { id: "streak", title: "🔥 連続記録" },
  { id: "career", title: "📖 通算記録" },
];

export const recordDef = (id) => RECORD_DEFS.find((d) => d.id === id) || null;

/** 記録の値を読みやすい文字列に整える */
export function formatRecordValue(id, value) {
  const def = recordDef(id);
  if (!def || value == null || !Number.isFinite(value)) return "—";
  if (def.rate === "avg") return f3(value);
  if (def.rate === "era") return value.toFixed(2);
  return `${Math.round(value)}${def.unit}`;
}

function roundRecordValue(def, raw) {
  if (def.rate === "avg") return Math.round(raw * 1000) / 1000;
  if (def.rate === "era") return Math.round(raw * 100) / 100;
  return Math.round(raw);
}

function isBetterRecord(def, candidate, current) {
  if (!Number.isFinite(candidate)) return false;
  if (current == null || !Number.isFinite(current)) return true;
  return def.lowerIsBetter ? candidate < current : candidate > current;
}

function qualifyingCounts(L, cfg = CONFIG) {
  const g = Math.max(1, L.day || 0);
  return {
    pa: Math.round(cfg.league.qualify.paPerGame * g),
    out: cfg.league.qualify.outsPerGame * g,
  };
}

function makeInitialEntry(rng, id, cfg) {
  const init = cfg.records?.initial || {};
  const teams = cfg.teams?.length || 12;
  return {
    value: init[id] ?? 0,
    holder: randomName(rng, "male"),
    teamId: rng.int(0, teams - 1),
    year: null,
  };
}

/** 新しいリーグに初期の歴代記録（100年分の最高値）を入れる。本筋の rng は消費しない */
export function initRecords(L, cfg = CONFIG) {
  const r = Rng.fromSeed(cfg.records?.seed || "league-records-v1");
  const records = {};
  for (const def of RECORD_DEFS) {
    records[def.id] = makeInitialEntry(r, def.id, cfg);
  }
  L.records = records;
  L.streaks = { hit: {}, scoreless: {} };
  return L.records;
}

/** 古いセーブ互換：L.records と L.streaks が欠けていれば決定的に補完する */
export function ensureRecords(L, cfg = CONFIG) {
  if (!L) return null;
  if (!L.streaks || typeof L.streaks !== "object") L.streaks = { hit: {}, scoreless: {} };
  if (!L.streaks.hit || typeof L.streaks.hit !== "object") L.streaks.hit = {};
  if (!L.streaks.scoreless || typeof L.streaks.scoreless !== "object") L.streaks.scoreless = {};

  if (!L.records || typeof L.records !== "object") {
    return initRecords(L, cfg);
  }
  const r = Rng.fromSeed(cfg.records?.seed || "league-records-v1");
  for (const def of RECORD_DEFS) {
    const entry = makeInitialEntry(r, def.id, cfg);
    if (!L.records[def.id] || typeof L.records[def.id] !== "object") {
      L.records[def.id] = entry;
    }
  }
  return L.records;
}

/** 主人公の記録挑戦状態 p.life.records を補完・年次更新する */
export function ensureHeroRecordState(p, year = null) {
  if (!p || !p.life) return null;
  const life = p.life;
  if (!life.records || typeof life.records !== "object") {
    life.records = {
      year: year ?? null,
      challenging: {},
      brokenSeason: {},
      brokenStreak: {},
      brokenHistory: [],
      pendingMissed: [],
      pendingBroken: [],
    };
  }
  const st = life.records;
  if (!st.challenging || typeof st.challenging !== "object") st.challenging = {};
  if (!st.brokenSeason || typeof st.brokenSeason !== "object") st.brokenSeason = {};
  if (!st.brokenStreak || typeof st.brokenStreak !== "object") st.brokenStreak = {};
  if (!Array.isArray(st.brokenHistory)) st.brokenHistory = [];
  if (!Array.isArray(st.pendingMissed)) st.pendingMissed = [];
  if (!Array.isArray(st.pendingBroken)) st.pendingBroken = [];

  if (year != null && st.year !== year) {
    st.year = year;
    for (const k of Object.keys(st.challenging)) {
      const def = recordDef(k);
      if (def && def.kind === "season") delete st.challenging[k];
    }
    st.brokenSeason = {};
  }
  return st;
}

function writeRecord(L, def, p, value) {
  const prev = L.records[def.id] ? { ...L.records[def.id] } : null;
  const next = {
    value,
    holder: p.name,
    teamId: p.teamId,
    year: L.year,
    ...(p.hero ? { heroId: p.id } : {}),
  };
  L.records[def.id] = next;
  return { id: def.id, name: def.name, group: def.group, value, prev, heroId: p.hero ? p.id : null, holder: p.name, teamId: p.teamId, year: L.year };
}

/** 連続記録が現在のリーグ記録を上回ったら書き換える（超えなければ null） */
export function checkStreakRecord(L, id, p, value, cfg = CONFIG) {
  const def = recordDef(id);
  if (!def || def.kind !== "streak" || !p || value <= 0) return null;
  ensureRecords(L, cfg);
  const cur = L.records[id];
  if (!isBetterRecord(def, value, cur?.value)) return null;
  return writeRecord(L, def, p, value);
}

/** 1試合前の選手成績スナップショット（一軍公式戦の連続記録判定用） */
export function snapshotGamePlayers(hPlayers, aPlayers) {
  const snap = [];
  for (const list of [hPlayers, aPlayers]) {
    if (!Array.isArray(list)) continue;
    for (const p of list) {
      const bs = batStatsOf(p, "s");
      const ps = pitStatsOf(p, "s");
      snap.push([p, bs ? bs.ab : 0, bs ? bs.h : 0, ps ? ps.g : 0, ps ? ps.out : 0, ps ? ps.r : 0]);
    }
  }
  return snap;
}

/** 1試合後の成績差分から、連続試合安打・連続イニング無失点を更新する */
export function updateGameStreaks(L, snap, cfg = CONFIG) {
  if (!Array.isArray(snap) || !snap.length) return;
  ensureRecords(L, cfg);
  const hitMap = L.streaks.hit;
  const slMap = L.streaks.scoreless;

  for (const [p, ab0, h0, g0, out0, r0] of snap) {
    const bs = batStatsOf(p, "s");
    if (bs) {
      const dab = bs.ab - ab0;
      const dh = bs.h - h0;
      if (dh > 0) {
        hitMap[p.id] = (hitMap[p.id] || 0) + 1;
        if (p.hero && p.life) p.life.hitStreak = hitMap[p.id];
      } else if (dab > 0) {
        const prev = hitMap[p.id] || 0;
        if (prev > 0) {
          const prevRec = L.records.hitStreak ? { ...L.records.hitStreak } : null;
          const upd = checkStreakRecord(L, "hitStreak", p, prev, cfg);
          if (p.hero && p.life) {
            const st = ensureHeroRecordState(p, L.year);
            if (upd && !st.brokenStreak.hitStreak) {
              st.brokenStreak.hitStreak = true;
              st.pendingBroken.push({ ...upd, prev: prevRec });
            } else if (!upd && st.challenging.hitStreak && !st.brokenStreak.hitStreak) {
              st.pendingMissed.push({
                id: "hitStreak",
                name: "連続試合安打",
                group: "streak",
                value: prev,
                target: L.records.hitStreak.value,
                curText: formatRecordValue("hitStreak", prev),
                targetText: formatRecordValue("hitStreak", L.records.hitStreak.value),
              });
            }
            delete st.challenging.hitStreak;
            delete st.brokenStreak.hitStreak;
          }
        }
        delete hitMap[p.id];
        if (p.hero && p.life) p.life.hitStreak = 0;
      }
    }

    const ps = pitStatsOf(p, "s");
    if (ps) {
      const dg = ps.g - g0;
      const dout = ps.out - out0;
      const dr = ps.r - r0;
      if (dg > 0 && dr === 0) {
        slMap[p.id] = (slMap[p.id] || 0) + dout;
      } else if (dg > 0 && dr > 0) {
        const prevOut = slMap[p.id] || 0;
        const prevInn = Math.floor(prevOut / 3);
        if (prevInn > 0) {
          const prevRec = L.records.scoreless ? { ...L.records.scoreless } : null;
          const upd = checkStreakRecord(L, "scoreless", p, prevInn, cfg);
          if (p.hero && p.life) {
            const st = ensureHeroRecordState(p, L.year);
            if (upd && !st.brokenStreak.scoreless) {
              st.brokenStreak.scoreless = true;
              st.pendingBroken.push({ ...upd, prev: prevRec });
            } else if (!upd && st.challenging.scoreless && !st.brokenStreak.scoreless) {
              st.pendingMissed.push({
                id: "scoreless",
                name: "連続イニング無失点",
                group: "streak",
                value: prevInn,
                target: L.records.scoreless.value,
                curText: formatRecordValue("scoreless", prevInn),
                targetText: formatRecordValue("scoreless", L.records.scoreless.value),
              });
            }
            delete st.challenging.scoreless;
            delete st.brokenStreak.scoreless;
          }
        }
        delete slMap[p.id];
      }
    }
  }
}

/**
 * レギュラーシーズンの終わりに全選手を見て、破られたリーグ記録を書き換える。
 * closeRegularSeason の addStats(p.c, p.s) の直後に呼ぶ。
 */
export function checkSeasonRecords(L, cfg = CONFIG) {
  ensureRecords(L, cfg);
  const q = qualifyingCounts(L, cfg);
  const players = Object.values(L.players || {});
  const broken = [];

  for (const def of RECORD_DEFS) {
    let bestPlayer = null;
    let bestVal = null;

    for (const p of players) {
      let val = null;
      if (def.kind === "season") {
        const s = def.role === "f" ? batStatsOf(p, "s") : pitStatsOf(p, "s");
        if (!s) continue;
        if (def.qualify === "pa") {
          if (s.pa < q.pa) continue;
          val = roundRecordValue(def, avg(s));
        } else if (def.qualify === "out") {
          if (s.out < q.out) continue;
          val = roundRecordValue(def, era(s));
        } else {
          val = s[def.statKey] || 0;
          if (val <= 0) continue;
        }
      } else if (def.kind === "streak") {
        if (def.id === "hitStreak") {
          val = L.streaks?.hit?.[p.id] || 0;
        } else {
          val = Math.floor((L.streaks?.scoreless?.[p.id] || 0) / 3);
        }
        if (val <= 0) continue;
      } else if (def.kind === "career") {
        const c = def.role === "f" ? batStatsOf(p, "c") : pitStatsOf(p, "c");
        if (!c) continue;
        val = c[def.statKey] || 0;
        if (val <= 0) continue;
      }

      if (val == null || !Number.isFinite(val)) continue;
      if (bestPlayer == null || isBetterRecord(def, val, bestVal)) {
        bestPlayer = p;
        bestVal = val;
      }
    }

    if (!bestPlayer || bestVal == null) continue;
    const curRec = L.records[def.id];
    if (!isBetterRecord(def, bestVal, curRec?.value)) continue;

    let alreadyCelebrated = false;
    if (bestPlayer.hero && bestPlayer.life) {
      const st = ensureHeroRecordState(bestPlayer, L.year);
      if (def.kind === "season" && st.brokenSeason[def.id]) alreadyCelebrated = true;
      else if (def.kind === "streak" && st.brokenStreak[def.id]) alreadyCelebrated = true;
      else if (def.kind === "career" && curRec?.heroId === bestPlayer.id) alreadyCelebrated = true;
    }

    const res = writeRecord(L, def, bestPlayer, bestVal);
    res.alreadyCelebrated = alreadyCelebrated;
    broken.push(res);
  }

  L.lastBrokenRecords = broken;
  return broken;
}

function heroStatValue(L, p, def, useCareerOnly = false) {
  if (def.kind === "season") {
    const s = def.role === "f" ? batStatsOf(p, "s") : pitStatsOf(p, "s");
    if (!s) return { ok: false, val: 0, s: null };
    if (def.rate === "avg") return { ok: true, val: roundRecordValue(def, avg(s)), s };
    if (def.rate === "era") return { ok: true, val: roundRecordValue(def, era(s)), s };
    return { ok: true, val: s[def.statKey] || 0, s };
  }
  if (def.kind === "streak") {
    if (def.id === "hitStreak") {
      const v = L.streaks?.hit?.[p.id] ?? p.life?.hitStreak ?? 0;
      return { ok: v > 0, val: v };
    }
    const out = L.streaks?.scoreless?.[p.id] ?? p.life?.scoreless ?? 0;
    const v = Math.floor(out / 3);
    return { ok: v > 0, val: v };
  }
  const c = def.role === "f" ? batStatsOf(p, "c") : pitStatsOf(p, "c");
  const s = def.role === "f" ? batStatsOf(p, "s") : pitStatsOf(p, "s");
  const val = (c?.[def.statKey] || 0) + (useCareerOnly ? 0 : (s?.[def.statKey] || 0));
  return { ok: val > 0, val };
}

function formatRemainDiff(def, diff) {
  if (def.rate === "avg") return f3(diff);
  if (def.rate === "era") return diff.toFixed(2);
  return `${Math.round(diff)}${def.unit}`;
}

/**
 * 主人公が「挑戦中」の記録一覧を返す（読み取り専用）。
 * - シーズン記録：シーズン半分を過ぎて、今のペースで最後まで行くと記録の95%以上に届きそう
 * - 連続記録：記録の60%以上に届いた
 * - 通算記録：記録の95%以上に届いた（自分が保持している記録は除く）
 */
export function heroChallenges(L, p, cfg = CONFIG) {
  if (!L || !p || !L.records) return [];
  if (L.phase !== "regular" || !L.day || L.day <= 0) return [];

  const C = cfg.records?.challenge || {};
  const minProg = C.seasonMinProgress ?? 0.5;
  const paceRatio = C.seasonPaceRatio ?? 0.95;
  const streakRatio = C.streakRatio ?? 0.6;
  const careerRatio = C.careerRatio ?? 0.95;
  const nearCfg = C.near || {};

  const totalDays = seasonDays(cfg);
  const remGames = Math.max(0, totalDays - L.day);
  const pastHalf = L.day >= Math.ceil(totalDays * minProg);
  const q = qualifyingCounts(L, cfg);
  const st = p.life?.records;
  const out = [];

  for (const def of RECORD_DEFS) {
    if (def.role === "f" && p.role === "p" && !p.twoWay) continue;
    if (def.role === "p" && p.role !== "p" && !p.twoWay) continue;
    const rec = L.records[def.id];
    if (!rec || !Number.isFinite(rec.value)) continue;
    const target = rec.value;
    const targetText = formatRecordValue(def.id, target);

    if (def.kind === "season") {
      if (!pastHalf) continue;
      const { ok, val: cur, s } = heroStatValue(L, p, def);
      if (!ok || !s) continue;

      if (def.qualify === "pa") {
        if (s.pa < q.pa) continue;
        if (cur < target * paceRatio) continue;
        const diff = Math.max(0, Math.round((target - cur) * 1000) / 1000);
        const stage = cur >= target ? "tied" : diff <= (nearCfg[def.id] ?? 0.005) ? "near" : "start";
        const curText = formatRecordValue(def.id, cur);
        const remainText = cur >= target ? `現在 ${curText}` : `あと${f3(diff)}`;
        out.push({
          id: def.id, name: def.name, group: def.group, current: cur, target, remain: diff, remGames, stage,
          progress: target > 0 ? cur / target : 0,
          curText, targetText, remainText,
          remainShort: cur >= target ? `記録ペース ${curText}` : `あと${f3(diff)}`,
          homeLine: `🏆 記録に挑戦中：${def.name} ${remainText}（記録 ${targetText}・残り${remGames}試合）`,
        });
      } else if (def.qualify === "out") {
        if (s.out < q.out) continue;
        if (cur > target / paceRatio) continue;
        const diff = Math.max(0, Math.round((cur - target) * 100) / 100);
        const stage = cur <= target ? "tied" : diff <= (nearCfg[def.id] ?? 0.1) ? "near" : "start";
        const curText = formatRecordValue(def.id, cur);
        const remainText = cur <= target ? `現在 ${curText}` : `あと${diff.toFixed(2)}`;
        out.push({
          id: def.id, name: def.name, group: def.group, current: cur, target, remain: diff, remGames, stage,
          progress: cur > 0 ? target / cur : 1,
          curText, targetText, remainText,
          remainShort: cur <= target ? `記録ペース ${curText}` : `あと${diff.toFixed(2)}`,
          homeLine: `🏆 記録に挑戦中：${def.name} ${remainText}（記録 ${targetText}・残り${remGames}試合）`,
        });
      } else {
        if (cur <= 0 || cur > target) continue;
        if (rec.heroId === p.id && rec.year === L.year) continue;
        if (st?.brokenSeason?.[def.id]) continue;
        const projected = (cur / L.day) * totalDays;
        if (projected < target * paceRatio) continue;
        const diff = target - cur;
        const stage = diff === 0 ? "tied" : diff <= (nearCfg[def.id] ?? 3) ? "near" : "start";
        const curText = formatRecordValue(def.id, cur);
        const remainText = diff === 0 ? "タイ記録！" : `あと${diff}${def.unit}`;
        out.push({
          id: def.id, name: def.name, group: def.group, current: cur, target, remain: diff, remGames, stage,
          progress: target > 0 ? cur / target : 0,
          curText, targetText, remainText,
          remainShort: diff === 0 ? "あと1で新記録" : `あと${diff}${def.unit}`,
          homeLine: `🏆 記録に挑戦中：${def.name} ${remainText}（記録 ${targetText}・残り${remGames}試合）`,
        });
      }
    } else if (def.kind === "streak") {
      const { ok, val: cur } = heroStatValue(L, p, def);
      if (!ok || cur <= 0 || cur > target) continue;
      if (rec.heroId === p.id && st?.brokenStreak?.[def.id]) continue;
      if (cur < Math.ceil(target * streakRatio)) continue;
      const diff = target - cur;
      const stage = diff === 0 ? "tied" : diff <= (nearCfg[def.id] ?? 3) ? "near" : "start";
      const curText = formatRecordValue(def.id, cur);
      const remainText = diff === 0 ? "タイ記録！" : `あと${diff}${def.unit}`;
      out.push({
        id: def.id, name: def.name, group: def.group, current: cur, target, remain: diff, remGames, stage,
        progress: target > 0 ? cur / target : 0,
        curText, targetText, remainText,
        remainShort: diff === 0 ? "あと1で新記録" : `あと${diff}${def.unit}`,
        homeLine: `🏆 記録に挑戦中：${def.name} ${remainText}（記録 ${targetText}）`,
      });
    } else if (def.kind === "career") {
      if (rec.heroId === p.id) continue;
      const { ok, val: cur } = heroStatValue(L, p, def);
      if (!ok || cur <= 0 || cur > target) continue;
      if (cur < Math.floor(target * careerRatio)) continue;
      const diff = target - cur;
      const stage = diff === 0 ? "tied" : diff <= (nearCfg[def.id] ?? 3) ? "near" : "start";
      const curText = formatRecordValue(def.id, cur);
      const remainText = diff === 0 ? "タイ記録！" : `あと${diff}${def.unit}`;
      out.push({
        id: def.id, name: def.name, group: def.group, current: cur, target, remain: diff, remGames, stage,
        progress: target > 0 ? cur / target : 0,
        curText, targetText, remainText,
        remainShort: diff === 0 ? "あと1で新記録" : `あと${diff}${def.unit}`,
        homeLine: `🏆 記録に挑戦中：${def.name} ${remainText}（記録 ${targetText}）`,
      });
    }
  }

  const RANK = { tied: 3, near: 2, start: 1 };
  out.sort((a, b) => (RANK[b.stage] - RANK[a.stage]) || (b.progress - a.progress));
  return out;
}

const STAGE_RANK = { start: 1, near: 2, tied: 3 };

/**
 * 週の終わりに主人公の記録更新・挑戦段階・惜しくも届かずを判定し、ファン・やる気・記念品・お知らせを返す。
 * 本筋の G.rng は消費しない。
 */
export function weeklyHeroRecords(G, cfg = CONFIG, opts = {}) {
  const L = G?.L;
  const p = L?.players?.[G?.heroId];
  if (!L || !p || !p.life) return { broken: [], events: [], news: [] };

  ensureRecords(L, cfg);
  const st = ensureHeroRecordState(p, L.year);
  const news = [];
  const events = [];
  const broken = [];
  const brokenIds = new Set();

  // 1. レギュラーシーズン中：積み上げ系シーズン・連続・通算の即時更新判定
  if (L.phase === "regular") {
    for (const def of RECORD_DEFS) {
      if (def.qualify) continue; // 打率・防御率はシーズン終了時
      if (def.role === "f" && p.role === "p" && !p.twoWay) continue;
      if (def.role === "p" && p.role !== "p" && !p.twoWay) continue;

      const { ok, val } = heroStatValue(L, p, def);
      if (!ok || val <= 0) continue;
      const curRec = L.records[def.id];
      if (!isBetterRecord(def, val, curRec?.value)) continue;

      const prevCopy = curRec ? { ...curRec } : null;
      const isExt = (def.kind === "season" && st.brokenSeason[def.id])
        || (def.kind === "streak" && st.brokenStreak[def.id])
        || (def.kind === "career" && curRec?.heroId === p.id);

      const upd = writeRecord(L, def, p, val);
      if (!isExt) {
        if (def.kind === "season") st.brokenSeason[def.id] = true;
        if (def.kind === "streak") st.brokenStreak[def.id] = true;
        broken.push({ ...upd, prev: prevCopy });
        brokenIds.add(def.id);
      } else {
        // すでに今週・今季お祝い済みの記録をさらに伸ばしたとき、historyの最新値も更新しておく
        const last = [...st.brokenHistory].reverse().find((h) => h.id === def.id && (def.kind !== "season" || h.year === L.year));
        if (last) last.value = val;
      }
    }
  }

  // 2. 週途中で達成し、その後途切れた連続記録
  if (st.pendingBroken.length) {
    for (const item of st.pendingBroken) {
      if (!brokenIds.has(item.id)) {
        broken.push(item);
        brokenIds.add(item.id);
      }
    }
    st.pendingBroken = [];
  }

  // 3. シーズン終了時に確定した記録（打率・防御率、または最終日の更新）
  if (opts.seasonClosed && Array.isArray(L.lastBrokenRecords)) {
    for (const r of L.lastBrokenRecords) {
      if (r.heroId !== p.id || r.alreadyCelebrated || brokenIds.has(r.id)) continue;
      const def = recordDef(r.id);
      if (def?.kind === "season") st.brokenSeason[r.id] = true;
      if (def?.kind === "streak") st.brokenStreak[r.id] = true;
      broken.push(r);
      brokenIds.add(r.id);
    }
  }

  // 4. 記録更新の報酬とイベント
  const reward = cfg.records?.reward || { fans: 5000, motivation: 15 };
  for (const b of broken) {
    const valText = formatRecordValue(b.id, b.value);
    const prevValText = b.prev ? formatRecordValue(b.id, b.prev.value) : "—";
    st.brokenHistory.push({ id: b.id, name: b.name, value: b.value, year: L.year });

    const fanMs = addFans(p, reward.fans, cfg);
    for (const m of fanMs) news.push({ type: "fans", text: `ファンが${fansText(m)}を超えた！` });
    p.life.motivation = clamp((p.life.motivation ?? 50) + reward.motivation, cfg.motivation.min, cfg.motivation.max);

    const ballNews = giveKeyItem(G, "recordBall", { from: `${b.name} ${valText}` }, cfg);
    if (ballNews) news.push(ballNews);

    addAlbum(p, {
      year: L.year,
      age: p.age,
      week: G.week ?? 30,
      kind: "recordBreak",
      title: `${familyName(p.name)}、${b.name}の新記録！`,
      text: `${b.name}で${valText}を達成し、リーグ記録を塗りかえた。`,
    }, cfg);

    const prevLabel = b.prev?.parentHolder ? `${b.prev.holder}（親）` : (b.prev?.holder || "歴代");
    news.push({
      type: "record",
      kind: "broken",
      recordId: b.id,
      text: `【新記録】${b.name}で${valText}を達成し、リーグ記録を更新！（旧記録：${prevLabel} ${prevValText}）`,
    });
    events.push({
      kind: "broken",
      id: b.id,
      name: b.name,
      group: b.group,
      role: recordDef(b.id)?.role || "f",
      value: b.value,
      valText,
      prevHolder: b.prev?.parentHolder ? `${b.prev.holder}（親）` : (b.prev?.holder || "歴代選手"),
      prevTeamId: b.prev?.teamId ?? null,
      prevYear: b.prev?.year ?? null,
      prevValue: b.prev?.value ?? null,
      prevValText,
    });
    delete st.challenging[b.id];
  }

  // 5. 挑戦中の進行（段階が上がったときだけ新聞・お知らせを出す）
  const challenges = heroChallenges(L, p, cfg);
  for (const ch of challenges) {
    const prevRank = st.challenging[ch.id]?.rank || 0;
    const curRank = STAGE_RANK[ch.stage] || 1;
    if (curRank > prevRank) {
      events.push({
        kind: ch.stage,
        id: ch.id,
        name: ch.name,
        group: ch.group,
        role: recordDef(ch.id)?.role || "f",
        current: ch.current,
        curText: ch.curText,
        target: ch.target,
        targetText: ch.targetText,
        remain: ch.remain,
        remainText: ch.remainText,
        remainShort: ch.remainShort,
        remGames: ch.remGames,
      });
      if (ch.stage === "tied") {
        news.push({ type: "record", kind: "tied", recordId: ch.id, text: `${ch.name}でリーグ記録（${ch.targetText}）に並んだ！` });
      } else if (ch.stage === "near") {
        news.push({ type: "record", kind: "near", recordId: ch.id, text: `${ch.name}の新記録まで${ch.remainShort}！（記録 ${ch.targetText}）` });
      } else {
        news.push({ type: "record", kind: "start", recordId: ch.id, text: `${ch.name}のリーグ記録（${ch.targetText}）に挑戦中！` });
      }
    }
    st.challenging[ch.id] = {
      rank: Math.max(prevRank, curRank),
      id: ch.id,
      name: ch.name,
      group: ch.group,
      current: ch.current,
      curText: ch.curText,
      target: ch.target,
      targetText: ch.targetText,
    };
  }

  // 6. 惜しくも届かず（連続記録の途切れ・シーズン終了時の未達成）
  if (st.pendingMissed.length) {
    for (const m of st.pendingMissed) {
      events.push({
        kind: "missed",
        id: m.id,
        name: m.name,
        group: m.group,
        role: recordDef(m.id)?.role || "f",
        current: m.value,
        curText: m.curText,
        target: m.target,
        targetText: m.targetText,
      });
      news.push({
        type: "record",
        kind: "missed",
        recordId: m.id,
        text: `${m.name}の記録挑戦は${m.curText}でストップ（記録 ${m.targetText}）`,
      });
    }
    st.pendingMissed = [];
  }

  if (opts.seasonClosed) {
    for (const [id, ch] of Object.entries(st.challenging)) {
      const def = recordDef(id);
      if (!def || def.kind !== "season") continue;
      if (!st.brokenSeason[id] && !brokenIds.has(id)) {
        const finalRes = heroStatValue(L, p, def);
        const curText = finalRes.ok ? formatRecordValue(id, finalRes.val) : ch.curText;
        const target = L.records[id]?.value ?? ch.target;
        const targetText = formatRecordValue(id, target);
        const diff = def.lowerIsBetter
          ? Math.max(0, (finalRes.val ?? 0) - target)
          : Math.max(0, target - (finalRes.val ?? 0));
        events.push({
          kind: "missed",
          id,
          name: def.name,
          group: def.group,
          role: def.role,
          current: finalRes.val,
          curText,
          target,
          targetText,
          remainText: formatRemainDiff(def, diff),
        });
        news.push({
          type: "record",
          kind: "missed",
          recordId: id,
          text: `${def.name}の記録挑戦は${curText}で今季終了、あと一歩届かず（記録 ${targetText}）`,
        });
      }
      delete st.challenging[id];
    }
  }

  return { broken, events, news };
}
