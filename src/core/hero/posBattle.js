// チーム内のポジション争い（T-052）。DOM は使わない（Node でも動く）。
// 起用の判定（reviewStatus / matchesRival）のしきい値は変えず、相手と勝敗の具合を見えるようにし、物語と選択を作る。
import { CONFIG, weeksPerYear } from "../config.js";
import { Rng } from "../rng.js";
import { weekInfo } from "../calendar.js";
import { clamp, battingRating, pitchingRating, OUTFIELD, OUTFIELD_ANY } from "../league/player.js";
import { buildLineup, positionValue, DH } from "../league/lineup.js";
import { teamPlayers } from "../league/season.js";
import { ops, era, f3 } from "../league/stats.js";
import { fitPitches } from "../league/pitches.js";
import { matchesRival, matchesRivalPitcher, decidePitchRole, lineOps } from "./trust.js";
import { addAbility } from "./abilities.js";
import { addExp, addShard } from "./upgrade.js";
import { managerOf, heroPosEvalBonus } from "../league/managers.js";
import { familyName } from "../names.js";
import { addAlbum } from "./album.js";

const isChasingStatus = (st) => st === "ikusei" || st === "farm" || st === "bench";
const isDefendingStatus = (st) => st === "starter" || st === "core";

function absWeek(year, week, cfg = CONFIG) {
  return (Math.max(1, year || 1) - 1) * weeksPerYear(cfg) + (week || 0);
}

function samePosition(playerPos, targetPos, cfg = CONFIG) {
  if (!targetPos || targetPos === DH) return true;
  if (playerPos === targetPos) return true;
  const ofAny = cfg.outfieldPos || OUTFIELD_ANY;
  if (playerPos === ofAny && OUTFIELD.includes(targetPos)) return true;
  if (targetPos === ofAny && OUTFIELD.includes(playerPos)) return true;
  return false;
}

function isEligibleHeroPitcher(p, cfg = CONFIG) {
  if (p.role !== "p") return true;
  const st = p.life?.status;
  if (isDefendingStatus(st)) return (p.life?.pitchRole || decidePitchRole(p, cfg)) === "sp";
  return decidePitchRole(p, cfg) === "sp";
}

function evalValue(player, pos, isPitcher, cfg = CONFIG) {
  if (!player) return 0;
  if (isPitcher) return pitchingRating(player);
  return pos === DH ? battingRating(player) : positionValue(player, pos, cfg);
}

function copyLine(src) {
  const s = src || {};
  return {
    pa: s.pa || 0, ab: s.ab || 0, h: s.h || 0, d: s.d || 0, t: s.t || 0, hr: s.hr || 0, bb: s.bb || 0,
    out: s.out || 0, er: s.er || 0, r: s.r || 0, g: s.g || 0,
  };
}

function snapPlayerStats(player) {
  return {
    s: copyLine(player?.s),
    fs: copyLine(player?.fs),
  };
}

function diffStats(cur, base) {
  const c = cur || {};
  const b = base || {};
  const out = {};
  for (const k of ["pa", "ab", "h", "d", "t", "hr", "bb", "out", "er", "r", "g"]) {
    out[k] = Math.max(0, (c[k] || 0) - (b[k] || 0));
  }
  return out;
}

function formatExpShort(gained, cfg = CONFIG) {
  const labels = cfg.expGrowth?.labels || {};
  const parts = [];
  for (const [k, v] of Object.entries(gained || {})) {
    if (v > 0) parts.push(`${labels[k] || k}+${v}`);
  }
  return parts.join(" ");
}

function addRivalAffinity(p, rivalId, amount, cfg = CONFIG) {
  if (!p?.life || rivalId == null || !amount) return 0;
  const maxAff = cfg.practice?.mates?.affinityMax ?? 100;
  if (p.life.mentor && p.life.mentor.id === rivalId) {
    p.life.mentor.affinity = clamp((p.life.mentor.affinity || 0) + amount, 0, cfg.events?.mentor?.full ?? maxAff);
    return p.life.mentor.affinity;
  }
  if (!p.life.mates || typeof p.life.mates !== "object") p.life.mates = {};
  p.life.mates[rivalId] = clamp((p.life.mates[rivalId] || 0) + amount, 0, maxAff);
  return p.life.mates[rivalId];
}

function boostRival(rival, amount, cfg = CONFIG) {
  if (!rival || !rival.ab || !(amount > 0)) return [];
  const keys = rival.role === "p" ? ["control", "breaking"] : ["contact", "fielding"];
  const moved = [];
  for (const k of keys) {
    const d = addAbility(rival, k, amount, cfg);
    if (d > 0) moved.push(cfg.ability?.names?.[k] || cfg.league?.pitcherNames?.[k] || k);
  }
  if (rival.role === "p" && moved.length) fitPitches(rival, cfg);
  return moved;
}

// ---------------------------------------------------------------- 相手選び

/**
 * 今の主人公のポジション争いの相手を見つける（DOM 不使用・G.rng 非消費）
 * @returns {{ rival: object, kind: "chase"|"defend", pos: string } | null}
 */
