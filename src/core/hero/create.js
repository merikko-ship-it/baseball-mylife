// 主人公の作成とドラフト（区分を選んで入団する）
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { forRole } from "../league/skills.js";
import { createPlayer, clamp } from "../league/player.js";
import { fitPitches } from "../league/pitches.js";
import { breakingRaw, normalizeForte, fortePotDelta, forteStartDelta } from "./abilities.js";
import { ensureLife } from "./life.js";
import { ensurePhase3 } from "./hobbyCraftLab.js";
import { ensureOuting } from "./outing.js";
import { lookFromSeed, normalizeLook } from "../look.js";
import { familyName } from "../names.js";
import { addAlbum } from "./album.js";
import { ensureDisciple } from "./disciple.js";
import { pickLegacyDraftTeam } from "./legacy.js";

/** 区分の一覧（画面で選ぶ用） */
/** 年齢で中身が変わる区分（育成の高卒・大卒・社会人）の、その年齢の値 */
export function classForAge(dc, age) {
  return dc.byAge && dc.byAge[age] ? { ...dc, ...dc.byAge[age] } : dc;
}

export function draftClasses(cfg = CONFIG) {
  return cfg.draftClasses;
}

/**
 * 主人公を作り、リーグのどこかの球団に入団させる
 * @param {object} o { role?（"f" 野手・"p" 投手。なければ野手）, name, pos（野手だけ）, hand（"右投右打" など）, type（"contact" / 投手は "fastball" など）,
 *                    draftClass（"hs1" など）, age?（育成など年齢を選べる区分）, teamId?, pitches?（投手の最初の変化球の名前） }
 */
export function createHero(L, rng, o, cfg = CONFIG) {
  const base = cfg.draftClasses.find((d) => d.id === o.draftClass);
  if (!base) throw new Error(`ドラフト区分がない: ${o.draftClass}`);
  const dc = classForAge(base, o.age && base.ages.includes(o.age) ? o.age : base.ages[0]);
  const role = o.role === "p" ? "p" : "f";
  const forte = normalizeForte(o.forte, role, cfg, { strict: true });
  const type = (role === "p" ? cfg.pitcherTypes : cfg.heroTypes).find((t) => t.id === o.type);
  if (!type) throw new Error(`タイプがない: ${o.type}`);
  if (role === "f" && !cfg.positions.includes(o.pos)) throw new Error(`守備位置がない: ${o.pos}`);
  const keys = role === "p" ? cfg.league.pitcherKeys : cfg.ability.keys;
  const age = o.age && dc.ages.includes(o.age) ? o.age : dc.ages[0];
  const H = cfg.hero;
  const gender = o.gender === "female" || o.look?.gender === "female" ? "female" : "male";

  // 架空選手と同じ形で作ってから、主人公用に上書きする
  const p = createPlayer(L, rng, { role, pos: o.pos, age, level: dc.avg, typeWeights: dc.typeWeights, gender, skipStaminaFloor: role === "p" && forte.weak.includes("stamina") }, cfg);
  const profile = role === "f" ? cfg.league.positionProfile[o.pos] || {} : {};
  // 素質：伸びしろの中心を選手ごとに1つ決める（当たり外れを大きくする）
  const [lo, hi] = dc.potential;
  let talent = Math.min(hi, lo + Math.floor(Math.pow(rng.next(), dc.talentSkew || 1) * (hi - lo + 1)));
  // 大器：ドラフト順位や学歴に関係なく、同じ確率で飛び抜けた素質を持つ
  p.star = rng.chance(H.star.chance);
  if (p.star) talent = rng.int(H.star.talent[0], H.star.talent[1]);
  p.talent = talent;
  p.startAge = age;
  p.longevity = dc.longevity || 0;
  p.forte = forte;
  for (const k of keys) {
    const isWeak = forte.weak.includes(k);
    let v = dc.avg + rng.gauss() * H.abilitySd + (profile[k] || 0) + (type.bonus[k] || 0) + forteStartDelta(forte, k, cfg);
    p.ab[k] = Math.round(clamp(v, cfg.ability.min, 95));
    const genius = p.gtype === "genius";
    let pot = talent + rng.int(-H.potentialSpread, H.potentialSpread) + (type.bonus[k] ? H.typePotentialBonus : 0) + fortePotDelta(forte, k, cfg);
    if (genius) pot += cfg.genius.potentialBonus;
    const minPot = isWeak ? p.ab[k] : p.ab[k] + H.potentialMinRoom;
    p.pot[k] = Math.round(clamp(Math.max(pot, minPot), cfg.ability.min, genius ? cfg.genius.potentialCap : 99));
  }

  if (role === "p") startPitches(p, rng, o.pitches, type, cfg, forte);

  p.potBase = { ...p.ab }; // 伸びしろが年齢とともに開くときの起点（hero/slot.js の capOf）

  // 特殊能力：タイプに合った段階型を1つ C で。まれにマイナス型を1つ（作戦の傾向は自分で選ぶため空）
  const TYPE_SKILL = { contact: "vsLefty", power: "durable", speed: "stealing", fielding: "throwing", fastball: "rise", control: "quick", breaker: "bite", stamina: "recovery" };
  p.skills = { [TYPE_SKILL[type.id]]: "C" };
  if (rng.chance(0.2)) p.skills[rng.pick(cfg.skills.defs.filter((d) => d.kind === "minus" && forRole(d, role))).id] = true;
  p.tendencies = {};

  p.name = (o.name && String(o.name).trim()) || "主人公";
  p.gender = gender;
  const baseLook = lookFromSeed(p.id, { gender, age, role }, cfg);
  p.look = o.look ? normalizeLook({ ...o.look, gender }, baseLook, cfg) : baseLook;
  p.hero = true;
  p.keepHistory = true;
  const hands = parseHand(o.hand);
  p.throws = hands.throws;
  p.bats = hands.bats;
  p.draftClass = dc.id;
  p.ikusei = !!dc.ikusei;
  p.heroType = type.id;
  const nr = H.numbers[dc.id] || [1, 99];
  p.number = rng.int(nr[0], nr[1]);
  p.level = "farm";
  p.joinedYear = L.year;
  p.rookieEligible = true;

  const teamId = o.teamId != null
    ? o.teamId
    : (o.legacy && o.legacy.parentTeamId != null
      ? pickLegacyDraftTeam(Rng.fromSeed(`legacy-draft-${o.legacySeed || o.name || "2gen"}-${o.legacy.generation || 2}-${o.legacy.parentTeamId}`), o.legacy.parentTeamId, cfg)
      : rng.int(0, cfg.teams.length - 1));
  p.teamId = teamId;
  L.teams[teamId].players.push(p.id);

  p.life = {
    fatigue: cfg.fatigue.start,
    condition: 2, // 普通
    motivation: cfg.motivation.start,
    injury: null, // { id, name, weeksLeft }
    money: dc.bonus, // 契約金がそのまま最初の貯金（万円）
    salary: dc.salary,
    practiceLog: { count: 0, great: 0, insight: 0, teach: 0 },
    mates: {},
    cues: {}, // 特殊能力のきっかけ
    injuries: 0,
    achievements: {},
    album: [],
  };
  ensureLife(p, cfg);
  const p3Rng = Rng.fromSeed(`p3-${p.id}`);
  ensurePhase3(p, cfg, () => p3Rng.next());
  ensureOuting(p);
  ensureDisciple(p);
  addAlbum(p, {
    year: L.year,
    age: p.age,
    week: 0,
    kind: "draft",
    title: `${familyName(p.name)}、${cfg.teams[teamId].nickname}に入団！`,
    text: `${dc.name}でプロの世界へ。背番号${p.number}を背負って一歩を踏み出した。`,
  }, cfg);
  return p;
}

