// 特殊能力：定義の取り出し、試合への効き方、架空選手の持たせ方、主人公の覚え方
// 選手の p.skills は { 能力のid: "A"〜"G"（段階型） | true（それ以外） }
import { CONFIG } from "../config.js";

const defsById = (cfg) => Object.fromEntries(cfg.skills.defs.map((d) => [d.id, d]));
let cache = null, cacheCfg = null;
export function skillDef(id, cfg = CONFIG) {
  if (cacheCfg !== cfg) { cache = defsById(cfg); cacheCfg = cfg; }
  return cache[id];
}

/** 段階の文字を数にする（D=0、A=+3、G=−3） */
export function gradeValue(letter, cfg = CONFIG) {
  const i = cfg.skills.grades.indexOf(letter);
  return i < 0 ? 0 : i - 3;
}

/** 選手の段階型の値（持っていなければ 0） */
export function grade(p, id, cfg = CONFIG) {
  const v = p.skills && p.skills[id];
  return typeof v === "string" ? gradeValue(v, cfg) : 0;
}

const OUTFIELD_POS = ["左翼手", "中堅手", "右翼手"];
const BUNT_CORNERS = ["一塁手", "三塁手"];

export const has = (p, id) => !!(p.skills && p.skills[id] === true);

// ---- 極意特能の汎用の効き方（2026-12-07 フェーズ1） ----
// 個別の if で書いている上位型（下の HANDLED_SUPER）以外の super は、効果の「安全なキー」をそのまま効かせる。
// 元の特能が場面つきのものは、同じ場面でだけ効く（SUPER_WHEN）
const HANDLED_SUPER = new Set(["showman", "cannon", "buntMaster", "framingPlus", "monsterK", "ironArm", "gyro"]);
const SUPER_WHEN = {
  vsLefty: (sit) => !!sit.lefty,
  vsLeftyP: (sit) => !!sit.lefty,
  walkoff: (sit) => sit.inning >= 9 && typeof sit.lead === "number" && sit.lead >= -1 && sit.lead <= 0,
  bigStage: (sit) => !!(sit.postseason || sit.intl),
  pPinch: (sit) => !!sit.risp,
  breakContact: (sit) => sit.pitchKind === "break",
  fastPower: (sit) => sit.pitchKind === "fast",
  pullPower: (sit) => sit.pitchLoc === "in",
};
/** 汎用で効かせる極意特能の効果の一覧（場面つきは sit が合うときだけ） */
function genericSupers(p, sit, cfg) {
  if (!p || !p.skills) return [];
  const out = [];
  for (const id in p.skills) {
    if (p.skills[id] !== true || HANDLED_SUPER.has(id)) continue;
    const d = skillDef(id, cfg);
    if (!d || d.kind !== "super" || !d.effect) continue;
    const when = SUPER_WHEN[d.base];
    if (when && sit && !when(sit)) continue;
    out.push(d.effect);
  }
  return out;
}
const ADD_KEYS_BAT = ["contact", "power"], MUL_KEYS_BAT = ["hitMul", "hrMul", "bbMul", "kMul", "doubleMul"];
const MUL_KEYS_PIT = ["hitMul", "hrMul", "bbMul", "kMul"];
function applyGenericBatter(mod, b, sit, cfg) {
  for (const e of genericSupers(b, sit, cfg)) {
    for (const k of ADD_KEYS_BAT) if (typeof e[k] === "number") mod[k] = (mod[k] || 0) + e[k];
    for (const k of MUL_KEYS_BAT) if (typeof e[k] === "number") mod[k] = (mod[k] ?? 1) * e[k];
  }
}
function applyGenericPitcher(mod, c, sit, cfg) {
  for (const e of genericSupers(c, sit, cfg)) {
    if (typeof e.pitcher === "number") mod.pitcher = (mod.pitcher || 0) + e.pitcher;
    for (const k of MUL_KEYS_PIT) if (typeof e[k] === "number") mod[k] = (mod[k] ?? 1) * e[k];
  }
}
/** 場面に関係なく効くキー（併殺・守備・ケガ）の掛け算／足し算 */
function genericMul(p, key, cfg) {
  let m = 1;
  for (const e of genericSupers(p, null, cfg)) if (typeof e[key] === "number") m *= e[key];
  return m;
}
function genericAdd(p, key, cfg) {
  let a = 0;
  for (const e of genericSupers(p, null, cfg)) if (typeof e[key] === "number") a += e[key];
  return a;
}

/**
 * 作戦の傾向を持っているか（T-010 で本格的に使う入れ口）
 * T-008 で使う effect キーの約束：
 *   tRunHard: { extraBase: 0.05, outRate: 0.03 }
 *   tForward: { def: 1, errorMul: 1.15 }
 *   tRhythm: { errorMul: 0.9 }
 *   tNoShake: { catcherMul: 1.5 }
 * T-009 で使う effect キーの約束（S・T）：
 *   tFinesse: { fastball: -0.1 }
 *   tPower: { fastball: 0.1 }
 *   tRubberFirst: { insideVsRight: -0.1, insideVsLeft: 0.1 }
 *   tRubberThird: { insideVsRight: 0.1, insideVsLeft: -0.1 }
 *   tMopUp: { score: 25 }
 *   tCloseGame: { score: 20, maxDiff: 2 }
 *   tLongLeash: { starterBatters: 3 }
 *   tSetupAce: { score: 25, inning: 8 }
 *   tWinHunger: { inning: 5 }
 *   tCloserRole: { closerBonus: 15 }
 *   tLeadRole: { score: 20 }
 *   tGoDistance: { fromInning: 9 }
 *   tOneBatter: { fromInning: 7, maxBatters: 1, score: 30, offPenalty: -20 }
 *   tSaveHunt: { minLead: 0, maxLead: 3, noLeadFrom: 4, midInning: true }
 *   tSaveEnergy: { starterBatters: -2, pitchFatigue: 0.9 }
 */
export const hasTendency = (p, id) => !!(p && p.tendencies && p.tendencies[id] === true);

let tCache = null, tCacheCfg = null;
/** 作戦の傾向の定義を取り出す（CONFIG.tendencies が未定義のときは null） */
export function tendencyDef(id, cfg = CONFIG) {
  const defs = cfg && cfg.tendencies && cfg.tendencies.defs;
  if (!defs) return null;
  if (tCacheCfg !== cfg) { tCache = Object.fromEntries(defs.map((d) => [d.id, d])); tCacheCfg = cfg; }
  return tCache[id] || null;
}

const tendencyEffect = (id, cfg = CONFIG) => {
  const d = tendencyDef(id, cfg);
  return d ? d.effect : null;
};

/** その役割（"f" 野手・"p" 投手）が持てる特殊能力か。role のない定義は野手用、"both" はどちらも */
export const forRole = (d, role) => (d.role || "f") === role || d.role === "both";

/** 因縁の相手の球団を決める（自球団以外で同じリーグを優先） */
export function pickRivalTeam(rng, p, cfg = CONFIG) {
  const teams = cfg.teams || [];
  if (!teams.length) return null;
  const mine = p.teamId != null ? teams.find((t) => t.id === p.teamId) : null;
  const sameLeague = mine ? teams.filter((t) => t.id !== mine.id && t.league === mine.league) : [];
  const other = mine ? teams.filter((t) => t.id !== mine.id) : teams;
  const pool = sameLeague.length ? sameLeague : (other.length ? other : teams);
  return rng.pick(pool).id;
}