export function findBattleRival(L, p, cfg = CONFIG) {
  if (!L || !p || !p.life) return null;
  const B = cfg.posBattle;
  const st = p.life.status;
  if (!isChasingStatus(st) && !isDefendingStatus(st)) return null;

  if (p.role === "p") {
    if (!isEligibleHeroPitcher(p, cfg)) return null;
    if (isChasingStatus(st)) {
      const m = matchesRivalPitcher(L, p, cfg);
      if (m.role !== "sp" || !m.rival) return null;
      return { rival: m.rival, kind: "chase", pos: "先発" };
    }
    const R = cfg.league.roster;
    const pool = teamPlayers(L, p.teamId).filter((x) => x.role === "p" && x.teamId === p.teamId && !x.hero && !x.injured);
    const activeSp = pool
      .filter((x) => x.level === "active")
      .sort((a, b) => pitchingRating(b) + 0.25 * b.ab.stamina - (pitchingRating(a) + 0.25 * a.ab.stamina));
    let rot = activeSp.filter((x) => x.ab.stamina >= R.starterMinStamina).slice(0, Math.max(0, R.rotation - 1));
    if (rot.length < Math.max(0, R.rotation - 1)) rot = activeSp.slice(0, Math.max(0, R.rotation - 1));
    const rotIds = new Set(rot.map((x) => x.id));
    const nonRot = pool.filter((x) => !rotIds.has(x.id));
    let spPool = nonRot.filter((x) => x.pitchRole === "sp" || x.ab.stamina >= R.starterMinStamina);
    if (!spPool.length) spPool = nonRot.filter((x) => x.ab.stamina >= cfg.trust.pitch.spWishStamina);
    const heroV = pitchingRating(p);
    const cands = spPool.filter((x) => pitchingRating(x) >= heroV - B.defendMaxDiff);
    if (!cands.length) return null;
    const young = p.age >= B.generationHeroAge ? cands.filter((x) => x.age <= B.generationYoungAge) : [];
    const pickFrom = young.length ? young : cands;
    const rival = pickFrom.slice().sort((a, b) => pitchingRating(b) - pitchingRating(a) || a.id - b.id)[0];
    return rival ? { rival, kind: "defend", pos: "先発" } : null;
  }

  // 野手
  if (isChasingStatus(st)) {
    const m = matchesRival(L, p, cfg);
    if (!m.rival) return null;
    return { rival: m.rival, kind: "chase", pos: m.pos };
  }
  const pos = p.life.playPos || p.pos;
  const activeFielders = teamPlayers(L, p.teamId, "active").filter((x) => x.role === "f" && !x.injured);
  const lu = buildLineup(activeFielders, 0, cfg, { id: p.id, mode: "start", pos });
  const otherStarters = new Set(lu.lineup.filter((e) => e.p && e.p.id !== p.id).map((e) => e.p.id));
  const pool = teamPlayers(L, p.teamId).filter((x) => x.role === "f" && x.teamId === p.teamId && !x.hero && !x.injured && !otherStarters.has(x.id));
  const heroV = evalValue(p, pos, false, cfg);
  const cands = pool.filter((x) => samePosition(x.pos, pos, cfg) && evalValue(x, pos, false, cfg) >= heroV - B.defendMaxDiff);
  if (!cands.length) return null;
  const young = p.age >= B.generationHeroAge ? cands.filter((x) => x.age <= B.generationYoungAge) : [];
  const pickFrom = young.length ? young : cands;
  const rival = pickFrom.slice().sort((a, b) => evalValue(b, pos, false, cfg) - evalValue(a, pos, false, cfg) || a.id - b.id)[0];
  return rival ? { rival, kind: "defend", pos } : null;
}

function resetRivalState(pb, found, year, week, cfg = CONFIG) {
  if (found && found.rival) {
    pb.rivalId = found.rival.id;
    pb.rivalName = found.rival.name;
    pb.kind = found.kind;
    pb.pos = found.pos;
    pb.since = absWeek(year, week, cfg);
    pb.rivalSnap = [{ year: year || 1, week: week || 0, ...snapPlayerStats(found.rival) }];
  } else {
    pb.rivalId = null;
    pb.rivalName = null;
    pb.kind = null;
    pb.pos = null;
    pb.since = absWeek(year, week, cfg);
    pb.rivalSnap = [];
  }
}

function appendRivalSnap(pb, rival, year, week) {
  if (!pb || !rival) return;
  if (!Array.isArray(pb.rivalSnap)) pb.rivalSnap = [];
  if (pb.rivalSnap.length && pb.rivalSnap[0].year !== year) pb.rivalSnap = [];
  const last = pb.rivalSnap[pb.rivalSnap.length - 1];
  const entry = { year, week, ...snapPlayerStats(rival) };
  if (last && last.year === year && last.week === week) pb.rivalSnap[pb.rivalSnap.length - 1] = entry;
  else pb.rivalSnap.push(entry);
  if (pb.rivalSnap.length > 6) pb.rivalSnap.splice(0, pb.rivalSnap.length - 6);
}

/**
 * life.posBattle を保証する（古いセーブ互換・G.rng 非消費）
 */
export function ensurePosBattle(L, p, week = 0, cfg = CONFIG) {
  if (!p || !p.life) return null;
  const B = cfg.posBattle;
  const year = L?.year ?? 1;
  let pb = p.life.posBattle;
  if (!pb || typeof pb !== "object") {
    pb = {
      rivalId: null,
      rivalName: null,
      since: absWeek(year, week, cfg),
      kind: null,
      pos: null,
      events: [],
      cool: B.intervalMin,
      pending: null,
      showdown: null,
      injuryBoostWeek: null,
      rivalSnap: [],
      lastInjuredRivalId: null,
    };
    p.life.posBattle = pb;
  } else {
    if (!Array.isArray(pb.events)) pb.events = [];
    if (!Array.isArray(pb.rivalSnap)) pb.rivalSnap = [];
    if (typeof pb.cool !== "number") pb.cool = B.intervalMin;
    if (pb.since == null) pb.since = absWeek(year, week, cfg);
    if (pb.pending === undefined) pb.pending = null;
    if (pb.showdown === undefined) pb.showdown = null;
    if (pb.injuryBoostWeek === undefined) pb.injuryBoostWeek = null;
    if (pb.lastInjuredRivalId === undefined) pb.lastInjuredRivalId = null;
  }
  if (pb.rivalId == null && L) {
    resetRivalState(pb, findBattleRival(L, p, cfg), year, week, cfg);
  }
  return pb;
}