/**
 * 投手の最初の球種：変化球2つ（変化球派は3つ）。能力の「変化球」に合わせて変化量を決め、変化球派は決め球を+1。
 * そのあと、能力の「変化球」を球種から計算し直す（伸びしろは、少なくとも今より上に残す）
 */
function startPitches(p, rng, names, type, cfg, forte) {
  const n = cfg.heroPitch.startPitches + (type.extraPitch || 0);
  const all = Object.keys(cfg.league.pitches.kinds);
  const chosen = (Array.isArray(names) ? names.filter((x, i) => all.includes(x) && names.indexOf(x) === i) : []).slice(0, n);
  for (const x of rng.shuffle(all)) if (chosen.length < n && !chosen.includes(x)) chosen.push(x);
  p.pitches = chosen.map((name) => ({ name, lv: 1 }));
  fitPitches(p, cfg, { fixedCount: true });
  if (type.lvBonus) p.pitches[0].lv = Math.min(7, p.pitches[0].lv + type.lvBonus);
  p.ab.breaking = breakingRaw(p.pitches, cfg);
  const minRoom = forte && forte.weak.includes("breaking") ? 0 : cfg.hero.potentialMinRoom;
  p.pot.breaking = Math.max(p.pot.breaking, Math.round(p.ab.breaking) + minRoom);
}

function parseHand(h) {
  const m = /^(右|左)投(右|左|両)打$/.exec(h || "右投右打");
  if (!m) return { throws: "R", bats: "R" };
  return { throws: m[1] === "右" ? "R" : "L", bats: m[2] === "右" ? "R" : m[2] === "左" ? "L" : "S" };
}

/** 伸びしろの平均 */
export function meanPotential(p) {
  const v = Object.values(p.pot);
  return v.reduce((a, b) => a + b, 0) / v.length;
}

/** 伸びしろまでの残りの平均（0 に近いほど完成） */
export function meanRoom(p) {
  let s = 0, n = 0;
  for (const k in p.pot) { s += Math.max(0, p.pot[k] - p.ab[k]); n++; }
  return s / n;
}
