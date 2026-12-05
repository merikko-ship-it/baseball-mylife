// キャプテン（T-029）：各球団に1人。春季キャンプで指名・継続を見直す（DOM 不使用）
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { overall, clamp } from "../league/player.js";
import { teamPlayers } from "../league/season.js";
import { captainIssue } from "../newspaper.js";
import { giveKeyItem } from "./items.js";

/** その選手がキャプテンか */
export function isCaptain(p) {
  return Boolean(p && (p.captain || p.life?.captain));
}

/** 球団の現在のキャプテン（いなければ null） */
export function teamCaptain(L, teamId) {
  return teamPlayers(L, teamId).find((x) => isCaptain(x)) || null;
}

/** 球団内の全選手からキャプテン印を外す */
export function clearTeamCaptains(L, teamId) {
  for (const pl of teamPlayers(L, teamId)) {
    if (pl.captain) pl.captain = null;
    if (pl.life && pl.life.captain) pl.life.captain = null;
  }
}

/** NPC がキャプテンになれる条件（一軍・27歳以上・非育成） */
export function isNpcCaptainEligible(p, cfg = CONFIG) {
  if (!p || p.hero || p.ikusei || p.level !== "active") return false;
  return p.age >= (cfg.captain?.minAge ?? 27);
}

/** 主人公がキャプテンに指名される条件（一軍・27歳以上・非育成・信頼度80以上） */
export function isHeroCaptainEligible(p, cfg = CONFIG) {
  if (!p || !p.hero || p.ikusei || p.level !== "active") return false;
  const C = cfg.captain;
  return p.age >= C.minAge && (p.life?.trust ?? 0) >= C.heroMinTrust;
}

/** 主人公が翌年もキャプテンを続けられる条件（一軍・27歳以上・非育成・信頼度65以上） */
export function canHeroKeepCaptain(p, cfg = CONFIG) {
  if (!p || !p.hero || p.ikusei || p.level !== "active") return false;
  const C = cfg.captain;
  return p.age >= C.minAge && (p.life?.trust ?? 0) >= C.heroKeepMinTrust;
}

/** 球団内の非主人公から、条件・総合力・年齢で決定論的に1人を選ぶ（G.rng 不使用） */
export function pickNpcCaptain(L, teamId, cfg = CONFIG) {
  const all = teamPlayers(L, teamId).filter((x) => !x.hero);
  if (!all.length) return null;
  const eligible = all.filter((x) => isNpcCaptainEligible(x, cfg));
  const pool = eligible.length
    ? eligible
    : all.filter((x) => x.level === "active" && !x.ikusei);
  const finalPool = pool.length ? pool : all;
  return finalPool.slice().sort((a, b) => {
    const od = overall(b) - overall(a);
    if (Math.abs(od) > 1e-9) return od;
    if (b.age !== a.age) return b.age - a.age;
    return a.id - b.id;
  })[0] || null;
}

/**
 * 1球団のキャプテンを必ず1人に整える。
 * - 前年のキャプテンが条件を満たせば続ける
 * - 満たさない／不在なら新キャプテンを選ぶ
 */