// ---------------------------------------------------------------- 評価・見立て

function currentBattleTarget(L, p, cfg = CONFIG) {
  if (!L || !p || !p.life) return null;
  if (p.role === "p" && !isEligibleHeroPitcher(p, cfg)) return null;
  const pb = p.life.posBattle;
  const expectedKind = isChasingStatus(p.life.status) ? "chase" : isDefendingStatus(p.life.status) ? "defend" : null;
  if (!expectedKind) return null;
  const stored = pb && pb.rivalId != null ? L.players?.[pb.rivalId] : null;
  if (stored && !stored.hero && !stored.injured && stored.teamId === p.teamId && pb.kind === expectedKind) {
    if ((p.role === "p" && stored.role === "p") || (p.role !== "p" && stored.role === "f")) {
      return { rival: stored, kind: pb.kind, pos: pb.pos || (p.role === "p" ? "先発" : (p.life.playPos || p.pos)) };
    }
  }
  return findBattleRival(L, p, cfg);
}

function heroRecentText(p, cfg = CONFIG) {
  const n = cfg.posBattle.recentWeeks;
  const all = Array.isArray(p.life?.recent) ? p.life.recent : [];
  const sameLv = all.filter((r) => r.level === p.level);
  const list = (sameLv.length ? sameLv : all).slice(-n);
  if (!list.length) return "出場なし";
  if (p.role === "p") {
    const sum = { out: 0, er: 0 };
    for (const r of list) { sum.out += r.out || 0; sum.er += r.er || 0; }
    return sum.out > 0 ? era(sum).toFixed(2) : "—";
  }
  const sum = { pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, bb: 0 };
  for (const r of list) for (const k in sum) sum[k] += r[k] || 0;
  return sum.pa > 0 ? f3(lineOps(sum)) : "—";
}

function rivalRecentText(L, rival, pb, cfg = CONFIG) {
  if (!rival) return "—";
  const key = rival.level === "active" ? "s" : "fs";
  const cur = rival[key] || {};
  const snaps = (pb?.rivalSnap || []).filter((x) => x.year === L.year);
  let line = null;
  if (snaps.length >= 2) {
    const idx = Math.max(0, snaps.length - 1 - cfg.posBattle.recentWeeks);
    const diff = diffStats(cur, snaps[idx][key]);
    if (rival.role === "p" ? diff.out > 0 : diff.pa > 0) line = diff;
  }
  if (!line) line = cur;
  if (rival.role === "p") return line.out > 0 ? era(line).toFixed(2) : "—";
  return line.pa > 0 ? f3(ops(line)) : "—";
}

function makeManagerView(kind, standing, p, pos, rival, managerName = null, isDisciple = false) {
  const nm = rival.name;
  const isP = p.role === "p";
  const prefix = managerName ? `${familyName(managerName)}監督` : "";
  const quote = (s) => `${prefix}${s}`;
  if (isDisciple && kind === "defend" && standing === "behind") {
    return quote(isP
      ? `「${nm}が急速に力を伸ばし、先発の座へ迫っている。師弟対決は見ものだな」`
      : `「教え子の${nm}が${pos}の定位置を脅かすまで育ってきた。師弟対決の正念場だぞ」`);
  }
  if (kind === "chase") {
    if (standing === "ahead") {
      return quote(p.level === "farm"
        ? `「力はもう一軍レベルだ。二軍で結果を出し続ければ呼ぶぞ」`
        : isP
          ? `「先発の力は${nm}と互角以上だ。ローテ入りも目の前だな」`
          : `「${pos}のレギュラーは目の前だ。このままアピールを続けろ」`);
    }
    if (standing === "even") {
      return quote(isP
        ? `「${nm}との差は紙一重だ。信頼と投球内容しだいで先発を任せる」`
        : `「${nm}といい勝負をしている。もうひと押しで定位置をつかめるぞ」`);
    }
    return quote(isP
      ? `「先発枠に入るには、まず${nm}に負けない力と結果を見せてくれ」`
      : `「いまの${pos}は${nm}が一歩前だ。練習と打席で差を詰めてこい」`);
  }
  if (standing === "ahead") {
    return quote(isP
      ? `「ローテの座は安定している。ただ、${nm}も虎視眈々と狙っているぞ」`
      : `「${pos}の定位置は譲らないな。${nm}の突き上げもいい刺激だ」`);
  }
  if (standing === "even") {
    return quote(isP
      ? `「${nm}が背後に迫っている。今週の登板しだいでは入れ替えもあるぞ」`
      : `「${nm}が調子を上げている。油断すれば定位置が入れ替わるぞ」`);
  }
  return quote(isP
    ? `「最近の内容がよくない。${nm}にローテの枠を譲ることになりかねないぞ」`
    : `「このままでは${nm}に定位置を奪われかねない。踏ん張りどころだ」`);
}

/**
 * 優勢・互角・劣勢と比べる画面のデータを返す（判定しきい値は reviewStatus / matchesRival と整合）
 */