// ---------------------------------------------------------------- 試合への効き方

/**
 * 打席の補正に、打者の特殊能力を足す
 * @param sit { risp, basesFull, onSecond, leadoff, lefty, pitchKind, pitchLoc, inning, lead, outs, bottom, gameHits, gameHr, firstMatchup, home, month, order, pinchHit, postseason, oppTeamId, nextBatter, pitcher, teamPitcher }
 */
export function applyBatterSkills(mod, b, sit = {}, cfg = CONFIG) {
  const E = (id) => skillDef(id, cfg).effect;
  // 味方の次の打者・登板中の投手の特殊能力は、打者自身に特殊能力がなくても効く
  if (sit.nextBatter && sit.nextBatter !== b && has(sit.nextBatter, "presence")) mod.contact += E("presence").nextContact;
  if (sit.teamPitcher) {
    if (has(sit.teamPitcher, "noSupport")) mod.contact += E("noSupport").teamContact;
    if (has(sit.teamPitcher, "callSupport")) mod.contact += E("callSupport").teamContact;
  }
  if (!b.skills) return;
  const rispMul = sit.pitcher && has(sit.pitcher, "presence") ? E("presence").rispMul : 1;
  if (sit.risp) {
    const g = grade(b, "clutch", cfg);
    if (g) {
      const m = g > 0 ? rispMul : 1;
      mod.contact += g * E("clutch").contact * m;
      mod.power += g * E("clutch").power * m;
    }
    if (has(b, "showman")) { mod.contact += E("showman").contact * rispMul; mod.power += E("showman").power * rispMul; }
    if (has(b, "timid")) mod.contact += E("timid").contact;
  }
  if (sit.lefty) {
    const g = grade(b, "vsLefty", cfg);
    if (g) mod.contact += g * E("vsLefty").contact;
  }
  if (sit.leadoff && has(b, "leadoff")) mod.contact += E("leadoff").contact;
  if (has(b, "slugger")) mod.hrMul *= E("slugger").hrMul;
  if (has(b, "cannon")) mod.hrMul *= E("cannon").hrMul;
  if (has(b, "spray")) mod.hitMul *= E("spray").hitMul;
  if (has(b, "legs") && b.ab.speed >= E("legs").minSpeed) mod.hitMul *= E("legs").hitMul;
  if (has(b, "eye")) mod.bbMul *= E("eye").bbMul;
  if (has(b, "tough")) mod.kMul *= E("tough").kMul;
  if (has(b, "whiffs")) mod.kMul *= E("whiffs").kMul;
  if (has(b, "foulAway")) { mod.kMul *= E("foulAway").kMul; mod.bbMul *= E("foulAway").bbMul; }
  if (sit.pitchKind === "fast" && has(b, "fastContact")) mod.contact += E("fastContact").contact;
  if (has(b, "smallPower") && b.ab && b.ab.power < E("smallPower").maxPower) mod.hrMul *= E("smallPower").hrMul;
  if (has(b, "swingAll")) { mod.bbMul *= E("swingAll").bbMul; mod.kMul *= E("swingAll").kMul; }
  if (sit.pitchKind === "fast" && has(b, "fastPower")) mod.power += E("fastPower").power;
  if (sit.pitchKind === "break" && has(b, "breakPower")) mod.power += E("breakPower").power;
  if (sit.pitchKind === "break" && has(b, "breakContact")) mod.contact += E("breakContact").contact;
  // T-007：場面で効く特殊能力（記号 A・C・I・K・L・M・P・R）
  if (sit.bottom && has(b, "walkoff")) {
    const e = E("walkoff");
    if (sit.inning >= e.fromInning && typeof sit.lead === "number" && sit.lead >= (e.minLead ?? -1) && sit.lead <= (e.maxLead ?? 0)) {
      mod.contact += e.contact; mod.power += e.power;
    }
  }
  if (sit.basesFull && has(b, "basesFull")) {
    const e = E("basesFull");
    mod.contact += e.contact * rispMul; mod.power += e.power * rispMul;
  }
  if (sit.lead === 0 && has(b, "tieBreaker")) {
    const e = E("tieBreaker");
    if (sit.inning >= e.fromInning) { mod.contact += e.contact; mod.power += e.power; }
  }
  if (typeof sit.lead === "number" && sit.lead < 0 && has(b, "lastDitch")) {
    const e = E("lastDitch");
    if (sit.outs === (e.outs ?? 2)) mod.contact += e.contact;
  }
  if (typeof sit.lead === "number" && sit.lead > 0 && has(b, "insurance")) {
    const e = E("insurance");
    if (sit.inning >= e.fromInning) { mod.contact += e.contact; mod.power += e.power; }
  }
  if (sit.gameHits > 0 && has(b, "hotStreak")) mod.contact += E("hotStreak").contact;
  if (sit.firstMatchup && has(b, "firstLook")) mod.contact += E("firstLook").contact;
  if (sit.gameHr > 0 && has(b, "hrChain")) mod.hrMul *= E("hrChain").hrMul;
  if (sit.home && has(b, "homeCrowd")) { const e = E("homeCrowd"); mod.contact += e.contact; mod.power += e.power; }
  if (has(b, "spring") && E("spring").months.includes(sit.month)) { const e = E("spring"); mod.contact += e.contact; mod.power += e.power; }
  if (has(b, "summer") && E("summer").months.includes(sit.month)) { const e = E("summer"); mod.contact += e.contact; mod.power += e.power; }
  if (!sit.postseason && has(b, "autumn") && E("autumn").months.includes(sit.month)) { const e = E("autumn"); mod.contact += e.contact; mod.power += e.power; }
  if (has(b, "lowerOrder") && sit.order >= E("lowerOrder").fromOrder) mod.contact += E("lowerOrder").contact;
  if (sit.pinchHit && has(b, "pinchHit")) { const e = E("pinchHit"); mod.contact += e.contact; mod.power += e.power; }
  if ((sit.postseason || sit.intl) && has(b, "bigStage")) { const e = E("bigStage"); mod.contact += e.contact; mod.power += e.power; }
  if (has(b, "rival") && b.rivalTeam != null && sit.oppTeamId === b.rivalTeam) {
    const e = E("rival");
    mod.contact += e.contact; mod.power += e.power;
  }
  // T-008：併殺・進塁・ケガ・コース・二塁打の打席補正（記号 B・E・F・G）
  if (sit.onSecond && has(b, "moveRunner")) mod.hitMul *= E("moveRunner").hitMul;
  if (has(b, "liner")) mod.hitMul *= E("liner").hitMul;
  if (has(b, "allOut")) mod.hitMul *= E("allOut").hitMul;
  if (sit.pitchLoc === "in") {
    if (has(b, "crowdPlate")) { const e = E("crowdPlate"); mod.bbMul *= e.bbMul; mod.contact += e.contact; }
    if (has(b, "pullPower")) mod.hrMul *= E("pullPower").hrMul;
    if (has(b, "insideZone")) mod.contact += E("insideZone").contact;
  } else if (sit.pitchLoc === "out") {
    if (has(b, "outsideZone")) mod.contact += E("outsideZone").contact;
  }
  if (has(b, "gapHitter")) mod.doubleMul = (mod.doubleMul ?? 1) * E("gapHitter").doubleMul;
  applyGenericBatter(mod, b, sit, cfg);
}