export function ensureTeamCaptain(L, teamId, cfg = CONFIG) {
  const members = teamPlayers(L, teamId);
  const currentList = members.filter((x) => isCaptain(x));
  const heroCap = currentList.find((x) => x.hero) || null;

  if (heroCap) {
    if (canHeroKeepCaptain(heroCap, cfg)) {
      const year = Number.isFinite(heroCap.captain) ? heroCap.captain : (Number.isFinite(heroCap.life?.captain) ? heroCap.life.captain : L.year);
      for (const pl of members) {
        if (pl !== heroCap) {
          if (pl.captain) pl.captain = null;
          if (pl.life && pl.life.captain) pl.life.captain = null;
        }
      }
      heroCap.captain = year;
      return { captain: heroCap, changed: false, removedHero: false, prev: null };
    }
    clearTeamCaptains(L, teamId);
    const next = pickNpcCaptain(L, teamId, cfg);
    if (next) next.captain = L.year;
    return { captain: next, changed: true, removedHero: true, prev: heroCap };
  }

  const npcCap = currentList[0] || null;
  if (npcCap && isNpcCaptainEligible(npcCap, cfg)) {
    const year = Number.isFinite(npcCap.captain) ? npcCap.captain : L.year;
    for (const pl of members) {
      if (pl !== npcCap) {
        if (pl.captain) pl.captain = null;
        if (pl.life && pl.life.captain) pl.life.captain = null;
      }
    }
    npcCap.captain = year;
    return { captain: npcCap, changed: false, removedHero: false, prev: null };
  }

  clearTeamCaptains(L, teamId);
  const next = pickNpcCaptain(L, teamId, cfg);
  if (next) next.captain = L.year;
  return { captain: next, changed: Boolean(npcCap || next), removedHero: false, prev: npcCap };
}

/** 全12球団にキャプテンが1人ずついる状態に整える（新規リーグ・古いセーブ補完用） */
export function ensureAllCaptains(L, cfg = CONFIG) {
  if (!L || !Array.isArray(L.teams)) return [];
  return L.teams.map((T) => ensureTeamCaptain(L, T.id, cfg));
}

/** 返答待ちのキャプテン打診（あれば返す） */
export function pendingCaptainOffer(p) {
  const offer = p?.life?.captainOffer;
  return offer && offer.pending ? offer : null;
}

/**
 * 春季キャンプ（開幕前）のキャプテン見直し・主人公への打診。
 * G.rng は使わず派生乱数で判定する。
 */
export function reviewSpringCampCaptains(G, cfg = CONFIG, rng = null) {
  const L = G.L;
  const p = L.players[G.heroId];
  const news = [];

  for (const T of L.teams) {
    const res = ensureTeamCaptain(L, T.id, cfg);
    if (T.id === p.teamId && res.removedHero) {
      const nextName = res.captain ? res.captain.name : null;
      const msg = nextName
        ? `キャプテンを外れ、${nextName}が新しいキャプテンに就任した`
        : "今季はキャプテンを外れた";
      news.push({
        type: "captain",
        action: "removed",
        nextName,
        text: msg,
      });
      captainIssue(G, { action: "removed", nextName });
    }
  }

  if (!isCaptain(p) && isHeroCaptainEligible(p, cfg) && p.life.captainDeclinedYear !== L.year && !pendingCaptainOffer(p)) {
    const useRng = rng || Rng.fromSeed(`${G.seed}-captain-${L.year}-${p.teamId}`);
    if (useRng.chance(cfg.captain.heroOfferChance)) {
      const cur = teamCaptain(L, p.teamId);
      p.life.captainOffer = {
        pending: true,
        year: L.year,
        week: G.week,
        prevCaptainId: cur ? cur.id : null,
        prevCaptainName: cur ? cur.name : null,
      };
      news.push({
        type: "captain",
        action: "offer",
        text: "監督から今季のキャプテン就任を打診された（ホームから返事をする）",
      });
    }
  }

  return news;
}

/**
 * キャプテン就任の打診に答える（"accept" | "decline"）
 */
