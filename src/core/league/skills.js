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

export const has = (p, id) => !!(p.skills && p.skills[id] === true);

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
 * @param sit { risp, basesFull, leadoff, lefty, pitchKind, inning, lead, outs, bottom, gameHits, gameHr, firstMatchup, home, month, order, pinchHit, postseason, oppTeamId, nextBatter, pitcher, teamPitcher }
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
  if (sit.postseason && has(b, "bigStage")) { const e = E("bigStage"); mod.contact += e.contact; mod.power += e.power; }
  if (has(b, "rival") && b.rivalTeam != null && sit.oppTeamId === b.rivalTeam) {
    const e = E("rival");
    mod.contact += e.contact; mod.power += e.power;
  }
}

/**
 * 打席の補正に、投手の特殊能力を足す（第2弾 N5〜）
 * @param sit { risp, runners, lefty, sameSide, inning, firstOfStart, isStarter, bf, pitchKind, lead, outs, firstMatchup, month, postseason, oppTeamId, inningRuns, justAllowedRun, gameRuns }
 */
export function applyPitcherSkills(mod, c, sit = {}, cfg = CONFIG) {
  if (!c.skills) return;
  const E = (id) => skillDef(id, cfg).effect;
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
  if (sit.postseason && has(c, "bigStage")) mod.pitcher += E("bigStage").pitcher;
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
}

/** 盗塁：試みやすさの倍率と、成功率に足す分（pitcher があれば、投手のクイック・牽制も入れる） */
export function stealAdjust(runner, cfg = CONFIG, pitcher = null) {
  let attemptMul = 1, success = 0;
  const g = grade(runner, "stealing", cfg);
  if (g) {
    const e = skillDef("stealing", cfg).effect;
    attemptMul *= 1 + g * e.attempt; success += g * e.success;
  }
  if (pitcher && pitcher.skills) {
    const q = grade(pitcher, "quick", cfg);
    if (q) { const e = skillDef("quick", cfg).effect; attemptMul *= 1 + q * e.attempt; success += q * e.success; }
    if (has(pitcher, "pickoff")) attemptMul *= skillDef("pickoff", cfg).effect.attemptMul;
    if (has(pitcher, "runnersOK")) attemptMul *= skillDef("runnersOK", cfg).effect.attemptMul;
  }
  return { attemptMul: Math.max(0.2, attemptMul), success };
}

/** 投手の主人公：登板の疲れの倍率（鉄腕） */
export function pitchFatigueMul(p, cfg = CONFIG) {
  return has(p, "ironArm") ? skillDef("ironArm", cfg).effect.pitchFatigue : 1;
}

/** 走塁：次の塁を狙う確率に足す分 */
export function runningAdjust(runner, cfg = CONFIG) {
  return grade(runner, "running", cfg) * skillDef("running", cfg).effect.extraBase;
}

/** 失策：失策の確率の倍率 */
export function errorMul(fielder, cfg = CONFIG) {
  let m = 1 + grade(fielder, "throwing", cfg) * skillDef("throwing", cfg).effect.error;
  if (has(fielder, "butter")) m *= skillDef("butter", cfg).effect.errorMul;
  return Math.max(0.2, m);
}

/** ケガ：ケガの確率の倍率（主人公の週の判定で使う） */
export function injuryMul(p, cfg = CONFIG) {
  let m = 1 + grade(p, "durable", cfg) * skillDef("durable", cfg).effect.injury;
  if (has(p, "oldInjury")) m *= skillDef("oldInjury", cfg).effect.injuryMul;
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
    if (d.kind !== "super") continue;
    const baseOk = skillDef(d.base, cfg).kind === "grade" ? gradeValue(sk[d.base] || "D", cfg) >= 2 : sk[d.base] === true;
    if (baseOk && rng.chance(d.npc ?? N.superChance)) sk[d.id] = true;
  }
  if (Object.keys(sk).length) p.skills = sk;
  if (sk.rival && p.rivalTeam == null) p.rivalTeam = pickRivalTeam(rng, p, cfg);
}

// ---------------------------------------------------------------- 主人公の覚え方

/**
 * 練習のスロットで金・虹が出たとき、きっかけをためる。たまれば覚える（段階型は1段上がる）
 * @param keys その練習で伸ばした能力
 * @returns できごとの一覧 [{ type: "cue"|"learn"|"remove"|"super", id, name, text, have, need }]
 */
export function practiceCue(p, rng, keys, spin, cfg = CONFIG, atCap = false) {
  const C = cfg.skills.cue;
  const capCue = atCap && spin.tier === "normal" && rng.chance(C.atCap);
  if (spin.tier === "normal" && !capCue) return [];
  const events = [];
  p.skills = p.skills || {};
  p.life.cues = p.life.cues || {};
  const related = cfg.skills.defs.filter((d) => forRole(d, p.role) && d.practice.some((k) => keys.includes(k)));

  // マイナス型が消える
  for (const d of related.filter((d) => d.kind === "minus" && has(p, d.id))) {
    if (rng.chance(C.removeMinusChance)) {
      delete p.skills[d.id];
      events.push({ type: "remove", id: d.id, name: d.name, text: `「${d.name}」を克服した！` });
      return events;
    }
  }
  // 上位型（虹のときだけ）
  if (spin.tier === "rainbow") {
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
  const add = spin.tier === "rainbow" ? C.rainbow : spin.tier === "gold" ? C.gold : 1;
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
      const t = d.id === "rival" && p.rivalTeam != null ? (cfg.teams || []).find((x) => x.id === p.rivalTeam) : null;
      events.push({ type: "learn", id: d.id, name: d.name, text: `特殊能力「${d.name}」を覚えた！${t ? `（対${t.nickname}）` : ""}` });
    }
  } else {
    events.push({ type: "cue", id: d.id, name: d.name, have: p.life.cues[d.id], need: C.threshold, text: `「${d.name}」のきっかけをつかんだ（${p.life.cues[d.id]}/${C.threshold}）` });
  }
  return events;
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
    out.push({ id: d.id, name: d.name, kind: d.kind, label: typeof v === "string" ? v : "", desc });
  }
  const order = { super: 0, plus: 1, grade: 2, minus: 3 };
  out.sort((a, b) => order[a.kind] - order[b.kind] || (a.label < b.label ? -1 : 1));
  if (Array.isArray(p.extraSkills)) {
    for (const x of p.extraSkills) {
      out.push({ id: null, name: x.name, kind: x.kind || "plus", label: x.label || "", desc: "表示のみ（効果なし）", displayOnly: true });
    }
  }
  return out;
}