/**
 * 打席の補正に、投手の特殊能力を足す（第2弾 N5〜）
 * @param sit { risp, runners, lefty, sameSide, inning, firstOfStart, isStarter, bf, pitchKind, pitchLoc, lead, outs, firstMatchup, month, postseason, oppTeamId, inningRuns, justAllowedRun, gameRuns, catcher, runnerOn1st, runnerOn3rd, pitchChanged, prevPitchName, pitchName, reliefMultiInning, midInningEntry, firstBatterWithRunners }
 */
export function applyPitcherSkills(mod, c, sit = {}, cfg = CONFIG) {
  const E = (id) => skillDef(id, cfg).effect;
  // T-008：一塁走者（N）・捕手（Q）の特殊能力は、投手自身に特殊能力がなくても効く
  if (sit.runnerOn1st && has(sit.runnerOn1st, "pest")) {
    mod.pitcher += E("pest").pitcher;
  }
  if (sit.catcher && sit.catcher.skills) {
    const ct = sit.catcher;
    const tns = c && hasTendency(c, "tNoShake") ? tendencyEffect("tNoShake", cfg) : null;
    const catcherMul = tns && tns.catcherMul ? tns.catcherMul : 1;
    if (sit.runnerOn3rd && has(ct, "lowBlock")) mod.pitcher += E("lowBlock").pitcher;
    const cg = grade(ct, "catcherLead", cfg);
    if (cg) mod.pitcher += cg * E("catcherLead").pitcher * catcherMul;
    // framingPlus は framing と置きかわる。tNoShake は 1 からの差分に倍率を掛ける
    const fr = has(ct, "framingPlus") ? E("framingPlus") : has(ct, "framing") ? E("framing") : null;
    if (fr) {
      mod.bbMul *= 1 + (fr.bbMul - 1) * catcherMul;
      mod.kMul *= 1 + (fr.kMul - 1) * catcherMul;
    }
  }
  if (!c || !c.skills) return;
  const sameSide = sit.sameSide !== undefined ? sit.sameSide : (c.throws ? (c.throws === "L") === !!sit.lefty : false);
  let g;
  if (sit.risp && (g = grade(c, "pPinch", cfg))) mod.pitcher += g * E("pPinch").pitcher;
  if (sit.lefty && (g = grade(c, "vsLeftyP", cfg))) mod.pitcher += g * E("vsLeftyP").pitcher;
  if (sit.runners && (g = grade(c, "grit", cfg))) mod.pitcher += g * E("grit").pitcher;
  if (sit.pitchKind === "break" && (g = grade(c, "bite", cfg))) mod.kMul *= 1 + g * E("bite").kMul;
  if (sit.pitchKind === "fast" && (g = grade(c, "rise", cfg))) { mod.kMul *= 1 + g * E("rise").kMul; mod.hrMul *= 1 + g * E("rise").hrMul; }
  if (has(c, "punchout")) mod.kMul *= E("punchout").kMul;
  if (has(c, "monsterK")) mod.kMul *= E("monsterK").kMul;
  if (has(c, "heavy")) mod.hrMul *= E("heavy").hrMul;
  if (has(c, "lowZone")) { mod.hrMul *= E("lowZone").hrMul; mod.hitMul *= E("lowZone").hitMul; }
  if (has(c, "closeout") && sit.inning >= E("closeout").fromInning) mod.pitcher += E("closeout").pitcher;
  if (has(c, "gopher")) mod.hrMul *= E("gopher").hrMul;
  if (has(c, "wild")) mod.bbMul *= E("wild").bbMul;
  if (has(c, "slowStart") && sit.firstOfStart) mod.pitcher += E("slowStart").pitcher;
  if (has(c, "fade") && sit.bf >= E("fade").fromBatters) mod.pitcher += E("fade").pitcher;
  if (sit.pitchKind === "fast" && sit.bf >= E("longPower").fromBatters && has(c, "longPower")) mod.pitcher += E("longPower").pitcher;
  if (sit.pitchKind === "break" && has(c, "hanger")) mod.hrMul *= E("hanger").hrMul;
  if (sit.pitchKind === "break" && has(c, "makeWait")) mod.hitMul *= E("makeWait").hitMul;
  if (sit.runners && has(c, "missBarrel")) mod.hrMul *= E("missBarrel").hrMul;
  if (sameSide && sit.pitchKind === "fast" && has(c, "sameSideRun")) mod.hitMul *= E("sameSideRun").hitMul;
  if (has(c, "scatter")) { mod.bbMul *= E("scatter").bbMul; mod.kMul *= E("scatter").kMul; mod.hitMul *= E("scatter").hitMul; }
  if (sit.runners && has(c, "runnerNerves")) mod.bbMul *= E("runnerNerves").bbMul;
  if (sit.pitchKind === "fast" && has(c, "lateMove")) mod.hrMul *= E("lateMove").hrMul;
  if (has(c, "getAhead")) mod.bbMul *= E("getAhead").bbMul;
  if (sit.runners && has(c, "runnersOK")) mod.bbMul *= E("runnersOK").bbMul;
  if (has(c, "fallBehind")) { mod.bbMul *= E("fallBehind").bbMul; mod.hitMul *= E("fallBehind").hitMul; }
  if (sit.pitchKind === "fast" && has(c, "lightBall")) mod.hrMul *= E("lightBall").hrMul;
  if (sit.firstOfStart && has(c, "fastStart")) mod.pitcher += E("fastStart").pitcher;
  if (sit.pitchKind === "fast" && has(c, "gyro")) { mod.kMul *= E("gyro").kMul; mod.hrMul *= E("gyro").hrMul; }
  // T-007：場面で効く特殊能力（記号 C・K・P・R・U・W）
  if (sit.firstMatchup && has(c, "hiddenArm")) mod.kMul *= E("hiddenArm").kMul;
  if (has(c, "spring") && E("spring").months.includes(sit.month)) mod.pitcher += E("spring").pitcher;
  if (has(c, "summer") && E("summer").months.includes(sit.month)) mod.pitcher += E("summer").pitcher;
  if (!sit.postseason && has(c, "autumn") && E("autumn").months.includes(sit.month)) mod.pitcher += E("autumn").pitcher;
  if ((sit.postseason || sit.intl) && has(c, "bigStage")) mod.pitcher += E("bigStage").pitcher;
  if (has(c, "rival") && c.rivalTeam != null && sit.oppTeamId === c.rivalTeam) mod.pitcher += E("rival").pitcher;
  if (has(c, "meltdown") && sit.inningRuns >= E("meltdown").runsInInning) mod.pitcher += E("meltdown").pitcher;
  if (has(c, "unshaken")) {
    const e = E("unshaken");
    if (sit.justAllowedRun) mod.pitcher += e.pitcherAfterRun;
    else if (sit.runners === false) mod.pitcher += e.pitcherEmpty;
  }
  if (sit.isStarter && sit.gameRuns === 0 && has(c, "nearMiss") && sit.inning >= E("nearMiss").fromInning) mod.pitcher += E("nearMiss").pitcher;
  if (sit.risp && has(c, "bigOut") && sit.outs === (E("bigOut").outs ?? 2)) mod.pitcher += E("bigOut").pitcher;
  if (has(c, "noLetUp") && sit.lead >= E("noLetUp").minLead) mod.pitcher += E("noLetUp").pitcher;
  // T-008：併殺・バント・コースの投手側打席補正（記号 B・D・F）
  if (has(c, "popUp")) { const e = E("popUp"); mod.hitMul *= e.hitMul; mod.hrMul *= e.hrMul; }
  if (has(c, "grounder")) { const e = E("grounder"); mod.hrMul *= e.hrMul; mod.hitMul *= e.hitMul; }
  if (has(c, "pFielding")) mod.hitMul *= E("pFielding").hitMul;
  if (sit.pitchLoc === "in") {
    if (has(c, "brushBack")) mod.pitcher += E("brushBack").pitcher;
    const oppositeSide = sit.sameSide !== undefined ? !sit.sameSide : (c.throws && sit.lefty !== undefined ? (c.throws === "L") !== !!sit.lefty : false);
    if (oppositeSide && sit.pitchKind === "fast" && has(c, "crossAngle")) mod.pitcher += E("crossAngle").pitcher;
  }
  // T-009：球種の目先・継投場面の投手補正（記号 S・T）
  const pitchChanged = sit.pitchChanged ?? !!(sit.prevPitchName && sit.pitchName && sit.prevPitchName !== sit.pitchName);
  if (pitchChanged && has(c, "changeLook")) mod.kMul *= E("changeLook").kMul;
  if (sit.reliefMultiInning && has(c, "longRelief")) mod.pitcher += E("longRelief").pitcher;
  if (sit.midInningEntry && has(c, "quickReady")) mod.pitcher += E("quickReady").pitcher;
  if (has(c, "pacing")) {
    const e = E("pacing");
    if (sit.risp) mod.pitcher += e.pitcherRisp;
    else if (sit.runners === false) mod.pitcher += e.pitcherEmpty;
  }
  if (sit.firstBatterWithRunners && has(c, "stopper")) mod.pitcher += E("stopper").pitcher;
  applyGenericPitcher(mod, c, sit, cfg);
}

