// 「仲間と」練習（第2弾 2g T-021）：候補の選出、得意な練習の上乗せ、親密度、特殊能力の伝授、ライバルとの練習
// DOM は使わない。数値は CONFIG.practice.mates にまとめる
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { weekInfo } from "../calendar.js";
import { abilityKeys, clamp } from "../league/player.js";
import { teamPlayers } from "../league/season.js";
import { fitPitches } from "../league/pitches.js";
import { forRole, grade, has, pickRivalTeam, skillDisplayName } from "../league/skills.js";
import { addAbility } from "./abilities.js";
import { heroRivals, rivalPlayer } from "./rivals.js";

const KIND_LABEL = {
  mentor: "先輩",
  disciple: "弟子",
  peer: "同期",
  teammate: "チームメイト",
  rival: "ライバル",
};

/** 仲間の役割の能力の中でいちばん高い能力キー（同率は先） */
export function mateBestKey(mate, cfg = CONFIG) {
  const keys = abilityKeys(mate && mate.role === "p" ? "p" : "f", cfg);
  let best = keys[0];
  for (const k of keys) {
    if ((mate.ab && mate.ab[k] != null ? mate.ab[k] : 0) > (mate.ab && mate.ab[best] != null ? mate.ab[best] : 0)) {
      best = k;
    }
  }
  return best;
}

/** 先輩かどうか */
export const isMateMentor = (p, mate) => !!(p && mate && p.life && p.life.mentor && p.life.mentor.id === mate.id);

/** 弟子かどうか */
export const isMateDisciple = (p, mate) => !!(p && mate && p.life && p.life.disciple && p.life.disciple.id === mate.id);

/** ライバルかどうか */
export const isMateRival = (p, mate) => !!(mate && (mate.rivalKind || (p && p.life && p.life.rivals && p.life.rivals.list.some((r) => r.id === mate.id))));

/** 相手との現在の親密度（先輩は mentor.affinity、それ以外は life.mates[id]） */
export function mateAffinity(p, mate) {
  if (!p || !p.life || !mate) return 0;
  if (isMateMentor(p, mate)) return (p.life.mentor && p.life.mentor.affinity) || 0;
  return (p.life.mates && p.life.mates[mate.id]) || 0;
}

/** 一緒に練習した相手の親密度を上げる */
export function addMateAffinity(p, mate, cfg = CONFIG) {
  if (!p || !p.life || !mate) return 0;
  const M = cfg.practice.mates;
  if (isMateMentor(p, mate)) {
    p.life.mentor.affinity = clamp((p.life.mentor.affinity || 0) + M.mentorAffinityGain, 0, cfg.events.mentor.full);
    return p.life.mentor.affinity;
  }
  if (!p.life.mates || typeof p.life.mates !== "object") p.life.mates = {};
  p.life.mates[mate.id] = clamp((p.life.mates[mate.id] || 0) + M.affinityGain, 0, M.affinityMax);
  return p.life.mates[mate.id];
}

/** 親密度に応じた特殊能力の伝授確率（teachBase 〜 teachMax） */
export function teachChance(affinity, cfg = CONFIG) {
  const M = cfg.practice.mates;
  const ratio = clamp((affinity || 0) / M.affinityMax, 0, 1);
  return M.teachBase + (M.teachMax - M.teachBase) * ratio;
}

/**
 * 相手から主人公が伝授されうる特殊能力の定義一覧
 * （作戦の傾向は対象外、マイナス型は対象外、主人公の役割で持てるものだけ）
 */
export function teachableSkills(p, mate, cfg = CONFIG) {
  if (!p || !mate || !mate.skills) return [];
  const role = p.role || "f";
  return cfg.skills.defs.filter((d) => {
    const v = mate.skills[d.id];
    if (!v || d.kind === "minus" || !forRole(d, role)) return false;
    if (d.kind === "grade") return grade(mate, d.id, cfg) > 0 && grade(p, d.id, cfg) < grade(mate, d.id, cfg);
    return !has(p, d.id);
  });
}

/**
 * 得意が合った「仲間と」練習での特殊能力の伝授を試す
 * 親密度は加算前の値（呼び出し時の mateAffinity）を使う
 */
