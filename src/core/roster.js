// 実在球団データの読み込み・検証・CONFIG への適用と解除・リーグへの流し込み。DOM は使わない
import { CONFIG } from "./config.js";
import { abilityKeys, clamp, overall, rollPotential } from "./league/player.js";
import { blankBatting, blankPitching } from "./league/stats.js";
import { breakingFromPitches, ensurePitches } from "./league/pitches.js";
import { pickRivalTeam } from "./league/skills.js";

const DEFAULT_LEAGUES = structuredClone(CONFIG.leagues);
const DEFAULT_TEAMS = structuredClone(CONFIG.teams);
const DEFAULT_SKILL_NAMES = Object.fromEntries(CONFIG.skills.defs.map((d) => [d.id, d.name]));
const DEFAULT_TENDENCY_NAMES = Object.fromEntries(((CONFIG.tendencies && CONFIG.tendencies.defs) || []).map((d) => [d.id, d.name]));

let activeRoster = null;

function validateNameMap(obj, label) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new Error(`${label}の形式が正しくありません`);
  }
  for (const v of Object.values(obj)) {
    if (typeof v !== "string" || !v) throw new Error(`${label}に不正な名前が含まれています`);
  }
}

function restoreDefaultSkillNames(cfg) {
  for (const d of (cfg.skills && cfg.skills.defs) || []) {
    if (DEFAULT_SKILL_NAMES[d.id] !== undefined) d.name = DEFAULT_SKILL_NAMES[d.id];
  }
  for (const d of (cfg.tendencies && cfg.tendencies.defs) || []) {
    if (DEFAULT_TENDENCY_NAMES[d.id] !== undefined) d.name = DEFAULT_TENDENCY_NAMES[d.id];
  }
  if (cfg.skills) delete cfg.skills.rivalTeamNames;
}

/** 読み込んだ球団データの中身を確かめる（不正なら日本語の Error） */
export function validateRosterPack(data, cfg = CONFIG) {
  if (!data || typeof data !== "object") throw new Error("データの形式が正しくありません");
  if (data.format !== "yml-roster" || data.version !== 1) throw new Error("このゲームに対応していない球団データです");
  if (!Array.isArray(data.leagues) || data.leagues.length !== 2) throw new Error("リーグの数が2つではありません");
  for (let i = 0; i < 2; i++) {
    const lg = data.leagues.find((l) => l && l.id === i);
    if (!lg || !lg.name || !lg.short) throw new Error("リーグの情報が足りません");
  }
  if (!Array.isArray(data.teams) || data.teams.length !== 12) throw new Error("球団の数が12球団ではありません");
  const lgCounts = [0, 0];
  for (let i = 0; i < 12; i++) {
    const t = data.teams.find((x) => x && x.id === i);
    if (!t || (t.league !== 0 && t.league !== 1) || !t.nickname || !t.color || !t.ink) {
      throw new Error("球団の情報が足りません");
    }
    lgCounts[t.league]++;
  }
  if (lgCounts[0] !== 6 || lgCounts[1] !== 6) throw new Error("各リーグに6球団ずつ必要です");
  if (!Array.isArray(data.players) || data.players.length < 24) throw new Error("選手データが見つかりません");

  const counts = Array.from({ length: 12 }, () => ({ f: 0, p: 0 }));
  for (const p of data.players) {
    if (!p || typeof p !== "object") throw new Error("選手データの形が正しくありません");
    if (!Number.isInteger(p.teamId) || p.teamId < 0 || p.teamId > 11) throw new Error("選手の所属球団が不正です");
    if (!p.name || typeof p.name !== "string") throw new Error("選手名のないデータがあります");
    if (p.role !== "f" && p.role !== "p") throw new Error(`選手の役割が不正です（${p.name}）`);
    if (typeof p.age !== "number" || !Number.isFinite(p.age)) throw new Error(`選手の年齢が不正です（${p.name}）`);
    if (!p.ab || typeof p.ab !== "object") throw new Error(`選手の能力が足りません（${p.name}）`);
    for (const k of abilityKeys(p.role, cfg)) {
      if (typeof p.ab[k] !== "number" || !Number.isFinite(p.ab[k])) throw new Error(`能力 ${k} が不正です（${p.name}）`);
    }
    counts[p.teamId][p.role]++;
  }
  for (let i = 0; i < 12; i++) {
    if (counts[i].f < 9 || counts[i].p < 1) throw new Error("各球団に野手9人以上・投手1人以上が必要です");
  }
  if (data.skillNames !== undefined) validateNameMap(data.skillNames, "特殊能力名マップ");
  if (data.tendencyNames !== undefined) validateNameMap(data.tendencyNames, "作戦の傾向名マップ");
  if (data.rivalTeamNames !== undefined) validateNameMap(data.rivalTeamNames, "球団別特殊能力名マップ");
  return data;
}