/** 盗塁：試みやすさの倍率と、成功率に足す分（pitcher / batter があれば、その補正も入れる） */
export function stealAdjust(runner, cfg = CONFIG, pitcher = null, batter = null) {
  let attemptMul = 1, success = 0;
  const g = grade(runner, "stealing", cfg);
  if (g) {
    const e = skillDef("stealing", cfg).effect;
    attemptMul *= 1 + g * e.attempt; success += g * e.success;
  }
  if (hasTendency(runner, "tGreenLight")) {
    const e = tendencyEffect("tGreenLight", cfg);
    if (e && e.attemptMul) attemptMul *= e.attemptMul;
  }
  if (hasTendency(runner, "tSafeRun")) {
    const e = tendencyEffect("tSafeRun", cfg);
    if (e) {
      if (e.attemptMul) attemptMul *= e.attemptMul;
      if (e.success) success += e.success;
    }
  }
  if (batter && hasTendency(batter, "tWaitOut")) {
    const e = tendencyEffect("tWaitOut", cfg);
    if (e && e.runnerStealMul) attemptMul *= e.runnerStealMul;
  }
  if (pitcher && pitcher.skills) {
    const q = grade(pitcher, "quick", cfg);
    if (q) { const e = skillDef("quick", cfg).effect; attemptMul *= 1 + q * e.attempt; success += q * e.success; }
    if (has(pitcher, "pickoff")) attemptMul *= skillDef("pickoff", cfg).effect.attemptMul;
    if (has(pitcher, "runnersOK")) attemptMul *= skillDef("runnersOK", cfg).effect.attemptMul;
  }
  return { attemptMul: Math.max(0.2, attemptMul), success };
}

/** 投手の出来による直球割合補正（記号 Z：tByFeel） */
export function byFeelFastballDelta(p, form, cfg = CONFIG) {
  if (!p || !hasTendency(p, "tByFeel") || typeof form !== "number") return 0;
  const e = tendencyEffect("tByFeel", cfg);
  const F = cfg && cfg.tendencies && cfg.tendencies.gameForm;
  if (!e || !F || !e.fastballByFeel) return 0;
  if (form >= F.goodFrom) return e.fastballByFeel;
  if (form <= F.badBelow) return -e.fastballByFeel;
  return 0;
}

/** 投手の主人公：登板の疲れの倍率（鉄腕・tSaveEnergy） */
export function pitchFatigueMul(p, cfg = CONFIG) {
  let m = has(p, "ironArm") ? skillDef("ironArm", cfg).effect.pitchFatigue : 1;
  if (hasTendency(p, "tSaveEnergy")) {
    const e = tendencyEffect("tSaveEnergy", cfg);
    if (e && e.pitchFatigue) m *= e.pitchFatigue;
  }
  return m;
}

/** 直球割合への補正（記号 S：tFinesse / tPower + 記号 Z：tByFeel / fastballDelta） */
export function fastballAdjust(p, cfg = CONFIG, opt = null) {
  let d = 0;
  if (p) {
    if (hasTendency(p, "tFinesse")) {
      const e = tendencyEffect("tFinesse", cfg);
      if (e && typeof e.fastball === "number") d += e.fastball;
    }
    if (hasTendency(p, "tPower")) {
      const e = tendencyEffect("tPower", cfg);
      if (e && typeof e.fastball === "number") d += e.fastball;
    }
  }
  if (opt && typeof opt.fastballDelta === "number") d += opt.fastballDelta;
  else if (opt && typeof opt.form === "number") d += byFeelFastballDelta(p, opt.form, cfg);
  return d;
}

/** 勝負球の内角割合への補正（記号 S：tRubberFirst / tRubberThird） */
export function insideShareAdjust(p, batter = null, cfg = CONFIG) {
  if (!p || !batter) return 0;
  const rawBats = typeof batter === "string" ? batter : batter.bats;
  if (!rawBats) return 0;
  const bats = rawBats === "S" ? (p.throws === "L" ? "R" : "L") : rawBats;
  const key = bats === "R" ? "insideVsRight" : bats === "L" ? "insideVsLeft" : null;
  if (!key) return 0;
  let d = 0;
  for (const id of ["tRubberFirst", "tRubberThird"]) {
    if (hasTendency(p, id)) {
      const e = tendencyEffect(id, cfg);
      if (e && typeof e[key] === "number") d += e[key];
    }
  }
  return d;
}