export function answerCaptainOffer(G, choice, cfg = CONFIG) {
  const L = G.L;
  const p = L.players[G.heroId];
  const offer = pendingCaptainOffer(p);
  if (!offer) throw new Error("キャプテンの打診は届いていない");

  if (choice === "decline") {
    p.life.captainOffer = null;
    p.life.captainDeclinedYear = L.year;
    const res = ensureTeamCaptain(L, p.teamId, cfg);
    const keepName = res.captain ? res.captain.name : null;
    return {
      choice: "decline",
      accepted: false,
      news: [{
        type: "captain",
        action: "declined",
        text: keepName
          ? `キャプテン就任の打診を辞退した（${keepName}が引き続き務める）`
          : "キャプテン就任の打診を辞退した",
      }],
    };
  }

  if (choice !== "accept") throw new Error(`選べない：${choice}`);

  const prev = teamCaptain(L, p.teamId);
  clearTeamCaptains(L, p.teamId);
  p.captain = L.year;
  p.life.captainOffer = null;
  p.life.captainDeclinedYear = null;

  const teamShort = cfg.teams[p.teamId].nickname;
  const news = [{
    type: "captain",
    action: "appointed",
    prevName: prev ? prev.name : null,
    text: `${teamShort}のキャプテンに就任した！`,
  }];
  const bandNews = giveKeyItem(G, "captainBand", { from: `${teamShort}キャプテン就任` }, cfg);
  if (bandNews) news.push(bandNews);
  captainIssue(G, { action: "appointed", prevName: prev ? prev.name : null });
  return {
    choice: "accept",
    accepted: true,
    news,
  };
}

/** 未回答のまま週を越したときに打診を期限切れにする */
export function expireCaptainOffer(G, cfg = CONFIG) {
  const L = G.L;
  const p = L.players[G.heroId];
  const offer = pendingCaptainOffer(p);
  if (!offer) return [];
  p.life.captainOffer = null;
  p.life.captainDeclinedYear = L.year;
  ensureTeamCaptain(L, p.teamId, cfg);
  return [{
    type: "captain",
    action: "declined",
    text: "キャプテン就任の打診は返事をしないまま見送った",
  }];
}

/** トレード移籍時：主人公が旧球団のキャプテンなら外し、旧球団に後任を立てる */
export function stripCaptainOnTrade(G, fromTeamId, cfg = CONFIG) {
  const L = G.L;
  const p = L.players[G.heroId];
  const wasCap = isCaptain(p);
  const hadOffer = Boolean(pendingCaptainOffer(p));
  if (hadOffer) p.life.captainOffer = null;

  if (!wasCap) {
    ensureTeamCaptain(L, p.teamId, cfg);
    return [];
  }

  p.captain = null;
  if (p.life && p.life.captain) p.life.captain = null;
  const res = ensureTeamCaptain(L, fromTeamId, cfg);
  const nextName = res.captain ? res.captain.name : null;
  const news = [{
    type: "captain",
    action: "removed",
    nextName,
    text: nextName
      ? `移籍に伴い${cfg.teams[fromTeamId].nickname}のキャプテンを外れた（後任は${nextName}）`
      : `移籍に伴い${cfg.teams[fromTeamId].nickname}のキャプテンを外れた`,
  }];
  captainIssue(G, { action: "removed", nextName, teamId: fromTeamId });
  return news;
}

/**
 * キャプテン在任中の連敗ペナルティ：
 * チームが loseStreakThreshold（5連敗）以上になるとやる気が下がる（-3）。
 */
export function checkCaptainLoseStreak(G, cfg = CONFIG, peakStreak = 0) {
  const L = G.L;
  const p = L.players[G.heroId];
  const C = cfg.captain;
  if (!isCaptain(p)) return { triggered: false, streak: 0, delta: 0, news: [] };

  const curStreak = L.teams[p.teamId]?.rec?.loseStreak || 0;
  const streak = Math.max(peakStreak || 0, curStreak);
  if (streak < C.loseStreakThreshold) {
    return { triggered: false, streak, delta: 0, news: [] };
  }

  const before = p.life.motivation;
  p.life.motivation = clamp(before + C.loseStreakMotivation, cfg.motivation.min, cfg.motivation.max);
  const delta = p.life.motivation - before;
  return {
    triggered: true,
    streak,
    delta,
    news: [{
      type: "captain",
      action: "slump",
      streak,
      text: `チームの連敗（${streak}連敗）にキャプテンとして責任を感じ、やる気が下がった（${C.loseStreakMotivation}）`,
    }],
  };
}