export function battleStanding(L, p, cfg = CONFIG, curWeek = null) {
  const target = currentBattleTarget(L, p, cfg);
  if (!target) return null;
  const { rival, kind, pos } = target;
  const isPitcher = p.role === "p";
  const bonus = heroPosEvalBonus(p, isPitcher ? "先発" : pos, L?.year, cfg);
  const heroVal = Math.round((evalValue(p, pos, isPitcher, cfg) + bonus) * 10) / 10;
  const rivalVal = Math.round(evalValue(rival, pos, isPitcher, cfg) * 10) / 10;
  const diff = Math.round((heroVal - rivalVal) * 10) / 10;

  const T = cfg.trust;
  const S = cfg.posBattle.standing;
  const m = T.abilityMargin;
  const trust = p.life.trust || 0;
  const slump = p.life.slumpWeeks || 0;

  let standing;
  if (kind === "chase") {
    const abilityOk = diff >= -m;
    if (abilityOk && (trust >= T.toStarter || (trust >= T.toStarter - S.aheadTrustMargin && diff >= m))) {
      standing = "ahead";
    } else if ((abilityOk && (trust >= T.toBench || diff >= m)) || (!abilityOk && trust >= T.toStarter && diff >= -S.evenGap)) {
      standing = "even";
    } else {
      standing = "behind";
    }
  } else {
    if (trust < T.starterDown || (slump >= 1 && diff < m) || (diff < -m && trust < T.toCore)) {
      standing = "behind";
    } else if (trust >= T.toStarter && diff >= m && slump === 0) {
      standing = "ahead";
    } else {
      standing = "even";
    }
  }

  const standingLabel = standing === "ahead" ? "優勢" : standing === "even" ? "互角" : "劣勢";
  const pb = p.life.posBattle;
  const weeks = curWeek != null && pb?.since != null ? Math.max(1, absWeek(L.year, curWeek, cfg) - pb.since + 1) : 1;
  const mgr = managerOf(L, p.teamId);
  const isDisciple = !!(p?.life?.disciple && rival && p.life.disciple.id === rival.id);

  return {
    rival,
    kind,
    pos,
    isDisciple,
    posLabel: isPitcher ? "先発" : pos,
    valLabel: isPitcher ? "投手評価" : pos === DH ? "打撃評価" : `${pos}評価`,
    metricLabel: isPitcher ? "防御率" : "OPS",
    heroVal,
    rivalVal,
    diff,
    heroRecentText: heroRecentText(p, cfg),
    rivalRecentText: rivalRecentText(L, rival, pb, cfg),
    standing,
    standingLabel,
    managerName: mgr?.name || null,
    managerStyle: mgr?.style || null,
    viewText: makeManagerView(kind, standing, p, pos, rival, mgr?.name || null, isDisciple),
    weeks,
    showdownActive: !!(pb && pb.showdown),
  };
}

// ---------------------------------------------------------------- 5つのできごと