/** 先発投手の交代の目安となる対戦打者数（pacing・tLongLeash・tSaveEnergy） */
export function starterBattersLimit(c, cfg = CONFIG) {
  const PI = cfg.league.pitching;
  let lim = PI.starterBatters + c.ab.stamina * PI.starterPerStamina;
  if (has(c, "pacing")) lim += skillDef("pacing", cfg).effect.battersBonus || 0;
  for (const id of ["tLongLeash", "tSaveEnergy"]) {
    if (hasTendency(c, id)) {
      const e = tendencyEffect(id, cfg);
      if (e && typeof e.starterBatters === "number") lim += e.starterBatters;
    }
  }
  return Math.max(1, lim);
}

/** 救援投手の交代の目安となる対戦打者数（longRelief・pacing） */
export function relieverBattersLimit(c, cfg = CONFIG) {
  let lim = cfg.league.pitching.relieverBatters;
  if (has(c, "longRelief")) lim += skillDef("longRelief", cfg).effect.battersBonus || 0;
  if (has(c, "pacing")) lim += skillDef("pacing", cfg).effect.battersBonus || 0;
  return Math.max(1, lim);
}

/** 5回リード時に交代の目安を超えても5回終了まで続投するか（tWinHunger） */
export function shouldHoldFifth(c, inning, lead, cfg = CONFIG) {
  if (!c || !hasTendency(c, "tWinHunger")) return false;
  const e = tendencyEffect("tWinHunger", cfg);
  return !!(e && inning === (e.inning ?? 5) && lead > 0);
}

/** 9回以降もリードしていれば抑えに代えず続投するか（tGoDistance） */
export function shouldGoDistance(starter, inning, lead, bf, ra, cfg = CONFIG) {
  if (!starter || !hasTendency(starter, "tGoDistance")) return false;
  const e = tendencyEffect("tGoDistance", cfg);
  if (!e) return false;
  const PI = cfg.league.pitching;
  return inning >= (e.fromInning ?? 9) && lead > 0 && bf < starterBattersLimit(starter, cfg) && ra < PI.starterRuns && ra < PI.starterRunsAfter4th;
}

/** 抑えを投入する場面か（atStart: イニング先頭か、tGoDistance・tSaveHunt を考慮） */
export function shouldUseCloser(F, inning, lead, atStart, cfg = CONFIG) {
  const PI = cfg.league.pitching;
  if (inning < 9 || F.closerUsed || !F.L.closer || F.cur === F.L.closer) return false;
  if (F.cur === F.starter && shouldGoDistance(F.starter, inning, lead, F.bf, F.ra, cfg)) return false;
  if (hasTendency(F.L.closer, "tSaveHunt")) {
    const e = tendencyEffect("tSaveHunt", cfg);
    if (e) {
      if (lead >= (e.noLeadFrom ?? 4)) return false;
      const maxLead = e.maxLead ?? PI.closerLeadMax;
      if (atStart) return lead >= (e.minLead ?? 0) && lead <= maxLead;
      return !!(e.midInning ?? true) && lead >= PI.closerLeadMin && lead <= maxLead;
    }
  }
  return atStart && lead >= PI.closerLeadMin && lead <= PI.closerLeadMax;
}

/** 抑え（L.closer）選考時のボーナス（tCloserRole） */
export function closerRoleBonus(p, cfg = CONFIG) {
  if (!p || !hasTendency(p, "tCloserRole")) return 0;
  const e = tendencyEffect("tCloserRole", cfg);
  return e ? (e.closerBonus ?? 15) : 0;
}

/** ワンポイント救援の交代条件を満たしたか（tOneBatter） */
export function isOneBatterDone(c, bf, cfg = CONFIG) {
  if (!c || !hasTendency(c, "tOneBatter")) return false;
  const e = tendencyEffect("tOneBatter", cfg);
  return !!(e && bf >= (e.maxBatters ?? 1));
}

/** 継投候補の中継ぎ投手に与える場面スコア（tMopUp・tCloseGame・tSetupAce・tLeadRole・tOneBatter） */
export function relieverBonus(p, sit = {}, cfg = CONFIG) {
  if (!p) return 0;
  let score = 0;
  const lead = sit.lead;
  if (hasTendency(p, "tMopUp") && typeof lead === "number" && lead < 0) {
    const e = tendencyEffect("tMopUp", cfg);
    if (e) score += e.score ?? 25;
  }
  if (hasTendency(p, "tCloseGame") && typeof lead === "number" && Math.abs(lead) <= (tendencyEffect("tCloseGame", cfg)?.maxDiff ?? 2)) {
    const e = tendencyEffect("tCloseGame", cfg);
    if (e) score += e.score ?? 20;
  }
  if (hasTendency(p, "tSetupAce")) {
    const e = tendencyEffect("tSetupAce", cfg);
    if (e && sit.inning === (e.inning ?? 8) && typeof lead === "number" && lead > 0) score += e.score ?? 25;
  }
  if (hasTendency(p, "tLeadRole") && typeof lead === "number" && lead > 0) {
    const e = tendencyEffect("tLeadRole", cfg);
    if (e) score += e.score ?? 20;
  }
  if (hasTendency(p, "tOneBatter")) {
    const e = tendencyEffect("tOneBatter", cfg);
    if (e) {
      if (sit.inning >= (e.fromInning ?? 7) && sit.batterLefty) score += e.score ?? 30;
      else score += e.offPenalty ?? -20;
    }
  }
  return score;
}

/** ブルペンから場面に最も合う投手の添字を選ぶ（同点時は先の添字を優先） */
export function pickRelieverIndex(pen, sit = {}, cfg = CONFIG, scoreFn = null) {
  if (!pen || !pen.length) return -1;
  let bestIdx = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < pen.length; i++) {
    const p = pen[i];
    const s = (scoreFn ? scoreFn(p) : 0) + relieverBonus(p, sit, cfg);
    if (s > bestScore) { bestScore = s; bestIdx = i; }
  }
  return bestIdx;
}

/** 終盤の左打者に対してワンポイント救援を投入すべきか判定し、該当投手の添字を返す */
export function findOneBatterReliever(pen, cur, sit = {}, cfg = CONFIG) {
  if (!pen || !pen.length) return -1;
  if (cur && hasTendency(cur, "tOneBatter") && tendencyEffect("tOneBatter", cfg)) return -1;
  if (sit.isStarter && !sit.runners) return -1;
  for (let i = 0; i < pen.length; i++) {
    const p = pen[i];
    if (!hasTendency(p, "tOneBatter")) continue;
    const e = tendencyEffect("tOneBatter", cfg);
    if (e && sit.inning >= (e.fromInning ?? 7) && sit.batterLefty) return i;
  }
  return -1;
}

/** 併殺：併殺になる確率の倍率 */
export function doublePlayMul(batter, pitcher, cfg = CONFIG) {
  let m = 1;
  if (batter && has(batter, "rollover")) m *= skillDef("rollover", cfg).effect.dpMul;
  if (batter && has(batter, "liner")) m *= skillDef("liner", cfg).effect.dpMul;
  if (pitcher && has(pitcher, "popUp")) m *= skillDef("popUp", cfg).effect.dpMul;
  if (pitcher && has(pitcher, "grounder")) m *= skillDef("grounder", cfg).effect.dpMul;
  if (batter) m *= genericMul(batter, "dpMul", cfg);
  if (pitcher) m *= genericMul(pitcher, "dpMul", cfg);
  return m;
}

