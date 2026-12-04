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

// ---------------------------------------------------------------- 試合への効き方

/**
 * 打席の補正に、打者の特殊能力を足す
 * @param sit { risp（得点圏に走者）, leadoff（回の先頭）, lefty（投手が左） }
 */
export function applyBatterSkills(mod, b, sit, cfg = CONFIG) {
  if (!b.skills) return;
  const E = (id) => skillDef(id, cfg).effect;
  if (sit.risp) {
    const g = grade(b, "clutch", cfg);
    if (g) { mod.contact += g * E("clutch").contact; mod.power += g * E("clutch").power; }
    if (has(b, "showman")) { mod.contact += E("showman").contact; mod.power += E("showman").power; }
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
}

/**
 * 打席の補正に、投手の特殊能力を足す（第2弾 N5）
 * @param sit { risp, runners（走者がいる）, lefty（打者が左）, inning, firstOfStart（先発した試合の1回）, bf（この投手が対戦した打者数）, pitchKind（勝負球 "fast"|"break"） }
 */
export function applyPitcherSkills(mod, c, sit, cfg = CONFIG) {
  if (!c.skills) return;
  const E = (id) => skillDef(id, cfg).effect;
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
      if (rng.chance(N.gradeChance)) {
        // 関係する能力が高いほど上の段階になりやすい
        const lean = (relAbility(d) - (N.gradeCenter ? N.gradeCenter[p.role] : 62)) / 12;
        const v = Math.max(-3, Math.min(3, Math.round(lean + rng.gauss() * 1.1))) || (rng.chance(0.5) ? 1 : -1);
        sk[d.id] = G[v + 3];
      }
    } else if (d.kind === "plus") {
      if (rng.chance(N.plusBase + Math.max(0, relAbility(d) - 65) * N.plusPerAbility)) sk[d.id] = true;
    } else if (d.kind === "minus") {
      if (rng.chance(N.minusChance)) sk[d.id] = true;
    }
  }
  for (const d of defs) {
    if (d.kind !== "super") continue;
    const baseOk = skillDef(d.base, cfg).kind === "grade" ? gradeValue(sk[d.base] || "D", cfg) >= 2 : sk[d.base] === true;
    if (baseOk && rng.chance(N.superChance)) sk[d.id] = true;
  }
  if (Object.keys(sk).length) p.skills = sk;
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
      events.push({ type: "learn", id: d.id, name: d.name, text: `特殊能力「${d.name}」を覚えた！` });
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
    out.push({ id: d.id, name: d.name, kind: d.kind, label: typeof v === "string" ? v : "", desc: d.desc });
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