const EVENTS = {
  rivalHot: {
    title: "ライバルの好調",
    ok: () => true,
    make(G, target) {
      const r = target.rival;
      const what = r.role === "p" ? "キレのある球を連発" : "連日の快音で好調をアピール";
      return {
        text: `${target.pos}を争う${r.name}が、${what}している。このまま引き離されるわけにはいかないが…`,
        choices: [
          { id: "extra", label: "負けじと居残り練習", sub: "経験点が増える。そのぶん疲れが少し増える" },
          { id: "pace", label: "自分のペースを守る", sub: "焦らず調整して、やる気が少し上がる" },
        ],
        safe: "pace",
      };
    },
    answer(G, d, choice, cfg) {
      const p = G.L.players[G.heroId], C = cfg.posBattle.rivalHot;
      if (choice === "extra") {
        p.life.fatigue = clamp(p.life.fatigue + C.fatigue, 0, 100);
        const gained = addExp(p, p.role === "p" ? C.expP : C.expF, 1, cfg);
        const txt = formatExpShort(gained, cfg);
        return [{ type: "posBattle", rivalId: d.rivalId, text: `${d.rivalName}に負けじと居残り練習（${txt ? `${txt}・` : ""}疲労 +${C.fatigue}）` }];
      }
      p.life.motivation = clamp(p.life.motivation + C.motivation, cfg.motivation.min, cfg.motivation.max);
      return [{ type: "posBattle", rivalId: d.rivalId, text: `${d.rivalName}の好調にも動じず自分のペースを守った（やる気 +${C.motivation}）` }];
    },
  },

  talk: {
    title: "ライバルとの会話",
    ok: () => true,
    make(G, target) {
      const r = target.rival;
      const topic = r.role === "p" ? "配球やフォームの感覚" : "打席でのタイミングや守備のコツ";
      return {
        text: `練習の合間、${r.name}から声をかけられた。「${topic}、少し情報交換しませんか？」`,
        choices: [
          { id: "share", label: "教え合う", sub: "経験点と絆のかけらを得る。相手の能力も少し上がる" },
          { id: "distance", label: "ライバルとして一線を引く", sub: "ライバル心を燃やして、やる気が上がる" },
        ],
        safe: "distance",
      };
    },
    answer(G, d, choice, cfg) {
      const p = G.L.players[G.heroId], C = cfg.posBattle.talk;
      const r = G.L.players[d.rivalId];
      if (choice === "share") {
        const gained = addExp(p, p.role === "p" ? C.expP : C.expF, 1, cfg);
        addShard(p, "bond", "s", C.bondShards);
        addRivalAffinity(p, d.rivalId, C.affinity, cfg);
        if (r) boostRival(r, C.rivalGain, cfg);
        const txt = formatExpShort(gained, cfg);
        return [{ type: "posBattle", rivalId: d.rivalId, text: `${d.rivalName}と技術や感覚を教え合った（${txt ? `${txt}・` : ""}絆のかけら小+${C.bondShards}・${d.rivalName}も成長）` }];
      }
      p.life.motivation = clamp(p.life.motivation + C.motivation, cfg.motivation.min, cfg.motivation.max);
      return [{ type: "posBattle", rivalId: d.rivalId, text: `${d.rivalName}とはライバルとして一線を引いた（やる気 +${C.motivation}）` }];
    },
  },

  showdown: {
    title: "監督の直接対決",
    ok(G, target, info) {
      const p = G.L.players[G.heroId];
      if (p.level !== "active") return false;
      const next = weekInfo(G.week + 1);
      const isSeason = (g) => g === "league" || g === "interleague";
      return isSeason(info.games) && G.week + 1 < weeksPerYear() && isSeason(next.games);
    },
    make(G, target, cfg = CONFIG) {
      const r = target.rival;
      const metric = G.L.players[G.heroId].role === "p" ? "防御率" : "OPS";
      return {
        text: `監督に呼ばれた。「次の週は日替わりで${r.name}とお前を比べてみる」。${metric}で上回れば、大きく評価が動く`,
        choices: [
          { id: "allOut", label: "全力でアピールする", sub: `今週の直接対決へ。やる気 +${cfg.posBattle.showdown.allOutMotivation}、少し疲れる` },
          { id: "steady", label: "普段通りで臨む", sub: "気負わず今週の直接対決に挑む" },
        ],
        safe: "steady",
      };
    },
    answer(G, d, choice, cfg) {
      const p = G.L.players[G.heroId], C = cfg.posBattle.showdown;
      const r = G.L.players[d.rivalId];
      const pb = ensurePosBattle(G.L, p, G.week, cfg);
      if (choice === "allOut") {
        p.life.motivation = clamp(p.life.motivation + C.allOutMotivation, cfg.motivation.min, cfg.motivation.max);
        p.life.fatigue = clamp(p.life.fatigue + C.allOutFatigue, 0, 100);
      }
      pb.showdown = {
        year: G.L.year,
        week: G.week,
        rivalId: d.rivalId,
        rivalName: d.rivalName,
        pos: d.pos,
        rivalLevel: r ? r.level : "active",
        rivalStart: snapPlayerStats(r),
      };
      return [{
        type: "posBattle",
        rivalId: d.rivalId,
        text: choice === "allOut"
          ? `${d.rivalName}との直接対決へ気合を入れた（やる気 +${C.allOutMotivation}・今週の成績で勝負）`
          : `${d.rivalName}との直接対決に普段通りで臨む（今週の成績で勝負）`,
      }];
    },
  },

  rivalInjury: {
    title: "ライバルの離脱",
    ok: () => false, // 相手が実際にケガをしたときだけ発火
    make(G, target) {
      const r = target.rival;
      return {
        text: `${target.pos}を争ってきた${r.name}が、ケガで戦列を離れたとの知らせが入った…`,
        choices: [
          { id: "chance", label: "チャンスと思う", sub: "今週の試合で信頼の上がり方が増える" },
          { id: "visit", label: "見舞いに行く", sub: "相手との親密度とやる気が上がり、新聞の小さな話題になる" },
        ],
        safe: "visit",
      };
    },
    answer(G, d, choice, cfg) {
      const p = G.L.players[G.heroId], C = cfg.posBattle.rivalInjury;
      const pb = ensurePosBattle(G.L, p, G.week, cfg);
      if (choice === "chance") {
        pb.injuryBoostWeek = { year: G.L.year, week: G.week };
        return [{ type: "posBattle", rivalId: d.rivalId, text: `${d.rivalName}の離脱を好機と捉え、試合でのアピールを誓った` }];
      }
      addRivalAffinity(p, d.rivalId, C.affinity, cfg);
      p.life.motivation = clamp(p.life.motivation + C.motivation, cfg.motivation.min, cfg.motivation.max);
      p.life.paperPosBattleVisit = { rivalName: d.rivalName, pos: d.pos };
      return [{ type: "posBattle", rivalId: d.rivalId, text: `離脱した${d.rivalName}を見舞った（親密度 +${C.affinity}・やる気 +${C.motivation}）` }];
    },
  },

  generation: {
    title: "世代交代の波",
    ok(G, target, info, cfg) {
      const p = G.L.players[G.heroId], B = cfg.posBattle;
      const r = target.rival;
      return target.kind === "defend" && p.age >= B.generationHeroAge && r.age <= B.generationYoungAge && p.life.mentored?.id !== r.id;
    },
    make(G, target) {
      const r = target.rival;
      return {
        text: `若手の${r.name}（${r.age}歳）が頭を下げてきた。「${target.pos}のコツを、ぜひ教えてください！」`,
        choices: [
          { id: "teach", label: "教える", sub: "若手が伸びて絆のかけら（大）を得る。引退後の道にもつながる" },
          { id: "keep", label: "まだ譲らない", sub: "ベテランの意地を見せて、やる気が大きく上がる" },
        ],
        safe: "keep",
      };
    },
    answer(G, d, choice, cfg) {
      const p = G.L.players[G.heroId], C = cfg.posBattle.generation;
      const r = G.L.players[d.rivalId];
      if (choice === "teach") {
        if (r) boostRival(r, C.rivalGain, cfg);
        addShard(p, "bond", "l", C.bondShardsL);
        addRivalAffinity(p, d.rivalId, C.affinity, cfg);
        p.life.mentored = { id: d.rivalId, name: d.rivalName, year: G.L.year, pos: d.pos };
        addAlbum(p, {
          year: G.L.year,
          age: p.age,
          week: G.week ?? 20,
          kind: "generation",
          title: `${familyName(p.name)}、若手・${familyName(d.rivalName)}に技を託す`,
          text: `${d.pos}の経験を惜しみなく伝え、次の世代へバトンをつないだ。`,
        }, cfg);
        return [{ type: "posBattle", rivalId: d.rivalId, text: `若手の${d.rivalName}に自分の経験を伝えた（絆のかけら大+${C.bondShardsL}・${d.rivalName}が成長）` }];
      }
      p.life.motivation = clamp(p.life.motivation + C.keepMotivation, cfg.motivation.min, cfg.motivation.max);
      addAlbum(p, {
        year: G.L.year,
        age: p.age,
        week: G.week ?? 20,
        kind: "generation",
        title: `${familyName(p.name)}、${d.pos}の定位置を死守する決意`,
        text: `若手の突き上げを受け、「この座はまだ譲らない」と闘志を燃やした。`,
      }, cfg);
      return [{ type: "posBattle", rivalId: d.rivalId, text: `「この座はまだ譲らない」と${d.rivalName}の前で闘志を燃やした（やる気 +${C.keepMotivation}）` }];
    },
  },
};

