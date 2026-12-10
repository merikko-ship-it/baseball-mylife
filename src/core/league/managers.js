// 監督と、監督の交代（T-055）。DOM は使わない（Node でも動く）。
// 本筋の G.rng / リーグ rng は消費せず、派生シード（Rng.fromSeed）で決定する。
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { randomName } from "./names.js";
import { clamp } from "./player.js";
import { DH } from "./lineup.js";
import { familyName } from "../names.js";
import { addAlbum } from "../hero/album.js";

export const MANAGER_STYLE_IDS = ["youth", "veteran", "offense", "defense", "pitching", "practice"];

const round1 = (v) => Math.round(v * 10) / 10;

function decidePitchRoleLocal(p, cfg = CONFIG) {
  const P = cfg.trust?.pitch || {};
  const w = p.life?.roleWish;
  if (w === "sp" && (p.life?.trust ?? 0) >= (P.wishTrust ?? 55) && (p.ab?.stamina ?? 0) >= (P.spWishStamina ?? 45)) return "sp";
  if (w === "rp" && (p.life?.trust ?? 0) >= (P.wishTrust ?? 55)) return "rp";
  return (p.ab?.stamina ?? 0) >= (P.spStamina ?? 55) ? "sp" : "rp";
}

/** スタイル定義を返す */
export function managerStyleDef(styleId, cfg = CONFIG) {
  const styles = cfg?.managers?.styles || CONFIG.managers.styles;
  return styles[styleId] || styles.youth;
}

/** スタイルの日本語名 */
export function managerStyleName(styleId, cfg = CONFIG) {
  return managerStyleDef(styleId, cfg)?.name || "若手重視";
}

/** 球団の現在の監督（いなければ null） */
export function managerOf(L, teamId) {
  if (!L || !L.managers || teamId == null) return null;
  return L.managers[teamId] || null;
}

/** 監督の在任年数（since 年目を 1年目として数える） */
export function managerTenure(mgr, year) {
  if (!mgr) return 1;
  return Math.max(1, (year || 1) - (mgr.since || 1) + 1);
}

/** 顔アイコン用の決定論的シード（同じ監督なら同じ顔になる） */
export function managerFaceSeed(mgr, teamId = 0) {
  if (!mgr) return `manager-${teamId}`;
  return `manager-${teamId}-${mgr.name || "m"}-${mgr.since || 1}`;
}

function fallbackLeagueSeed(L) {
  const teams = L?.teams || [];
  const firstIds = teams.map((t) => `${t.id}:${t.players?.[0] ?? 0}`).join(",");
  return `league-${L?.year || 1}-${firstIds}`;
}

/** 監督を1人作る */
export function createManager(rng, opts = {}, cfg = CONFIG) {
  const M = cfg?.managers || CONFIG.managers;
  const order = M.styleOrder || MANAGER_STYLE_IDS;
  const [minAge, maxAge] = M.ageRange || [45, 62];
  const name = opts.name || randomName(rng, "male");
  const style = opts.style && M.styles?.[opts.style] ? opts.style : rng.pick(order);
  const age = Number.isFinite(opts.age) ? opts.age : rng.int(minAge, maxAge);
  const since = opts.since ?? 1;
  const mgr = { name, style, since, age };
  if (opts.fromPlayerId != null) mgr.fromPlayerId = opts.fromPlayerId;
  if (opts.parentJunior) mgr.parentJunior = true;
  return mgr;
}

/** 全12球団の監督を初期化する（本筋 rng 非消費） */
export function initManagers(L, cfg = CONFIG, seed = null, legacy = null) {
  if (!L || !Array.isArray(L.teams)) return {};
  const baseSeed = seed || L.seed || fallbackLeagueSeed(L);
  const year = L.year || 1;
  L.managers = {};
  if (legacy && legacy.parentTeamId != null) {
    L.legacyParentTeamId = legacy.parentTeamId;
    if (legacy.parentName) L.legacyParentName = legacy.parentName;
  }
  for (const T of L.teams) {
    const mRng = Rng.fromSeed(`${baseSeed}-managers-init-${T.id}`);
    L.managers[T.id] = createManager(mRng, { since: year }, cfg);
    if (legacy && legacy.parentTeamId != null && T.id === legacy.parentTeamId) {
      const lRng = Rng.fromSeed(`${baseSeed}-managers-legacy-${T.id}`);
      if (lRng.chance(cfg?.legacy?.parentJuniorManagerChance ?? 0.25)) {
        L.managers[T.id].parentJunior = true;
      }
    }
  }
  return L.managers;
}

