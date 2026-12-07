// 一軍・二軍の本拠地（県ID）と、その週にいる街の判定（2026-12-07 Gemini 作成、Claude が公開用に整理）
// 実在球団の一軍・二軍の並びと二軍球場の街の名前は data/private/team_prefs_2026.json（Git に入れない）。
// 実在データを読み込んだときは、読み込んだ球団データの homePref / farmPref を使う。
// 架空球団は config.teams[].city（と、あれば farmCity）から県IDにする。二軍の指定がなければ一軍と同じ県。

import { CONFIG } from "../config.js";
import { weekInfo, leagueDaysForWeek } from "../calendar.js";
import { isIntlWeek } from "./intl.js";

/** 県の名前・架空球団の街の名前 → 県ID */
export const CITY_TO_PREF_MAP = {"北海道": "hokkaido", "札幌": "hokkaido", "宮城": "miyagi", "仙台": "miyagi", "埼玉": "saitama", "千葉": "chiba", "東京": "tokyo", "神奈川": "kanagawa", "横浜": "kanagawa", "愛知": "aichi", "名古屋": "aichi", "大阪": "osaka", "兵庫": "hyogo", "神戸": "hyogo", "広島": "hiroshima", "山口": "yamaguchi", "福岡": "fukuoka", "新潟": "niigata", "静岡": "shizuoka", "愛媛": "ehime", "沖縄": "okinawa", "hiroshima": "hiroshima", "hyogo": "hyogo", "okinawa": "okinawa", "fukuoka": "fukuoka", "chiba": "chiba", "aichi": "aichi", "osaka": "osaka", "kanagawa": "kanagawa", "shizuoka": "shizuoka", "tokyo": "tokyo", "miyagi": "miyagi", "saitama": "saitama", "yamaguchi": "yamaguchi", "niigata": "niigata", "hokkaido": "hokkaido", "ehime": "ehime"};

/**
 * チームから一軍・二軍の本拠地の県IDを返す
 * 優先順位：1. team.homePref / team.farmPref（実在データ）　2. team.city / team.farmCity（架空球団）　3. "tokyo"
 */
export function getTeamPrefs(team, teamIndex = -1) {
  const fromCity = CITY_TO_PREF_MAP[team?.city] || CITY_TO_PREF_MAP[team?.home] || CITY_TO_PREF_MAP[team?.region] || null;
  const homePref = team?.homePref || fromCity || "tokyo";
  const farmPref = team?.farmPref || CITY_TO_PREF_MAP[team?.farmCity] || homePref;
  return { homePref, farmPref };
}

/**
 * その週に主人公が滞在している都道府県とホーム/遠征判定を返す
 * @param {object} params
 *   - teams: チーム一覧（配列または { [teamId]: team }）
 *   - hero: 主人公オブジェクト（teamId, level: "farm"|"bench"|"start"|"core"）
 *   - weekGames: その週の日程配列（要素は [homeTeamId, awayTeamId] または { home, away }）
 *   - farmOpponentTeamId?: 二軍戦の開催チームID（二軍日程が別管理の場合に渡す。省略時は weekGames を参照）
 *   - isOffseason?: オフ・試合なし週なら true
 *   - allStarPrefId?: オールスター選出週の場合の開催県ID
 */