/** 未回答のポジション争いのできごと（なければ null） */
export const pendingPosBattle = (p) => (p?.life?.posBattle?.pending?.pending ? p.life.posBattle.pending : null);

export const posBattleTitle = (d) => EVENTS[d?.kind]?.title || "ポジション争い";

function buildPendingEvent(G, kind, rival, pos, battleKind, week, cfg) {
  const def = EVENTS[kind];
  const made = def.make(G, { rival, pos, kind: battleKind }, cfg);
  return {
    kind,
    year: G.L.year,
    week,
    rivalId: rival.id,
    rivalName: rival.name,
    pos,
    battleKind,
    pending: true,
    ...made,
  };
}

/**
 * ポジション争いのできごとに答える
 * @returns {Array} できごと配列
 */
export function answerPosBattle(G, choice, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const d = pendingPosBattle(p);
  if (!d) throw new Error("ポジション争いのできごとはない");
  if (!d.choices.some((c) => c.id === choice)) throw new Error(`選べない：${choice}`);
  const pb = ensurePosBattle(G.L, p, G.week, cfg);
  d.pending = false;
  pb.pending = null;
  const news = EVENTS[d.kind].answer(G, d, choice, cfg);
  pb.events = (pb.events || []).concat({ year: d.year, week: d.week, kind: d.kind, choice }).slice(-30);
  return news;
}

// ---------------------------------------------------------------- 週の開始・決着・終了

/** 週の始まり：未回答のできごとがあれば無難なほうで解決する */
export function startWeekPosBattle(G, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const d = pendingPosBattle(p);
  if (!d) return [];
  const news = answerPosBattle(G, d.safe, cfg);
  return [{ type: "posBattle", rivalId: d.rivalId, text: `「${posBattleTitle(d)}」は決めきれないまま…` }, ...news];
}

function resolveShowdown(G, perf, trust, cfg) {
  const p = G.L.players[G.heroId];
  const pb = p.life.posBattle;
  const sd = pb?.showdown;
  if (!sd) return [];
  if (absWeek(G.L.year, G.week, cfg) < absWeek(sd.year, sd.week, cfg)) return [];
  pb.showdown = null;

  const C = cfg.posBattle.showdown;
  const T = cfg.trust;
  const isP = p.role === "p";
  const r = G.L.players[sd.rivalId];
  const hLine = (perf?.active && (isP ? perf.active.out > 0 : perf.active.pa > 0)) ? perf.active : perf?.farm;
  const rCur = r ? (sd.rivalLevel === "farm" ? r.fs : r.s) : null;
  const rLine = rCur ? diffStats(rCur, sd.rivalStart) : null;

  const heroPlayed = !!(hLine && (isP ? hLine.out > 0 : hLine.pa > 0));
  if (!heroPlayed) {
    return [{ type: "posBattle", rivalId: sd.rivalId, showdown: "none", text: `${sd.rivalName}との直接対決は出番がなく引き分けに終わった` }];
  }

  const rivalPlayed = !!(rLine && (isP ? rLine.out > 0 : rLine.pa > 0));
  let won = false;
  let draw = false;
  let detail = "";

  if (isP) {
    const hVal = era(hLine);
    const rVal = rivalPlayed ? era(rLine) : T.pitch.leagueRA9;
    if (Math.abs(hVal - rVal) < 0.01) draw = true;
    else won = hVal < rVal;
    detail = `防御率 ${hVal.toFixed(2)} vs ${rivalPlayed ? rVal.toFixed(2) : `${rVal.toFixed(2)}（平均）`}`;
  } else {
    const hVal = lineOps(hLine);
    const rVal = rivalPlayed ? ops(rLine) : T.leagueOps;
    if (Math.abs(hVal - rVal) < 0.001) draw = true;
    else won = hVal > rVal;
    detail = `OPS ${f3(hVal)} vs ${rivalPlayed ? f3(rVal) : `${f3(rVal)}（平均）`}`;
  }

  let trustDelta = draw ? C.drawTrust : won ? C.winTrust : C.loseTrust;
  if (trustDelta) {
    const before = p.life.trust;
    p.life.trust = clamp(p.life.trust + trustDelta, T.min, T.max);
    const actual = Math.round((p.life.trust - before) * 10) / 10;
    if (trust && actual) {
      trust.delta = Math.round((trust.delta + actual) * 10) / 10;
      trust.reasons.push({ text: `直接対決（${won ? "勝利" : draw ? "互角" : "敗戦"}）`, value: actual });
    }
  }
  if (won) p.life.motivation = clamp(p.life.motivation + C.winMotivation, cfg.motivation.min, cfg.motivation.max);

  const isDisciple = !!(p.life?.disciple && sd.rivalId != null && p.life.disciple.id === sd.rivalId);
  const text = won
    ? `直接対決で${sd.rivalName}に競り勝った！（${detail}・信頼度 +${C.winTrust}）`
    : draw
      ? `直接対決は${sd.rivalName}と互角の勝負（${detail}・信頼度 +${C.drawTrust}）`
      : isDisciple
        ? `師弟対決は弟子・${sd.rivalName}に軍配…悔しさと同時に頼もしさも感じた（${detail}・信頼度 ${C.loseTrust}）`
        : `直接対決は${sd.rivalName}に軍配…（${detail}・信頼度 ${C.loseTrust}）`;
  return [{ type: "posBattle", rivalId: sd.rivalId, showdown: won ? "win" : draw ? "draw" : "lose", text }];
}