/** 欠けている球団の監督を補完する（古いセーブ読込用・rng 非消費） */
export function ensureManagers(L, cfg = CONFIG, seed = null) {
  if (!L || !Array.isArray(L.teams)) return null;
  if (!L.managers || typeof L.managers !== "object") L.managers = {};
  const baseSeed = seed || L.seed || fallbackLeagueSeed(L);
  const year = L.year || 1;
  for (const T of L.teams) {
    if (!L.managers[T.id] || !L.managers[T.id].name) {
      const mRng = Rng.fromSeed(`${baseSeed}-managers-ensure-${T.id}-${year}`);
      L.managers[T.id] = createManager(mRng, { since: year }, cfg);
    } else {
      const m = L.managers[T.id];
      if (!cfg?.managers?.styles?.[m.style]) m.style = (cfg?.managers?.styleOrder || MANAGER_STYLE_IDS)[0];
      if (!Number.isFinite(m.since)) m.since = year;
      if (!Number.isFinite(m.age)) m.age = 52;
    }
  }
  return L.managers;
}

/** オフの年明けに監督の年齢を +1 */
export function ageManagers(L) {
  if (!L || !L.managers) return;
  for (const m of Object.values(L.managers)) {
    if (m && Number.isFinite(m.age)) m.age += 1;
  }
}

/** 主人公と元選手（引退した選手）に親密度・師弟関係があるか */
export function hasFormerPlayerBond(p, fromPlayerId) {
  if (!p?.life || fromPlayerId == null) return false;
  const life = p.life;
  if (life.mentored?.id === fromPlayerId) return true;
  if (life.disciple?.id === fromPlayerId) return true;
  if (Array.isArray(life.disciplesPast) && life.disciplesPast.some((d) => d && d.id === fromPlayerId)) return true;
  if ((life.mates?.[fromPlayerId] || 0) > 0) return true;
  if (life.mentor?.id === fromPlayerId && (life.mentor.affinity || 0) > 0) return true;
  if (Array.isArray(life.pastMentorIds) && life.pastMentorIds.includes(fromPlayerId)) return true;
  return false;
}

/** 順位・在任年数・優勝有無から交代の確率を返す */
export function changeProbability(rank, tenure, isChampion, cfg = CONFIG) {
  if (isChampion) return 0;
  const C = cfg?.managers?.changeChance || CONFIG.managers.changeChance;
  if (rank >= 6) return C.last ?? 0.6;
  if (rank === 5) return C.fifth ?? 0.25;
  if (rank <= 3) return tenure >= (C.tenureMinYears ?? 6) ? (C.tenureChance ?? 0.15) : 0;
  // 4位（Bクラス）：10%。長く続けている監督は Aクラスと同じ在任の確率と比べて高いほう
  const tenureP = tenure >= (C.tenureMinYears ?? 6) ? (C.tenureChance ?? 0.15) : 0;
  return Math.max(C.fourth ?? 0.1, tenureP);
}

function leagueTeamRanks(L, cfg = CONFIG) {
  const rankMap = new Map();
  const champs = new Set();
  for (const lg of cfg.leagues || []) {
    const list = (L.teams || [])
      .filter((T) => T.league === lg.id)
      .map((T) => {
        const r = T.rec || { w: 0, l: 0, t: 0, rs: 0, ra: 0 };
        return { teamId: T.id, rec: r, pct: r.w + r.l ? r.w / (r.w + r.l) : 0 };
      })
      .sort((a, b) => b.pct - a.pct || b.rec.w - a.rec.w || (b.rec.rs - b.rec.ra) - (a.rec.rs - a.rec.ra));
    list.forEach((x, idx) => rankMap.set(x.teamId, idx + 1));
    if (list[0]) champs.add(list[0].teamId);
  }
  for (const id of L.awards?.champions || []) champs.add(id);
  if (L.post?.champion != null) champs.add(L.post.champion);
  return { rankMap, champs };
}