export function tryTeachSkill(p, mate, rng, cfg = CONFIG) {
  const cand = teachableSkills(p, mate, cfg);
  if (!cand.length) return null;
  const chance = teachChance(mateAffinity(p, mate), cfg);
  if (!rng.chance(chance)) return null;
  const d = rng.pick(cand);
  p.skills = p.skills || {};
  p.skills[d.id] = mate.skills[d.id];
  if (d.id === "rival" && p.rivalTeam == null) {
    p.rivalTeam = mate.rivalTeam != null && mate.rivalTeam !== p.teamId ? mate.rivalTeam : pickRivalTeam(rng, p, cfg);
  }
  const rn = d.id === "rival" && p.rivalTeam != null && cfg.skills.rivalTeamNames ? cfg.skills.rivalTeamNames[p.rivalTeam] : null;
  const opp = !rn && d.id === "rival" && p.rivalTeam != null ? (cfg.teams || []).find((x) => x.id === p.rivalTeam) : null;
  const disp = skillDisplayName(d.id, p, cfg);
  const gradeStr = typeof mate.skills[d.id] === "string" ? mate.skills[d.id] : null;
  const gradeText = gradeStr ? ` ${gradeStr}` : "";
  const oppText = opp ? `（対${opp.nickname}）` : "";
  return {
    skillId: d.id,
    fromName: mate.name,
    fromId: mate.id,
    skillName: disp,
    grade: gradeStr,
    text: `${mate.name}から特殊能力「${disp}${gradeText}${oppText}」を伝授された！`,
  };
}

/**
 * 練習の得意一致判定と倍率・疲れ倍率を返す
 * 相手のいちばん高い能力が、練習の主能力（grows の効きが 1）と同じで、しかも相手が主人公より高いとき一致
 */
export function mateMatch(p, mate, grows, cfg = CONFIG) {
  const M = cfg.practice.mates;
  if (!mate || !mate.ab) {
    return { matched: false, mul: M.growthMul, fatigueMul: M.fatigueMul, bestKey: null, diff: 0 };
  }
  const bestKey = mateBestKey(mate, cfg);
  const mainKeys = Object.entries(grows || {}).filter(([, w]) => w === 1).map(([k]) => k);
  const mateVal = mate.ab[bestKey] != null ? mate.ab[bestKey] : 0;
  const heroVal = p && p.ab && p.ab[bestKey] != null ? p.ab[bestKey] : 0;
  const diff = mateVal - heroVal;
  const matched = mainKeys.includes(bestKey) && diff > 0;
  const mul = matched
    ? Math.round(Math.min(M.matchMaxMul, M.matchBaseMul + diff * M.matchPerDiff) * 1000) / 1000
    : M.growthMul;
  const fatigueMul = matched ? M.matchFatigueMul : M.fatigueMul;
  return { matched, mul, fatigueMul, bestKey, diff };
}

function applyPartnerPracticeGain(mate, heroGains, mul, cfg = CONFIG) {
  if (!mate || !mate.ab || !heroGains) return {};
  const gained = {};
  for (const [k, d] of Object.entries(heroGains)) {
    if (!(d > 0) || !(k in mate.ab)) continue;
    const pot = mate.pot && mate.pot[k] != null ? mate.pot[k] : cfg.ability.max;
    const cap = Math.min(cfg.ability.max, Math.max(mate.ab[k], pot));
    const add = Math.min(d * mul, Math.max(0, cap - mate.ab[k]));
    if (add > 0) {
      gained[k] = addAbility(mate, k, add, cfg);
    }
  }
  if (mate.role === "p" && heroGains.breaking > 0) {
    fitPitches(mate, cfg);
  }
  return gained;
}

/** ライバルと練習したとき、ライバルも同じ能力が少し伸びる */
export function applyRivalPracticeGain(mate, heroGains, cfg = CONFIG) {
  return applyPartnerPracticeGain(mate, heroGains, cfg.practice.mates.rivalGainMul, cfg);
}