/**
 * 週末の信頼度直後・起用見直し前に呼ぶ：直接対決の決着とケガ好機ボーナスを適用
 */
export function resolvePosBattleWeek(G, perf, trust, rep, info, cfg = CONFIG) {
  const p = G.L.players[G.heroId];
  const pb = ensurePosBattle(G.L, p, G.week, cfg);
  const news = [];

  if (pb.injuryBoostWeek) {
    const bw = pb.injuryBoostWeek;
    if (bw.year === G.L.year && bw.week === G.week) {
      const appeared = (rep?.batGames || 0) + (rep?.pitchGames || 0) > 0;
      if (appeared && trust && trust.delta > 0) {
        const C = cfg.posBattle.rivalInjury;
        const extra = Math.max(C.minBonus, Math.round(trust.delta * (C.trustMul - 1) * 10) / 10);
        const before = p.life.trust;
        p.life.trust = clamp(p.life.trust + extra, cfg.trust.min, cfg.trust.max);
        const actual = Math.round((p.life.trust - before) * 10) / 10;
        if (actual > 0) {
          trust.delta = Math.round((trust.delta + actual) * 10) / 10;
          trust.reasons.push({ text: "ライバル不在の好機", value: actual });
          news.push({ type: "posBattle", text: `ライバル不在の試合でしっかりアピールした（信頼度さらに +${actual}）` });
        }
      }
      pb.injuryBoostWeek = null;
    } else if (absWeek(G.L.year, G.week, cfg) > absWeek(bw.year, bw.week, cfg)) {
      pb.injuryBoostWeek = null;
    }
  }

  news.push(...resolveShowdown(G, perf, trust, cfg));
  return news;
}

function rivalStillValid(L, p, pb, rival, cfg = CONFIG) {
  if (!rival || rival.hero || rival.teamId !== p.teamId || rival.injured) return false;
  const st = p.life.status;
  if (p.role === "p") {
    if (!isEligibleHeroPitcher(p, cfg) || rival.role !== "p") return false;
    if (pb.kind === "chase") {
      if (!isChasingStatus(st)) return false;
      const m = matchesRivalPitcher(L, p, cfg);
      return m.role === "sp" && m.rival && m.rival.id === rival.id;
    }
    if (pb.kind === "defend") {
      if (!isDefendingStatus(st)) return false;
      return pitchingRating(rival) >= pitchingRating(p) - (cfg.posBattle.defendMaxDiff + cfg.posBattle.defendKeepBuffer);
    }
    return false;
  }
  if (rival.role !== "f") return false;
  if (pb.kind === "chase") {
    if (!isChasingStatus(st)) return false;
    const m = matchesRival(L, p, cfg);
    return !!m.rival && m.rival.id === rival.id;
  }
  if (pb.kind === "defend") {
    if (!isDefendingStatus(st)) return false;
    const pos = p.life.playPos || p.pos;
    if (!samePosition(rival.pos, pos, cfg)) return false;
    return evalValue(rival, pos, false, cfg) >= evalValue(p, pos, false, cfg) - (cfg.posBattle.defendMaxDiff + cfg.posBattle.defendKeepBuffer);
  }
  return false;
}

/**
 * 週末のポジション争いの更新：決着ニュース・相手の選び直し・できごとの発生
 */