export function resolveCurrentPref({
  teams,
  hero,
  weekGames = [],
  farmOpponentTeamId = null,
  isOffseason = false,
  allStarPrefId = null,
}) {
  const list = Array.isArray(teams) ? teams : Object.values(teams || {});
  const findTeam = (id) => {
    const idx = list.findIndex((t) => t?.id === id);
    return idx >= 0 ? { team: list[idx], idx } : { team: teams?.[id] || null, idx: -1 };
  };

  const my = findTeam(hero?.teamId);
  const myPrefs = getTeamPrefs(my.team, my.idx);
  const isFarm = hero?.level === "farm";
  const myHomePref = isFarm ? myPrefs.farmPref : myPrefs.homePref;

  // オフシーズンは本拠地（一軍本拠地）
  if (isOffseason) {
    return { prefId: myPrefs.homePref, isHome: true, isFarm };
  }

  // オールスター選出週
  if (allStarPrefId && !isFarm) {
    return { prefId: allStarPrefId, isHome: allStarPrefId === myPrefs.homePref, isFarm: false };
  }

  // 二軍で二軍戦の開催チームIDが直接渡された場合（ホームなら自チームID、アウェイなら相手チームID）
  if (isFarm && farmOpponentTeamId != null) {
    const host = findTeam(farmOpponentTeamId);
    const hostPrefs = getTeamPrefs(host.team, host.idx);
    return {
      prefId: hostPrefs.farmPref,
      isHome: hostPrefs.farmPref === myPrefs.farmPref,
      isFarm: true,
    };
  }

  // その週の日程から主人公チームが関わる試合の開催チームを集計（最多の開催地を採用）
  const hostCounts = {};
  for (const g of weekGames || []) {
    const homeId = Array.isArray(g) ? g[0] : g?.home ?? g?.homeId;
    const awayId = Array.isArray(g) ? g[1] : g?.away ?? g?.awayId;
    if (homeId !== hero?.teamId && awayId !== hero?.teamId) continue;
    hostCounts[homeId] = (hostCounts[homeId] || 0) + 1;
  }

  const entries = Object.entries(hostCounts);
  if (entries.length === 0) {
    return { prefId: myHomePref, isHome: true, isFarm };
  }

  // 最多試合数の開催チームを決定（同数なら自チームホーム優先）
  entries.sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    if (String(a[0]) === String(hero?.teamId)) return -1;
    if (String(b[0]) === String(hero?.teamId)) return 1;
    return 0;
  });

  const bestHostId = entries[0][0];
  const host = findTeam(
    typeof hero?.teamId === "number" ? Number(bestHostId) : bestHostId
  );
  const hostPrefs = getTeamPrefs(host.team, host.idx);
  const stayPref = isFarm ? hostPrefs.farmPref : hostPrefs.homePref;

  return {
    prefId: stayPref,
    isHome: stayPref === myHomePref,
    isFarm,
  };
}

/** 試合のない週か（オフ・キャンプ・自主トレ） */
export function isOutingNoGameWeek(G, cfg = CONFIG) {
  const info = weekInfo(G.week, cfg);
  const intl = isIntlWeek(G.L.year, G.week, cfg);
  return !intl && !info.games;
}

/** 現在のゲーム状態 G から、その週に主人公がいる街 { prefId, isHome, isFarm } を返す */
export function weekTown(G, cfg = CONFIG) {
  const cfgTeams = cfg?.teams || CONFIG.teams;
  const rawTeams = Array.isArray(G?.L?.teams) && G.L.teams.length ? G.L.teams : cfgTeams;
  const teams = rawTeams.map((t, i) => {
    const base = (t && cfgTeams[t.id]) || cfgTeams[i] || {};
    return { ...base, ...t };
  });

  const p = G.L.players[G.heroId];
  const isFarmHero = p.level === "farm" || p.life?.status === "farm" || p.life?.status === "ikusei";
  const hero = { teamId: p.teamId, level: isFarmHero ? "farm" : (p.life?.status || "bench") };

  const info = weekInfo(G.week, cfg);
  const intl = isIntlWeek(G.L.year, G.week, cfg);
  const isOffseason = !intl && !info.games;

  let weekGames = [];
  if (!isOffseason && (info.games === "league" || info.games === "interleague")) {
    const range = leagueDaysForWeek(G.week, cfg);
    if (range && Array.isArray(G.L.sched)) {
      for (let d = range[0]; d < range[1]; d++) {
        const dayGames = G.L.sched[d];
        if (Array.isArray(dayGames)) weekGames.push(...dayGames);
      }
    }
  }

  if (weekGames.length > 0) {
    const homeGames = [];
    const awayGames = [];
    for (const g of weekGames) {
      const h = Array.isArray(g) ? g[0] : g?.home ?? g?.homeId;
      const a = Array.isArray(g) ? g[1] : g?.away ?? g?.awayId;
      if (h === p.teamId) homeGames.push(g);
      else if (a === p.teamId) awayGames.push(g);
    }
    if (awayGames.length > homeGames.length) {
      const counts = {};
      let maxCount = 0;
      for (const g of awayGames) {
        const h = Array.isArray(g) ? g[0] : g?.home ?? g?.homeId;
        counts[h] = (counts[h] || 0) + 1;
        if (counts[h] > maxCount) maxCount = counts[h];
      }
      weekGames = maxCount >= 2 ? awayGames : [awayGames[(G.L.year + G.week) % awayGames.length]];
    }
  }

  return resolveCurrentPref({
    teams,
    hero,
    weekGames,
    isOffseason,
    allStarPrefId: null,
  });
}