/** 凡打の進塁（二塁→三塁）：確率の倍率 */
export function advanceOnOutMul(batter, cfg = CONFIG) {
  return batter && has(batter, "moveRunner") ? skillDef("moveRunner", cfg).effect.advanceMul : 1;
}

/** バント：送りバント成功率とバント安打率に足す分（buntMaster は buntSure と置きかわる） */
export function buntAdjust(batter, pitcher, byPos = null, cfg = CONFIG) {
  let bunt = 0, buntHit = 0;
  if (batter) {
    if (has(batter, "buntMaster")) {
      const e = skillDef("buntMaster", cfg).effect;
      bunt += e.bunt; buntHit += e.buntHit;
    } else if (has(batter, "buntSure")) {
      bunt += skillDef("buntSure", cfg).effect.bunt;
    }
  }
  if (pitcher && has(pitcher, "pFielding")) {
    bunt += skillDef("pFielding", cfg).effect.bunt;
  }
  if (byPos && BUNT_CORNERS.some((pos) => byPos[pos] && has(byPos[pos], "charge"))) {
    const e = skillDef("charge", cfg).effect;
    bunt += e.bunt; buntHit += e.buntHit;
  }
  return { bunt, buntHit };
}

/** 犠飛：三塁走者が外野への凡打で還る確率の倍率 */
export function sacFlyMul(runner, cfg = CONFIG) {
  return runner && has(runner, "homeJump") ? skillDef("homeJump", cfg).effect.sacFlyMul : 1;
}

/** 走塁：次の塁を狙う確率に足す分（opt: { byPos, fromSecondToHome }） */
export function runningAdjust(runner, cfg = CONFIG, opt = null) {
  let adj = grade(runner, "running", cfg) * skillDef("running", cfg).effect.extraBase;
  if (opt && opt.fromSecondToHome && has(runner, "homeJump")) {
    adj += skillDef("homeJump", cfg).effect.extraHome;
  }
  if (opt && opt.byPos && OUTFIELD_POS.some((pos) => opt.byPos[pos] && has(opt.byPos[pos], "laserArm"))) {
    adj += skillDef("laserArm", cfg).effect.extraBase;
  }
  if (hasTendency(runner, "tRunHard")) {
    const e = tendencyEffect("tRunHard", cfg);
    if (e && e.extraBase) adj += e.extraBase;
  }
  return adj;
}

/** 進塁死：次の塁を狙った走者がアウトになる率（opt: { byPos, toHome }） */
export function extraBaseOutRate(runner, cfg = CONFIG, opt = null) {
  let r = 0;
  if (hasTendency(runner, "tRunHard")) {
    const e = tendencyEffect("tRunHard", cfg);
    if (e && e.outRate) r += e.outRate;
  }
  if (opt && opt.byPos) {
    if (OUTFIELD_POS.some((pos) => opt.byPos[pos] && has(opt.byPos[pos], "laserArm"))) {
      r += skillDef("laserArm", cfg).effect.outRate;
    }
    if (opt.toHome && opt.byPos["捕手"] && has(opt.byPos["捕手"], "plateGuard")) {
      r += skillDef("plateGuard", cfg).effect.outRate;
    }
  }
  return Math.max(0, Math.min(0.95, r));
}

/** チームの守備（L.def）に足す分（守備に就いている選手の glove・tForward。DH は対象外） */
export function teamDefBonus(byPos, cfg = CONFIG) {
  if (!byPos) return 0;
  const W = cfg.league.positionWeight;
  let bonus = 0;
  const gDef = skillDef("glove", cfg).effect.def;
  for (const pos in W) {
    const p = byPos[pos];
    if (!p) continue;
    if (has(p, "glove")) bonus += gDef;
    bonus += genericAdd(p, "def", cfg);
    if (hasTendency(p, "tForward")) {
      const e = tendencyEffect("tForward", cfg);
      if (e && e.def) bonus += e.def;
    }
  }
  return bonus;
}

/** 失策：失策の確率の倍率（opt: { pitcher, bases }） */
export function errorMul(fielder, cfg = CONFIG, opt = null) {
  let m = 1 + grade(fielder, "throwing", cfg) * skillDef("throwing", cfg).effect.error;
  if (has(fielder, "butter")) m *= skillDef("butter", cfg).effect.errorMul;
  if (hasTendency(fielder, "tForward")) {
    const e = tendencyEffect("tForward", cfg);
    if (e && e.errorMul) m *= e.errorMul;
  }
  if (opt && opt.pitcher && hasTendency(opt.pitcher, "tRhythm")) {
    const e = tendencyEffect("tRhythm", cfg);
    if (e && e.errorMul) m *= e.errorMul;
  }
  if (opt && opt.bases) {
    const r2 = opt.bases[1], r3 = opt.bases[2];
    if ((r2 && has(r2, "rushDefense")) || (r3 && has(r3, "rushDefense"))) {
      m *= skillDef("rushDefense", cfg).effect.errorMul;
    }
  }
  return Math.max(0.2, m);
}

/** ケガ：ケガの確率の倍率（主人公の週の判定で使う） */
export function injuryMul(p, cfg = CONFIG) {
  let m = 1 + grade(p, "durable", cfg) * skillDef("durable", cfg).effect.injury;
  if (has(p, "oldInjury")) m *= skillDef("oldInjury", cfg).effect.injuryMul;
  if (has(p, "allOut")) m *= skillDef("allOut", cfg).effect.injuryMul;
  m *= genericMul(p, "injuryMul", cfg);
  return Math.max(0.2, m);
}

/** 疲れの回復に足す分（毎週） */
export function recoveryBonus(p, cfg = CONFIG) {
  return grade(p, "recovery", cfg) * skillDef("recovery", cfg).effect.recovery;
}

/** 監督の信頼度に毎週足す分 */
export function trustBonus(p, cfg = CONFIG) {
  return has(p, "sunshine") ? skillDef("sunshine", cfg).effect.trust : 0;
}

// ---------------------------------------------------------------- 作戦の傾向（記号 X・Y・Z・架空付与）

/** 自動の打ち方（記号 X：おまかせと架空選手用。tFreeSwing・tWaitOut・tFullSwing・tShortSwing） */
export function applyAutoBattingStyle(mod, b, cfg = CONFIG) {
  if (!b || !b.tendencies) return;
  const D = cfg && cfg.league && cfg.league.direct;
  for (const id of ["tFreeSwing", "tWaitOut"]) {
    if (!hasTendency(b, id)) continue;
    const e = tendencyEffect(id, cfg);
    const st = e && e.style && D ? D[e.style] : null;
    if (st && typeof e.styleScale === "number") {
      mod.kMul *= 1 + (st.kMul - 1) * e.styleScale;
      mod.bbMul *= 1 + (st.bbMul - 1) * e.styleScale;
    }
  }
  for (const id of ["tFullSwing", "tShortSwing"]) {
    if (!hasTendency(b, id)) continue;
    const e = tendencyEffect(id, cfg);
    if (e) {
      if (typeof e.contact === "number") mod.contact += e.contact;
      if (typeof e.power === "number") mod.power += e.power;
    }
  }
}