export function weeklyPosBattle(G, rep, rng, cfg = CONFIG, opts = {}) {
  const L = G.L, p = L.players[G.heroId];
  const pb = ensurePosBattle(L, p, G.week, cfg);
  const info = opts.info || weekInfo(G.week, cfg);
  const useRng = rng || Rng.fromSeed(`${G.seed}-pb-${L.year}-${G.week}`);
  const C = cfg.posBattle;
  const news = [];

  // テスト等から直接呼ばれた場合の直接対決フォールバック
  if (pb.showdown && opts.perf && absWeek(L.year, G.week, cfg) >= absWeek(pb.showdown.year, pb.showdown.week, cfg)) {
    news.push(...resolveShowdown(G, opts.perf, opts.trust || null, cfg));
  }

  // 1. 起用の変化による決着判定
  const st = opts.status || null;
  if (st && pb.rivalId != null) {
    const weeks = Math.max(1, absWeek(L.year, G.week, cfg) - (pb.since ?? absWeek(L.year, G.week, cfg)) + 1);
    if (pb.kind === "chase" && isChasingStatus(st.from) && isDefendingStatus(st.to)) {
      const rName = pb.rivalName || L.players[pb.rivalId]?.name || "ライバル";
      const posLabel = pb.pos || (p.role === "p" ? "先発" : p.pos);
      pb.wins = (pb.wins || 0) + 1;
      p.life.paperPosBattle = { outcome: "won", rivalName: rName, pos: posLabel, weeks };
      addAlbum(p, {
        year: L.year,
        age: p.age,
        week: G.week ?? 20,
        kind: "posBattleWin",
        title: `${familyName(p.name)}、${posLabel}の定位置を奪取！`,
        text: `${weeks}週間に及んだ${rName}との争いを制し、レギュラーの座をつかみ取った。`,
      }, cfg);
      news.push({
        type: "posBattle",
        rivalId: pb.rivalId,
        outcome: "won",
        text: `${weeks}週間に及んだ${rName}との${posLabel}争いを制した！`,
      });
      pb.pending = null;
      resetRivalState(pb, findBattleRival(L, p, cfg), L.year, G.week, cfg);
    } else if (pb.kind === "defend" && isDefendingStatus(st.from) && isChasingStatus(st.to)) {
      const rName = pb.rivalName || L.players[pb.rivalId]?.name || "ライバル";
      const posLabel = pb.pos || (p.role === "p" ? "先発" : p.pos);
      const isDisciple = !!(p.life?.disciple && p.life.disciple.id === pb.rivalId);
      const motDelta = isDisciple ? (C.discipleLossMotivation ?? 0) : (C.lossMotivation ?? -5);
      if (motDelta !== 0) {
        p.life.motivation = clamp((p.life.motivation ?? 50) + motDelta, cfg.motivation.min, cfg.motivation.max);
      }
      p.life.paperPosBattle = { outcome: "lost", rivalName: rName, pos: posLabel, weeks, ...(isDisciple ? { isDisciple: true } : {}) };
      news.push({
        type: "posBattle",
        rivalId: pb.rivalId,
        outcome: "lost",
        ...(isDisciple ? { isDisciple: true } : {}),
        text: isDisciple
          ? `師弟対決の末、弟子・${rName}に${posLabel}の座を譲った…悔しさはあるが、ここまで育ってくれたことが誇らしい`
          : `${weeks}週間続いた${rName}との${posLabel}争いに敗れ、立場を明け渡した…`,
      });
      pb.pending = null;
      resetRivalState(pb, findBattleRival(L, p, cfg), L.year, G.week, cfg);
    }
  }

  // 2. 現在の相手の有効性確認（ケガ・移籍・引退・能力差など）
  const curRival = pb.rivalId != null ? L.players[pb.rivalId] : null;
  if (pb.rivalId != null) {
    if (curRival && curRival.teamId === p.teamId && curRival.injured) {
      if (!pb.pending && pb.lastInjuredRivalId !== curRival.id) {
        pb.pending = buildPendingEvent(G, "rivalInjury", curRival, pb.pos || (p.role === "p" ? "先発" : p.pos), pb.kind, G.week, cfg);
        pb.lastInjuredRivalId = curRival.id;
        pb.cool = useRng.int(C.intervalMin, C.intervalMax);
        news.push({ type: "posBattle", rivalId: curRival.id, text: `ライバルの${curRival.name}がケガで離脱（ホームから対応を選ぶ）` });
      }
      resetRivalState(pb, findBattleRival(L, p, cfg), L.year, G.week, cfg);
    } else if (!rivalStillValid(L, p, pb, curRival, cfg)) {
      if (pb.pending && pb.pending.rivalId === pb.rivalId && pb.pending.kind !== "rivalInjury") pb.pending = null;
      resetRivalState(pb, findBattleRival(L, p, cfg), L.year, G.week, cfg);
    }
  } else {
    resetRivalState(pb, findBattleRival(L, p, cfg), L.year, G.week, cfg);
  }

  // 3. 相手がいればスナップ更新・できごとの抽選
  const activeRival = pb.rivalId != null ? L.players[pb.rivalId] : null;
  if (activeRival) {
    appendRivalSnap(pb, activeRival, L.year, G.week);
    if (!activeRival.injured && pb.lastInjuredRivalId === activeRival.id) pb.lastInjuredRivalId = null;

    const inactivePhase = ["offseason", "selfTraining", "postseason"].includes(info.phase.id);
    if (!G.retired && !p.life.injury && !pb.pending && !pb.showdown && !inactivePhase) {
      if (pb.cool > 0) {
        pb.cool--;
      } else {
        const target = { rival: activeRival, pos: pb.pos || (p.role === "p" ? "先発" : p.pos), kind: pb.kind };
        const cand = ["rivalHot", "talk", "showdown", "generation"].filter((k) => EVENTS[k].ok(G, target, info, cfg));
        if (cand.length) {
          const kind = cand[useRng.weighted(cand.map((k) => C.weights?.[k] || 1))];
          pb.pending = buildPendingEvent(G, kind, activeRival, target.pos, target.kind, G.week, cfg);
          pb.cool = useRng.int(C.intervalMin, C.intervalMax);
          news.push({ type: "posBattle", rivalId: activeRival.id, text: `ポジション争い：${EVENTS[kind].title}（ホームから選ぶ）` });
        }
      }
    }
  }

  return news;
}

/** 年末オフ後に、引退・移籍などで失効した相手を静かに選び直す */
export function syncPosBattleAfterOffseason(G, cfg = CONFIG) {
  const L = G.L, p = L.players[G.heroId];
  if (!p?.life) return;
  const pb = ensurePosBattle(L, p, 0, cfg);
  const cur = pb.rivalId != null ? L.players[pb.rivalId] : null;
  if (!rivalStillValid(L, p, pb, cur, cfg)) {
    pb.pending = null;
    pb.showdown = null;
    resetRivalState(pb, findBattleRival(L, p, cfg), L.year, 0, cfg);
  } else {
    pb.rivalSnap = [{ year: L.year, week: 0, ...snapPlayerStats(cur) }];
  }
}