/** 弟子と練習したとき、弟子も同じ能力が伸びる（ライバルの×1.5、potまで） */
export function applyDisciplePracticeGain(mate, heroGains, cfg = CONFIG) {
  const mul = cfg.practice.mates.rivalGainMul * (cfg.disciple?.matesGainMul ?? 1.5);
  return applyPartnerPracticeGain(mate, heroGains, mul, cfg);
}

/**
 * 今週の「仲間と」練習の候補（2〜3人）を返す。
 * 週とシードで決まり、同じ週なら何度呼んでも同じ。G.rng や p.life は変更しない。
 */
export function matesCandidates(G, cfg = CONFIG) {
  if (!G || !G.L || !G.L.players) return [];
  const L = G.L, p = L.players[G.heroId];
  if (!p) return [];
  const M = cfg.practice.mates;
  const role = p.role || "f";
  const info = weekInfo(G.week || 0, cfg);
  const isOff = M.rivalPhases.includes(info.phase.id) || !!(p.life && p.life.winter && p.life.winter.weeksLeft > 0);
  const rng = Rng.fromSeed(`${G.seed}-mates-${L.year}-${G.week}`);
  const count = rng.int(M.candidates[0], M.candidates[1]);

  const mentorId = p.life && p.life.mentor ? p.life.mentor.id : null;
  const rawMentor = mentorId != null ? L.players[mentorId] : null;
  const mentorP = rawMentor && !rawMentor.hero && rawMentor.teamId === p.teamId && (rawMentor.role || "f") === role && !rawMentor.injured ? rawMentor : null;

  const discipleId = p.life && p.life.disciple ? p.life.disciple.id : null;
  const rawDisciple = discipleId != null ? L.players[discipleId] : null;
  const discipleP = rawDisciple && !rawDisciple.hero && rawDisciple.teamId === p.teamId && !rawDisciple.injured ? rawDisciple : null;

  const teamPool = teamPlayers(L, p.teamId).filter((x) => !x.hero && (x.role || "f") === role && !x.injured && (!mentorP || x.id !== mentorP.id) && (!discipleP || x.id !== discipleP.id));
  const peers = teamPool.filter((x) => Math.abs(x.age - p.age) <= M.peerAgeDiff);
  const others = teamPool.filter((x) => Math.abs(x.age - p.age) > M.peerAgeDiff);
  const rivalPool = isOff
    ? (heroRivals(G)?.list || []).map((r) => rivalPlayer(G, r)).filter((rp) => rp && (rp.role || "f") === role && !rp.injured && rp.id !== p.id)
    : [];

  const picked = [];
  const seen = new Set();
  const push = (m, kind) => {
    if (!m || seen.has(m.id)) return false;
    seen.add(m.id);
    picked.push({ player: m, kind });
    return true;
  };

  if (discipleP) {
    push(discipleP, "disciple");
  }
  if (picked.length < count && isOff && rivalPool.length && rng.chance(M.rivalChance)) {
    push(rng.pick(rivalPool), "rival");
  }
  if (picked.length < count && mentorP && rng.chance(M.mentorChance)) {
    push(mentorP, "mentor");
  }
  if (picked.length < count && peers.length) {
    push(rng.pick(peers), "peer");
  }
  for (const m of rng.shuffle(others)) {
    if (picked.length >= count) break;
    push(m, "teammate");
  }
  for (const m of rng.shuffle(peers)) {
    if (picked.length >= count) break;
    push(m, "peer");
  }
  if (picked.length < count && mentorP) {
    push(mentorP, "mentor");
  }
  if (picked.length < count && rivalPool.length) {
    for (const m of rng.shuffle(rivalPool)) {
      if (picked.length >= count) break;
      push(m, "rival");
    }
  }

  return picked.map(({ player: m, kind }) => {
    const bestKey = mateBestKey(m, cfg);
    return {
      id: m.id,
      name: m.name,
      player: m,
      kind,
      label: KIND_LABEL[kind],
      age: m.age,
      pos: m.pos,
      role: m.role || "f",
      bestKey,
      bestVal: m.ab[bestKey],
      affinity: mateAffinity(p, m),
      isMentor: kind === "mentor",
      isDisciple: kind === "disciple",
      isRival: kind === "rival",
    };
  });
}