/** 自動の作戦（バント・エンドラン）を選ぶ確率（記号 X） */
export function autoTacticRates(b, sit = {}, cfg = CONFIG) {
  const AT = cfg && cfg.tendencies && cfg.tendencies.autoTactics;
  if (!AT || !b) return { bunt: 0, hitAndRun: 0 };
  const bases = sit.bases || [null, null, null];
  const outs = sit.outs ?? 0;
  const inning = sit.inning ?? 1;
  const lead = sit.lead ?? 0;

  let bunt = 0;
  const B = AT.bunt;
  if (B && outs < 2 && (bases[0] || bases[1]) && !bases[2]) {
    bunt = B.base + (inning >= B.closeInning && Math.abs(lead) <= B.closeMaxDiff ? B.closeBonus : 0);
    const pw = b.ab ? b.ab.power : 60;
    if (pw < B.lowPowerBelow) bunt *= B.lowPowerMul;
    else if (pw >= B.highPowerFrom) bunt *= B.highPowerMul;
    for (const id of ["tConnector", "tFreeSwing", "tFullSwing"]) {
      if (hasTendency(b, id)) {
        const e = tendencyEffect(id, cfg);
        if (e && typeof e.buntMul === "number") bunt *= e.buntMul;
      }
    }
    bunt = Math.max(0, Math.min(B.max, bunt));
  }

  let hitAndRun = 0;
  const HR = AT.hitAndRun;
  if (HR && outs < 2 && bases[0] && !bases[1] && bases[0].ab && bases[0].ab.speed >= HR.minRunnerSpeed) {
    hitAndRun = HR.base * (bases[0].ab.speed >= HR.fastRunnerFrom ? HR.fastRunnerMul : 1);
    for (const id of ["tFreeSwing", "tShortSwing"]) {
      if (hasTendency(b, id)) {
        const e = tendencyEffect(id, cfg);
        if (e && typeof e.hitAndRunMul === "number") hitAndRun *= e.hitAndRunMul;
      }
    }
    hitAndRun = Math.max(0, Math.min(HR.max, hitAndRun));
  }
  return { bunt, hitAndRun };
}

/** 監督が自動で作戦（バント・エンドラン）を選ぶ（記号 X） */
export function chooseAutoTactic(rng, b, sit = {}, cfg = CONFIG) {
  const { bunt, hitAndRun } = autoTacticRates(b, sit, cfg);
  if (bunt <= 0 && hitAndRun <= 0) return null;
  const u = rng.next();
  if (u < bunt) return "bunt";
  if (u < bunt + hitAndRun) return "hitAndRun";
  return null;
}

/** 先発起用時の評価倍率（記号 Y：tBenchBat） */
export function starterEvalMul(p, cfg = CONFIG) {
  if (!p || !hasTendency(p, "tBenchBat")) return 1;
  const e = tendencyEffect("tBenchBat", cfg);
  return e && typeof e.startMul === "number" ? e.startMul : 1;
}

/** 代打候補の評価倍率（記号 Y：tBenchBat） */
export function pinchHitEvalMul(p, cfg = CONFIG) {
  if (!p || !hasTendency(p, "tBenchBat")) return 1;
  const e = tendencyEffect("tBenchBat", cfg);
  return e && typeof e.pinchMul === "number" ? e.pinchMul : 1;
}

/** 代走候補の評価ボーナス（記号 Y：tLateLegs） */
export function pinchRunBonus(p, cfg = CONFIG) {
  if (!p || !hasTendency(p, "tLateLegs")) return 0;
  const e = tendencyEffect("tLateLegs", cfg);
  return e && typeof e.pinchRunBonus === "number" ? e.pinchRunBonus : 0;
}

/** 守備固め候補の評価ボーナス（記号 Y：tLateGlove） */
export function defSubBonus(p, cfg = CONFIG) {
  if (!p || !hasTendency(p, "tLateGlove")) return 0;
  const e = tendencyEffect("tLateGlove", cfg);
  return e && typeof e.defSubBonus === "number" ? e.defSubBonus : 0;
}

/** 調子の振れ幅の倍率（記号 Z：tStreaky・tSteady） */
export function conditionSwingMul(p, cfg = CONFIG) {
  let m = 1;
  for (const id of ["tStreaky", "tSteady"]) {
    if (hasTendency(p, id)) {
      const e = tendencyEffect(id, cfg);
      if (e && typeof e.condSwingMul === "number") m *= e.condSwingMul;
    }
  }
  return m;
}

/** 架空選手の試合ごとの調子補正（記号 Z：tStreaky・tSteady を反映） */
export function rollGameForm(rng, p, cfg = CONFIG) {
  const F = cfg && cfg.tendencies && cfg.tendencies.gameForm;
  if (!F || !p || p.hero) return 0;
  const mul = conditionSwingMul(p, cfg);
  const lim = F.max * mul;
  return Math.max(-lim, Math.min(lim, rng.gauss() * F.sd * mul));
}

/** 架空選手に作戦の傾向を持たせる（矛盾する対はどちらか一方のみ） */
export function rollNpcTendencies(rng, p, cfg = CONFIG) {
  const T = cfg && cfg.tendencies;
  if (!T || !Array.isArray(T.defs)) return;
  const defs = T.defs.filter((d) => forRole(d, p.role));
  const byId = Object.fromEntries(defs.map((d) => [d.id, d]));
  const td = {};
  const handled = new Set();
  for (const pair of T.exclusive || []) {
    const [aId, bId] = pair;
    const da = byId[aId], db = byId[bId];
    if (!da || !db) continue;
    handled.add(aId); handled.add(bId);
    const pa = da.npc || 0, pb = db.npc || 0;
    const u = rng.next();
    if (u < pa) td[aId] = true;
    else if (u < pa + pb) td[bId] = true;
  }
  for (const d of defs) {
    if (handled.has(d.id)) continue;
    if (rng.chance(d.npc || 0)) td[d.id] = true;
  }
  if (Object.keys(td).length) p.tendencies = td;
}

/** 表示用の作戦の傾向一覧 [{ id, name, desc, role }] */
export function tendencyList(p, cfg = CONFIG) {
  const T = cfg && cfg.tendencies;
  if (!T || !Array.isArray(T.defs) || !p || !p.tendencies) return [];
  const out = [];
  for (const d of T.defs) {
    if (p.tendencies[d.id] === true) out.push({ id: d.id, name: d.name, desc: d.desc, role: d.role || "f" });
  }
  return out;
}

// ---------------------------------------------------------------- 架空選手