function retiredCandidatesForTeam(L, teamId, excludeName) {
  const raw = [...(L.retiredAlumni || []), ...(L.retiredNotables || [])];
  const seen = new Set();
  const out = [];
  for (const r of raw) {
    if (!r || r.teamId !== teamId || !r.name || r.name === excludeName) continue;
    const key = r.id != null ? `id:${r.id}` : `name:${r.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

/**
 * 全12球団の監督交代を判定して L.managers を更新する
 * @returns {Array<{ teamId, rank, prev, next, fromFormerPlayer }>}
 */
export function judgeManagerChanges(L, rng, cfg = CONFIG) {
  ensureManagers(L, cfg);
  const M = cfg?.managers || CONFIG.managers;
  const { rankMap, champs } = leagueTeamRanks(L, cfg);
  const changes = [];
  const nextYear = (L.year || 1) + 1;

  for (const T of L.teams || []) {
    const prev = L.managers[T.id];
    const rank = rankMap.get(T.id) || 3;
    const tenure = managerTenure(prev, L.year || 1);
    const isChampion = champs.has(T.id);
    const prob = changeProbability(rank, tenure, isChampion, cfg);
    if (!rng.chance(prob)) continue;

    const alumni = retiredCandidatesForTeam(L, T.id, prev?.name);
    let next = null;
    let fromFormerPlayer = false;
    const heroP = L.players ? Object.values(L.players).find((x) => x && x.hero) : null;
    const discipleIdSet = new Set([
      ...(heroP?.life?.disciplesPast || []).map((d) => d && d.id).filter((id) => id != null),
      ...(heroP?.life?.disciple?.id != null ? [heroP.life.disciple.id] : []),
    ]);
    const hasFormerDisciple = heroP && heroP.teamId === T.id && discipleIdSet.size > 0 && alumni.some((a) => a.id != null && discipleIdSet.has(a.id));
    const formerProb = hasFormerDisciple
      ? Math.max(M.formerPlayerChance ?? 0.3, cfg?.disciple?.formerDiscipleManagerChance ?? 0.55)
      : (M.formerPlayerChance ?? 0.3);
    if (alumni.length > 0 && rng.chance(formerProb)) {
      let picked;
      if (hasFormerDisciple) {
        const w = cfg?.disciple?.formerDisciplePickWeight ?? 3;
        const weights = alumni.map((a) => (a.id != null && discipleIdSet.has(a.id) ? w : 1));
        picked = alumni[rng.weighted(weights)];
      } else {
        picked = rng.pick(alumni);
      }
      const age = Math.max(36, (picked.age || 38) + Math.max(0, (L.year || 1) - (picked.year || L.year || 1)));
      next = createManager(rng, {
        name: picked.name,
        age,
        since: nextYear,
        ...(picked.id != null ? { fromPlayerId: picked.id } : {}),
      }, cfg);
      fromFormerPlayer = true;
    } else {
      next = createManager(rng, { since: nextYear }, cfg);
      if (next.name === prev?.name) {
        next = createManager(rng, { since: nextYear, style: next.style, age: next.age }, cfg);
      }
      if (L.legacyParentTeamId != null) {
        const lRng = Rng.fromSeed(`mgr-legacy-ch-${L.year || 1}-${T.id}-${next.name}`);
        const chance = T.id === L.legacyParentTeamId
          ? (cfg?.legacy?.parentJuniorManagerChance ?? 0.25)
          : (cfg?.legacy?.parentJuniorOtherTeamChance ?? 0.08);
        if (lRng.chance(chance)) next.parentJunior = true;
      }
    }
    L.managers[T.id] = next;
    changes.push({ teamId: T.id, rank, prev, next, fromFormerPlayer });
  }
  return changes;
}

/**
 * 主人公の球団で監督が交代したときの処理：
 * 信頼度を50に寄せる・元選手の親交ボーナス・翌年春季キャンプのアピール期間・面談の準備
 */
export function applyHeroManagerChange(G, change, cfg = CONFIG) {
  const L = G.L;
  const p = L?.players?.[G.heroId];
  if (!p || !p.life || !change?.next) return [];

  const M = cfg?.managers || CONFIG.managers;
  const T = cfg?.trust || CONFIG.trust;
  const life = p.life;
  const nextMgr = change.next;
  const styleDef = managerStyleDef(nextMgr.style, cfg);

  const before = life.trust ?? 50;
  const center = M.trustPullCenter ?? 50;
  const keep = M.trustPullKeepRate ?? 0.5;
  let after = round1(center + (before - center) * keep);

  let bondBonus = 0;
  let juniorBonus = 0;
  const isFormerDisciple = nextMgr.fromPlayerId != null && (
    life.disciple?.id === nextMgr.fromPlayerId ||
    (Array.isArray(life.disciplesPast) && life.disciplesPast.some((d) => d && d.id === nextMgr.fromPlayerId))
  );
  if (nextMgr.fromPlayerId != null && hasFormerPlayerBond(p, nextMgr.fromPlayerId)) {
    bondBonus = M.formerPlayerBondTrust ?? 10;
    after += bondBonus;
  }
  if (nextMgr.parentJunior && G.legacy) {
    juniorBonus = cfg?.legacy?.parentJuniorTrustBonus ?? 5;
    after += juniorBonus;
  }
  life.trust = clamp(round1(after), T.min ?? 0, T.max ?? 100);
  life.managerAppealYear = (L.year || 1) + 1;
  life.managerChanges = (life.managerChanges || 0) + 1;

  const isPitcher = p.role === "p";
  const pos = isPitcher
    ? ((life.pitchRole || decidePitchRoleLocal(p, cfg)) === "sp" ? "先発" : "中継ぎ")
    : (life.playPos && life.playPos !== DH ? life.playPos : p.pos);
  const IV = M.interview || { anywhereTrust: 3, posEvalBonus: 2 };
  const bondNote = isFormerDisciple
    ? `「師匠にはずっとお世話になりました。また同じチームで戦えて光栄です」`
    : bondBonus > 0
      ? `「前から君のことはよく知っている。また一緒にやろう」`
      : juniorBonus > 0
        ? `「${G.legacy.parentName}さん（親）の背中を見て育った後輩なんだ。よろしく頼む」`
        : "";

  life.managerInterview = {
    kind: "managerInterview",
    year: L.year || 1,
    week: (G.week ?? 0) + 1,
    teamId: p.teamId,
    managerName: nextMgr.name,
    managerAge: nextMgr.age,
    managerSince: nextMgr.since,
    managerStyle: nextMgr.style,
    styleName: styleDef.name,
    styleDesc: styleDef.desc,
    fromFormerPlayer: !!change.fromFormerPlayer,
    parentJunior: !!nextMgr.parentJunior,
    bondBonus,
    pos,
    text: `${styleDef.greeting}${bondNote ? `\n${bondNote}` : ""}\n「来季に向けて、自分の考えを聞かせてほしい」`,
    choices: [
      {
        id: "anywhere",
        label: "どこでも出ます",
        sub: `チームのために起用に応える姿勢を見せる（信頼度 +${IV.anywhereTrust}）`,
      },
      {
        id: "position",
        label: `${pos}で勝負させてください`,
        sub: `来季の${pos}での評価がアップする（信頼度は ±0）`,
      },
    ],
    safe: "anywhere",
    pending: true,
  };

  const teamShort = cfg?.teams?.[p.teamId]?.nickname || "";
  const bondMsg = isFormerDisciple
    ? `（元弟子で信頼度 +${bondBonus}）`
    : bondBonus > 0
      ? `（知り合いの元選手で信頼度 +${bondBonus}）`
      : juniorBonus > 0
        ? `（親の後輩で信頼度 +${juniorBonus}）`
        : "";
  addAlbum(p, {
    year: L.year || 1,
    age: p.age,
    week: G.week ?? 42,
    kind: "newManager",
    title: `${teamShort}に${familyName(nextMgr.name)}新監督が就任`,
    text: `${styleDef.name}を掲げる新指揮官のもとで、新たなアピールが始まった。`,
  }, cfg);
  return [{
    type: "manager",
    teamId: p.teamId,
    heroTeam: true,
    managerName: nextMgr.name,
    managerAge: nextMgr.age,
    managerSince: nextMgr.since,
    managerStyle: nextMgr.style,
    fromFormerPlayer: !!change.fromFormerPlayer,
    text: `${teamShort}の新監督に${nextMgr.name}氏（${styleDef.name}）が就任！ 信頼度が${Math.round(life.trust)}に変わった${bondMsg}（来春のキャンプはアピール期間）`,
  }];
}

/**
 * 日本シリーズ後（年の終わり）に全12球団の監督交代を実行する（1年に1回）
 */
export function runPostseasonManagerChanges(G, cfg = CONFIG, rng = null) {
  const L = G?.L;
  if (!L) return { changes: [], news: [], heroChanged: false };
  if (L.managerCheckYear === L.year) return { changes: [], news: [], heroChanged: false };
  L.managerCheckYear = L.year;

  ensureManagers(L, cfg, G.seed);
  const useRng = rng || Rng.fromSeed(`${G.seed || "mgr"}-managers-change-${L.year}`);
  const changes = judgeManagerChanges(L, useRng, cfg);
  if (!changes.length) return { changes: [], news: [], heroChanged: false };

  const p = L.players?.[G.heroId];
  const heroChange = p ? changes.find((c) => c.teamId === p.teamId) : null;
  const news = [];
  if (heroChange) {
    news.push(...applyHeroManagerChange(G, heroChange, cfg));
  } else {
    const first = changes[0];
    const teamShort = cfg?.teams?.[first.teamId]?.nickname || "";
    const extra = changes.length > 1 ? ` ほか${changes.length - 1}球団` : "";
    news.push({
      type: "manager",
      teamId: first.teamId,
      heroTeam: false,
      managerName: first.next.name,
      managerAge: first.next.age,
      managerSince: first.next.since,
      managerStyle: first.next.style,
      text: `${teamShort}の新監督に${first.next.name}氏が就任${extra}`,
    });
  }
  return { changes, news, heroChanged: Boolean(heroChange) };
}

/** 未回答の「新監督との面談」を返す（なければ null） */
export function pendingManagerInterview(p) {
  const d = p?.life?.managerInterview;
  return d && d.pending ? d : null;
}

/** 「新監督との面談」に答える */
export function answerManagerInterview(G, choice, cfg = CONFIG) {
  const L = G.L;
  const p = L.players[G.heroId];
  const d = pendingManagerInterview(p);
  if (!d) throw new Error("新監督との面談はありません");
  if (!d.choices.some((c) => c.id === choice)) throw new Error(`選べない：${choice}`);

  const M = cfg?.managers || CONFIG.managers;
  const IV = M.interview || { anywhereTrust: 3, posEvalBonus: 2 };
  const T = cfg?.trust || CONFIG.trust;
  d.pending = false;
  p.life.managerInterview = null;

  if (choice === "anywhere") {
    p.life.trust = clamp(round1((p.life.trust ?? 50) + IV.anywhereTrust), T.min ?? 0, T.max ?? 100);
    return [{
      type: "manager",
      teamId: p.teamId,
      managerName: d.managerName,
      managerAge: d.managerAge,
      managerSince: d.managerSince,
      text: `${d.managerName}監督との面談で「どこでも出ます」と伝えた（信頼度 +${IV.anywhereTrust}）`,
    }];
  }

  p.life.managerPosBonus = {
    untilYear: (d.year || L.year || 1) + 1,
    pos: d.pos,
    bonus: IV.posEvalBonus,
  };
  return [{
    type: "manager",
    teamId: p.teamId,
    managerName: d.managerName,
    managerAge: d.managerAge,
    managerSince: d.managerSince,
    text: `${d.managerName}監督との面談で「${d.pos}で勝負させてください」と直訴した（来季の${d.pos}評価 +${IV.posEvalBonus}）`,
  }];
}

/** 年の終わりまでに未回答なら無難な選択肢で解決する */
export function expireManagerInterview(G, cfg = CONFIG) {
  const p = G?.L?.players?.[G.heroId];
  const d = pendingManagerInterview(p);
  if (!d) return [];
  return answerManagerInterview(G, d.safe || "anywhere", cfg);
}

/** 面談で約束したポジションの評価ボーナスを返す */
export function heroPosEvalBonus(p, pos, year, cfg = CONFIG) {
  if (!p?.hero || !p.life?.managerPosBonus) return 0;
  const b = p.life.managerPosBonus;
  const curYear = year ?? 1;
  if (b.untilYear != null && curYear > b.untilYear) return 0;
  if (pos && b.pos && b.pos !== pos) return 0;
  return Number.isFinite(b.bonus) ? b.bonus : (cfg?.managers?.interview?.posEvalBonus ?? 2);
}

/**
 * 週末の信頼度に対する監督スタイル・アピール期間の補正を計算する（主人公だけ）
 * @returns {{ mgr, style, styleName, styleAdj, appealActive, appealMul }}
 */
export function managerTrustAdjustment(p, taggedReasons, rep, info, L, cfg = CONFIG) {
  if (!p?.hero || !L) {
    return { mgr: null, style: null, styleName: "", styleAdj: 0, appealActive: false, appealMul: 1 };
  }
  const mgr = managerOf(L, p.teamId);
  if (!mgr) {
    return { mgr: null, style: null, styleName: "", styleAdj: 0, appealActive: false, appealMul: 1 };
  }
  const M = cfg?.managers || CONFIG.managers;
  const def = managerStyleDef(mgr.style, cfg);
  const style = def.id;

  const isDefenseTarget = (t) => t === "fielding" || t === "arm" || t === "speed";
  const isDefenseAction = (r) => {
    if (!r) return false;
    if (r.action === "defense" || r.action === "baserunning") return true;
    if (r.action === "special" && p.role !== "p") {
      return !r.target || isDefenseTarget(r.target);
    }
    return false;
  };

  let itemAdj = 0;
  for (const r of taggedReasons || []) {
    const v = r.value || 0;
    const tag = r.tag;
    if (!v || !tag) continue;
    if (style === "offense") {
      if (tag === "batOps") itemAdj += v * ((def.batOpsMul ?? 1.25) - 1);
      else if (tag === "error") itemAdj += v * ((def.errorMul ?? 1.5) - 1);
    } else if (style === "defense") {
      if (tag === "steal" || tag === "goodField") {
        itemAdj += v * ((def.defRunMul ?? 1.4) - 1);
      } else if (tag === "special" && isDefenseAction(rep)) {
        itemAdj += v * ((def.defRunMul ?? 1.4) - 1);
      } else if (tag === "campPractice" && isDefenseAction(rep)) {
        itemAdj += v * ((def.defRunMul ?? 1.4) - 1);
      } else if (tag === "batOps" || tag === "pitchPerf") {
        itemAdj += v * ((def.perfMul ?? 0.9) - 1);
      }
    } else if (style === "pitching") {
      if (tag === "pitchPerf") itemAdj += v * ((def.pitchPerfMul ?? 1.25) - 1);
    } else if (style === "practice") {
      if (tag === "special" || tag === "campPractice") itemAdj += v * ((def.practiceMul ?? 1.5) - 1);
      else if (tag === "restStreak") itemAdj += v * ((def.restPenaltyMul ?? 1.5) - 1);
    }
  }

  const baseSum = (taggedReasons || []).reduce((s, r) => s + (r.value || 0), 0);
  const subTotal = baseSum + itemAdj;
  let totalAdj = 0;
  const st = p.life?.status;
  if (style === "youth") {
    if (subTotal > 0) {
      if ((p.age ?? 25) <= (def.youngMaxAge ?? 25)) totalAdj = subTotal * ((def.youngUpMul ?? 1.3) - 1);
      else if ((p.age ?? 25) >= (def.vetMinAge ?? 30)) totalAdj = subTotal * ((def.vetUpMul ?? 0.85) - 1);
    }
  } else if (style === "veteran") {
    if ((st === "core" || st === "starter") && subTotal < 0) {
      totalAdj = subTotal * ((def.coreDownMul ?? 0.7) - 1);
    } else if ((st === "ikusei" || st === "farm" || st === "bench") && subTotal > 0) {
      totalAdj = subTotal * ((def.subUpMul ?? 0.85) - 1);
    }
  }

  const styleAdj = round1(itemAdj + totalAdj);
  const appealActive = info?.phase?.id === "springCamp" && p.life?.managerAppealYear === L.year;
  const appealMul = appealActive ? (M.appealMul ?? 1.5) : 1;

  return {
    mgr,
    style,
    styleName: def.name,
    styleAdj,
    appealActive,
    appealMul,
  };
}
