import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { createLeague } from "../src/core/league/season.js";
import { newMod } from "../src/core/league/game.js";
import { gradeValue, grade, applyBatterSkills, applyPitcherSkills, practiceCue, injuryMul, recoveryBonus, stealAdjust, errorMul, skillList, skillDef, forRole } from "../src/core/league/skills.js";
import { newCareer, heroOf } from "../src/core/career.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "speed", draftClass: "col1" };
const bat = (skills, extra = {}) => ({ role: "f", ab: { contact: 60, power: 60, speed: 60, arm: 60, fielding: 60, mental: 60, ...extra }, skills });
const pit = (skills, extra = {}) => ({ role: "p", throws: "R", ab: { velocity: 60, control: 60, stamina: 60, breaking: 60, mental: 60, ...extra }, skills });

export const tests = {
  "段階：D が0、A が+3、G が−3": () => {
    equal(gradeValue("D"), 0);
    equal(gradeValue("A"), 3);
    equal(gradeValue("G"), -3);
    equal(grade(bat({ clutch: "B" }), "clutch"), 2);
    equal(grade(bat({}), "clutch"), 0);
  },

  "勝負どころは得点圏だけで効く": () => {
    const b = bat({ clutch: "A" });
    const e = CONFIG.skills.defs.find((d) => d.id === "clutch").effect;
    const m1 = newMod(); applyBatterSkills(m1, b, { risp: true });
    equal(m1.contact, 3 * e.contact);
    const m2 = newMod(); applyBatterSkills(m2, b, { risp: false });
    equal(m2.contact, 0);
  },

  "プラス型・マイナス型は倍率で効く": () => {
    const m = newMod();
    applyBatterSkills(m, bat({ slugger: true, whiffs: true }), {});
    ok(m.hrMul > 1 && m.kMul > 1);
    const m2 = newMod();
    applyBatterSkills(m2, bat({ legs: true }, { speed: 50 }), {});
    equal(m2.hitMul, 1, "足で稼ぐは足が遅いと効かない");
  },

  "盗塁・失策・ケガ・回復の効き方": () => {
    ok(stealAdjust(bat({ stealing: "A" })).attemptMul > 1);
    ok(stealAdjust(bat({ stealing: "G" })).success < 0);
    ok(errorMul(bat({ throwing: "A" })) < 1);
    ok(errorMul(bat({ butter: true })) > 1);
    ok(injuryMul(bat({ durable: "A" })) < 1);
    ok(injuryMul(bat({ oldInjury: true })) > 1);
    ok(recoveryBonus(bat({ recovery: "B" })) > 0);
  },

  "架空の選手の一部が特殊能力を持つ。投手は投手用（と両方用）だけ": () => {
    const L = createLeague(Rng.fromSeed("npc-skills"));
    const ps = Object.values(L.players);
    const f = ps.filter((p) => p.role === "f");
    const withSk = f.filter((p) => p.skills && Object.keys(p.skills).length).length;
    const fAvg = f.reduce((s, p) => s + Object.keys(p.skills || {}).length, 0) / f.length;
    ok(withSk / f.length > 0.8 && fAvg >= 2 && fAvg <= 12, `野手 ${Math.round((withSk / f.length) * 100)}% 平均${fAvg.toFixed(1)}個`);
    const pit = ps.filter((p) => p.role === "p");
    const pWith = pit.filter((p) => p.skills && Object.keys(p.skills).length).length;
    const pAvg = pit.reduce((s, p) => s + Object.keys(p.skills || {}).length, 0) / pit.length;
    ok(pWith / pit.length > 0.8 && pAvg >= 2 && pAvg <= 12, `投手 ${Math.round((pWith / pit.length) * 100)}% 平均${pAvg.toFixed(1)}個`);
    const role = (k) => CONFIG.skills.defs.find((d) => d.id === k).role || "f";
    for (const p of pit) for (const k of Object.keys(p.skills || {})) ok(role(k) !== "f", `投手が野手の能力 ${k}`);
    for (const p of f) for (const k of Object.keys(p.skills || {})) ok(role(k) !== "p", `野手が投手の能力 ${k}`);
    for (const p of ps) for (const [k, v] of Object.entries(p.skills || {})) ok(CONFIG.skills.defs.some((d) => d.id === k) && (v === true || CONFIG.skills.grades.includes(v)), `${k}=${v}`);
  },

  "主人公はタイプに合った段階型を C で持って入団する": () => {
    const G = newCareer("hero-skill", HERO);
    equal(heroOf(G).skills.stealing, "C");
  },

  "金・虹できっかけがたまり、たまると覚える。普通の結果ではたまらない": () => {
    const G = newCareer("cue", HERO);
    const p = heroOf(G);
    const rng = Rng.fromSeed("cue-rng");
    equal(practiceCue(p, rng, ["power"], { tier: "normal" }).length, 0);
    const before = skillList(p).length;
    let learned = false;
    for (let i = 0; i < 30 && !learned; i++) {
      const ev = practiceCue(p, rng, ["power"], { tier: "gold" });
      if (ev.some((e) => e.type === "learn")) learned = true;
    }
    ok(learned, "金を30回出しても覚えない");
    ok(skillList(p).length >= before, "覚えたのに減った");
  },

  "マイナス型は関係する練習の金・虹で消えることがある": () => {
    const G = newCareer("minus", HERO);
    const p = heroOf(G);
    p.skills.whiffs = true;
    const rng = Rng.fromSeed("minus-rng");
    let removed = false;
    for (let i = 0; i < 20 && !removed; i++) removed = practiceCue(p, rng, ["contact"], { tier: "gold" }).some((e) => e.type === "remove");
    ok(removed && !p.skills.whiffs);
  },

  "T-006：新しい特殊能力78種（計115種）が正しく登録されている": () => {
    const defs = CONFIG.skills.defs;
    equal(defs.length, 115);
    equal(new Set(defs.map((d) => d.id)).size, 115, "id が重複している");
    const fKeys = new Set(CONFIG.ability.keys);
    const pKeys = new Set(CONFIG.league.pitcherKeys);
    for (const d of defs) {
      ok(d.name && d.desc && d.effect && Array.isArray(d.practice) && d.practice.length > 0, `定義不足 ${d.id}`);
      if (d.kind === "super") {
        const base = skillDef(d.base);
        ok(base && forRole(base, d.role || "f"), `super の base 不正 ${d.id}`);
      }
      if (forRole(d, "f")) ok(d.practice.some((k) => fKeys.has(k)), `野手が練習で覚えられない ${d.id}`);
      if (forRole(d, "p")) ok(d.practice.some((k) => pKeys.has(k)), `投手が練習で覚えられない ${d.id}`);
    }
    const added = defs.slice(37);
    equal(added.length, 78);
    for (const d of added) ok(typeof d.npc === "number" && d.npc > 0 && d.npc < 1, `npc 確率が不正 ${d.id}`);
  },

  "T-006：打者の新しい特殊能力7種が場面どおりに効く": () => {
    const m1 = newMod();
    applyBatterSkills(m1, bat({ foulAway: true, swingAll: true }), {});
    ok(m1.kMul < 1 && m1.bbMul < 1, "foulAway + swingAll");

    const fast = bat({ fastContact: true, fastPower: true });
    const mf1 = newMod(); applyBatterSkills(mf1, fast, { pitchKind: "fast" });
    equal(mf1.contact, 2.5); equal(mf1.power, 3);
    const mf2 = newMod(); applyBatterSkills(mf2, fast, { pitchKind: "break" });
    equal(mf2.contact, 0); equal(mf2.power, 0);

    const brk = bat({ breakContact: true, breakPower: true });
    const mb1 = newMod(); applyBatterSkills(mb1, brk, { pitchKind: "break" });
    equal(mb1.contact, 2.5); equal(mb1.power, 3);
    const mb2 = newMod(); applyBatterSkills(mb2, brk, { pitchKind: "fast" });
    equal(mb2.contact, 0); equal(mb2.power, 0);

    const ms1 = newMod(); applyBatterSkills(ms1, bat({ smallPower: true }, { power: 55 }), {});
    ok(ms1.hrMul > 1, "パワー60未満で効かない");
    const ms2 = newMod(); applyBatterSkills(ms2, bat({ smallPower: true }, { power: 60 }), {});
    equal(ms2.hrMul, 1, "パワー60以上なのに効いた");
  },

  "T-006：投手の新しい特殊能力14種が場面どおりに効く": () => {
    const c = pit({
      longPower: true, hanger: true, makeWait: true, missBarrel: true, sameSideRun: true,
      scatter: true, runnerNerves: true, lateMove: true, getAhead: true, runnersOK: true,
      fallBehind: true, lightBall: true, fastStart: true, gyro: true,
    });
    const mFast = newMod();
    applyPitcherSkills(mFast, c, { runners: true, sameSide: true, firstOfStart: true, bf: 15, pitchKind: "fast" });
    equal(mFast.pitcher, 2 + 4, "longPower + fastStart");
    ok(mFast.kMul > 1, "scatter + gyro");
    ok(mFast.hitMul < 1.01, "sameSideRun などが効く");

    const mFast14 = newMod();
    applyPitcherSkills(mFast14, pit({ longPower: true }), { bf: 14, pitchKind: "fast" });
    equal(mFast14.pitcher, 0, "14人目では longPower は効かない");

    const mBreak = newMod();
    applyPitcherSkills(mBreak, pit({ hanger: true, makeWait: true, lateMove: true, lightBall: true, gyro: true }), { pitchKind: "break" });
    ok(mBreak.hrMul > 1 && mBreak.hitMul < 1 && mBreak.kMul === 1);

    const mRun = newMod();
    applyPitcherSkills(mRun, pit({ missBarrel: true, runnerNerves: true, runnersOK: true }), { runners: true });
    ok(mRun.hrMul < 1 && mRun.bbMul > 1, "走者ありの補正");
    const mNoRun = newMod();
    applyPitcherSkills(mNoRun, pit({ missBarrel: true, runnerNerves: true, runnersOK: true }), { runners: false });
    equal(mNoRun.hrMul, 1); equal(mNoRun.bbMul, 1);

    const mSide = newMod();
    applyPitcherSkills(mSide, pit({ sameSideRun: true }), { sameSide: false, pitchKind: "fast" });
    equal(mSide.hitMul, 1, "逆打席・両打ちでは効かない");

    const mAlways = newMod();
    applyPitcherSkills(mAlways, pit({ scatter: true, getAhead: true, fallBehind: true }), {});
    ok(mAlways.kMul > 1 && mAlways.bbMul !== 1 && mAlways.hitMul !== 1);

    ok(stealAdjust({}, CONFIG, pit({ runnersOK: true })).attemptMul < 1, "runnersOK で盗塁抑制");
  },

  "T-006：架空選手は新しい特殊能力も持ち、super は元の能力を持つ選手だけ": () => {
    const L = createLeague(Rng.fromSeed("npc-new-skills"));
    const ps = Object.values(L.players);
    const addedIds = new Set(CONFIG.skills.defs.slice(37).map((d) => d.id));
    let hasNewF = false, hasNewP = false;
    for (const p of ps) {
      if (!p.skills) continue;
      for (const id of Object.keys(p.skills)) {
        if (addedIds.has(id)) {
          if (p.role === "f") hasNewF = true; else hasNewP = true;
        }
        const d = skillDef(id);
        if (d.kind === "super") {
          const base = skillDef(d.base);
          if (base.kind === "grade") ok(grade(p, d.base) >= 2, `${id} なのに ${d.base}=${p.skills[d.base]}`);
          else ok(p.skills[d.base] === true, `${id} なのに ${d.base} がない`);
        }
      }
    }
    ok(hasNewF && hasNewP, "架空選手に新しい特殊能力が配られていない");
  },

  "T-006：主人公の練習（practiceCue）で新しい特殊能力も覚えられる": () => {
    const addedIds = new Set(CONFIG.skills.defs.slice(37).map((d) => d.id));
    const gf = newCareer("t006-cue-f", HERO);
    const pf = heroOf(gf);
    const rngF = Rng.fromSeed("t006-cue-f-rng");
    for (let i = 0; i < 400; i++) practiceCue(pf, rngF, ["contact", "mental", "speed"], { tier: i % 2 ? "gold" : "rainbow" });
    ok(Object.keys(pf.skills).some((id) => addedIds.has(id)), "野手が新しい特殊能力を覚えていない");

    const gp = newCareer("t006-cue-p", { role: "p", name: "試験 投手", hand: "右投右打", type: "fastball", draftClass: "corpHigh" });
    const pp = heroOf(gp);
    const rngP = Rng.fromSeed("t006-cue-p-rng");
    for (let i = 0; i < 400; i++) practiceCue(pp, rngP, ["velocity", "control", "mental"], { tier: i % 2 ? "gold" : "rainbow" });
    ok(Object.keys(pp.skills).some((id) => addedIds.has(id)), "投手が新しい特殊能力を覚えていない");
  },
};