/** 球団データを CONFIG に適用する */
export function applyRosterPack(data, cfg = CONFIG) {
  validateRosterPack(data, cfg);
  cfg.leagues = structuredClone(data.leagues).sort((a, b) => a.id - b.id);
  cfg.teams = structuredClone(data.teams).sort((a, b) => a.id - b.id);
  restoreDefaultSkillNames(cfg);
  if (data.skillNames && cfg.skills && cfg.skills.defs) {
    for (const d of cfg.skills.defs) if (data.skillNames[d.id]) d.name = data.skillNames[d.id];
  }
  if (data.tendencyNames && cfg.tendencies && cfg.tendencies.defs) {
    for (const d of cfg.tendencies.defs) if (data.tendencyNames[d.id]) d.name = data.tendencyNames[d.id];
  }
  if (data.rivalTeamNames && cfg.skills) {
    cfg.skills.rivalTeamNames = structuredClone(data.rivalTeamNames);
  }
  activeRoster = data;
  return data;
}

/** 球団データを外して架空12球団に戻す */
export function clearRosterPack(cfg = CONFIG) {
  cfg.leagues = structuredClone(DEFAULT_LEAGUES);
  cfg.teams = structuredClone(DEFAULT_TEAMS);
  restoreDefaultSkillNames(cfg);
  activeRoster = null;
}

/** いま適用されている球団データ（架空のときは null） */
export function getActiveRoster() {
  return activeRoster;
}

/** 表示用の概要 */
export function rosterSummary(data) {
  if (!data) return null;
  let pitchers = 0, fielders = 0;
  for (const p of data.players || []) {
    if (p.role === "p") pitchers++;
    else fielders++;
  }
  return {
    label: data.label || "読み込み済みデータ",
    teams: (data.teams || []).length,
    players: pitchers + fielders,
    pitchers,
    fielders,
  };
}

/** 読み込んだロスターパックからリーグの全選手を生成し、総合力順に一軍・二軍を振り分ける */
export function populateLeagueFromRoster(L, rng, pack, cfg = CONFIG) {
  const G = cfg.league.generate, R = cfg.league.roster;
  for (const raw of pack.players) {
    const role = raw.role;
    const keys = abilityKeys(role, cfg);
    const gtype = cfg.growthTypes[rng.weighted(G.typeWeights)];
    const ab = {};
    for (const k of keys) ab[k] = clamp(Math.round(raw.ab[k]), cfg.ability.min, cfg.ability.max);
    const pot = {};
    const potOpts = { sd: G.realPotentialSd ?? 3, perYear: G.realPotentialPerYear ?? G.potentialPerYear };
    for (const k of keys) pot[k] = rollPotential(rng, ab[k], raw.age, gtype, cfg, potOpts);

    const p = {
      id: L.nextId++,
      name: raw.name,
      role,
      pos: raw.pos || (role === "p" ? "投手" : cfg.outfieldPos || "外野手"),
      throws: raw.throws || "R",
      bats: raw.bats || "R",
      age: raw.age,
      ab,
      pot,
      gtype,
      teamId: raw.teamId,
      level: "farm",
      joinedYear: L.year - Math.max(0, raw.age - 18),
      s: role === "p" ? blankPitching() : blankBatting(),
      fs: role === "p" ? blankPitching() : blankBatting(),
      ps: role === "p" ? blankPitching() : blankBatting(),
      c: role === "p" ? blankPitching() : blankBatting(),
      years: 0,
      titles: [],
      rookieEligible: true,
    };
    if (raw.number != null) p.number = raw.number;
    if (raw.gender === "female" || raw.gender === "male") p.gender = raw.gender;
    if (raw.trajectory != null) p.trajectory = raw.trajectory;
    if (raw.pitchRole) p.pitchRole = raw.pitchRole;
    if (raw.skills && Object.keys(raw.skills).length) p.skills = structuredClone(raw.skills);
    if (raw.tendencies && Object.keys(raw.tendencies).length) p.tendencies = structuredClone(raw.tendencies);
    if (raw.rivalTeam != null) p.rivalTeam = raw.rivalTeam;
    if (p.skills && p.skills.rival && p.rivalTeam == null) p.rivalTeam = pickRivalTeam(rng, p, cfg);
    if (role === "p") {
      if (Array.isArray(raw.pitches) && raw.pitches.length) {
        p.pitches = structuredClone(raw.pitches);
        p.ab.breaking = breakingFromPitches(p.pitches, cfg);
      } else {
        ensurePitches(p, cfg);
      }
    }
    L.players[p.id] = p;
    L.teams[p.teamId].players.push(p.id);
  }

  // 一軍・二軍の振り分け：総合力の高い順に一軍の人数まで一軍、残りを二軍（捕手最低人数を確保）
  for (const T of L.teams) {
    const ps = T.players.map((id) => L.players[id]);
    const fs = ps.filter((p) => p.role === "f").sort((a, b) => overall(b) - overall(a));
    const pp = ps.filter((p) => p.role === "p").sort((a, b) => overall(b) - overall(a));
    const cs = fs.filter((p) => p.pos === "捕手").slice(0, R.minActiveCatchers);
    const actF = new Set(cs);
    for (const p of fs) if (actF.size < R.activeFielders) actF.add(p);
    const actP = new Set(pp.slice(0, R.activePitchers));
    for (const p of fs) p.level = actF.has(p) ? "active" : "farm";
    for (const p of pp) p.level = actP.has(p) ? "active" : "farm";
  }
}