/** 架空の野手に特殊能力を持たせる（能力の高い選手ほど良いものを持ちやすい） */
export function rollNpcSkills(rng, p, cfg = CONFIG) {
  const N = cfg.skills.npc, G = cfg.skills.grades;
  const sk = {};
  const relAbility = (d) => Math.max(...d.practice.filter((k) => k in p.ab).map((k) => p.ab[k]), 0);
  const defs = cfg.skills.defs.filter((d) => forRole(d, p.role));
  for (const d of defs) {
    if (d.kind === "grade") {
      if (rng.chance(d.npc ?? N.gradeChance)) {
        // 関係する能力が高いほど上の段階になりやすい
        const lean = (relAbility(d) - (N.gradeCenter ? N.gradeCenter[p.role] : 62)) / 12;
        const v = Math.max(-3, Math.min(3, Math.round(lean + rng.gauss() * 1.1))) || (rng.chance(0.5) ? 1 : -1);
        sk[d.id] = G[v + 3];
      }
    } else if (d.kind === "plus") {
      const prob = d.npc !== undefined ? d.npc : N.plusBase + Math.max(0, relAbility(d) - 65) * N.plusPerAbility;
      if (rng.chance(prob)) sk[d.id] = true;
    } else if (d.kind === "minus") {
      if (rng.chance(d.npc ?? N.minusChance)) sk[d.id] = true;
    }
  }
  for (const d of defs) {
    if (d.kind !== "super" || d.heroOnly) continue; // 極意特能は主人公だけ（乱数も使わない）
    const baseOk = skillDef(d.base, cfg).kind === "grade" ? gradeValue(sk[d.base] || "D", cfg) >= 2 : sk[d.base] === true;
    if (baseOk && rng.chance(d.npc ?? N.superChance)) sk[d.id] = true;
  }
  if (Object.keys(sk).length) p.skills = sk;
  if (sk.rival && p.rivalTeam == null) p.rivalTeam = pickRivalTeam(rng, p, cfg);
}

// ---------------------------------------------------------------- 主人公の覚え方

/**
 * 大成功・ひらめき（または上限に達した練習）で特殊能力のきっかけをためる。たまれば覚える（段階型は1段上がる）
 * @param keys その練習で伸ばした能力
 * @param opts { great?, insight?, atCap?, tier? }（tier は互換用）
 * @returns できごとの一覧 [{ type: "cue"|"learn"|"remove"|"super", id, name, text, have, need }]
 */
export function practiceCue(p, rng, keys, opts = {}, cfg = CONFIG, atCapArg = false) {
  const C = cfg.skills.cue;
  const isGreat = opts ? (opts.great ?? opts.tier === "rainbow") : false;
  const isInsight = opts ? (opts.insight ?? opts.tier === "gold") : false;
  const atCap = (opts && opts.atCap) || atCapArg;
  const capCue = !isGreat && !isInsight && atCap && rng.chance(C.atCap);
  if (!isGreat && !isInsight && !capCue) return [];
  const events = [];
  p.skills = p.skills || {};
  p.life.cues = p.life.cues || {};
  const related = cfg.skills.defs.filter((d) => !d.heroOnly && forRole(d, p.role) && d.practice.some((k) => keys.includes(k))); // 極意特能は能力強化でだけ覚える

  // マイナス型が消える
  for (const d of related.filter((d) => d.kind === "minus" && has(p, d.id))) {
    if (rng.chance(C.removeMinusChance)) {
      delete p.skills[d.id];
      events.push({ type: "remove", id: d.id, name: d.name, text: `「${d.name}」を克服した！` });
      return events;
    }
  }
  // 上位型（大成功のときだけ）
  if (isGreat) {
    for (const d of related.filter((d) => d.kind === "super" && !has(p, d.id))) {
      const base = skillDef(d.base, cfg);
      const ok = base.kind === "grade" ? grade(p, d.base, cfg) >= 2 : has(p, d.base);
      if (ok && rng.chance(C.superOnRainbowChance)) {
        p.skills[d.id] = true;
        events.push({ type: "super", id: d.id, name: d.name, text: `特殊能力「${d.name}」に目覚めた！` });
        return events;
      }
    }
  }
  // きっかけをためる：まだ伸ばせるもの（段階型は A 未満、プラス型は持っていない）からひとつ
  const cand = related.filter((d) => (d.kind === "grade" && grade(p, d.id, cfg) < 3) || (d.kind === "plus" && !has(p, d.id)));
  if (!cand.length) return events;
  // すでにきっかけのある能力に寄せる（散らばって、いつまでも覚えられないのを防ぐ）
  const started = cand.filter((x) => (p.life.cues[x.id] || 0) > 0).sort((a, b) => p.life.cues[b.id] - p.life.cues[a.id]);
  const d = started.length && rng.chance(C.focus) ? started[0] : rng.pick(cand);
  const add = isGreat ? C.rainbow : isInsight ? C.gold : 1;
  p.life.cues[d.id] = (p.life.cues[d.id] || 0) + add;
  if (p.life.cues[d.id] >= C.threshold) {
    p.life.cues[d.id] = 0;
    if (d.kind === "grade") {
      const v = grade(p, d.id, cfg) + 1;
      p.skills[d.id] = cfg.skills.grades[v + 3];
      if (v === 0) delete p.skills[d.id]; // D に戻ったら記録しない
      events.push({ type: "learn", id: d.id, name: d.name, text: `「${d.name}」が ${cfg.skills.grades[v + 3]} に上がった！` });
    } else {
      p.skills[d.id] = true;
      if (d.id === "rival" && p.rivalTeam == null) p.rivalTeam = pickRivalTeam(rng, p, cfg);
      const rn = d.id === "rival" && p.rivalTeam != null && cfg.skills.rivalTeamNames ? cfg.skills.rivalTeamNames[p.rivalTeam] : null;
      const t = !rn && d.id === "rival" && p.rivalTeam != null ? (cfg.teams || []).find((x) => x.id === p.rivalTeam) : null;
      const disp = rn || d.name;
      events.push({ type: "learn", id: d.id, name: disp, text: `特殊能力「${disp}」を覚えた！${t ? `（対${t.nickname}）` : ""}` });
    }
  } else {
    events.push({ type: "cue", id: d.id, name: d.name, have: p.life.cues[d.id], need: C.threshold, text: `「${d.name}」のきっかけをつかんだ（${p.life.cues[d.id]}/${C.threshold}）` });
  }
  return events;
}

/** 特殊能力の表示名（球団データ読み込み中の rivalTeamNames にも対応） */
export function skillDisplayName(id, p = null, cfg = CONFIG) {
  if (id === "rival" && p && p.rivalTeam != null && cfg.skills && cfg.skills.rivalTeamNames) {
    const rn = cfg.skills.rivalTeamNames[p.rivalTeam];
    if (rn) return rn;
  }
  const d = skillDef(id, cfg);
  return d ? d.name : "";
}

/** 表示用の一覧 [{ id, name, kind, label（"A" など）, desc }] */
export function skillList(p, cfg = CONFIG) {
  const out = [];
  for (const d of cfg.skills.defs) {
    const v = p.skills && p.skills[d.id];
    if (!v) continue;
    let desc = d.desc;
    if (d.id === "rival" && p.rivalTeam != null) {
      const t = (cfg.teams || []).find((x) => x.id === p.rivalTeam);
      if (t) desc = `${t.city + t.nickname}との試合で力を発揮する`;
    }
    out.push({ id: d.id, name: skillDisplayName(d.id, p, cfg), kind: d.kind, label: typeof v === "string" ? v : "", desc });
  }
  const order = { super: 0, plus: 1, grade: 2, minus: 3 };
  out.sort((a, b) => order[a.kind] - order[b.kind] || (a.label < b.label ? -1 : 1));
  return out;
}
