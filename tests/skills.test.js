import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { createLeague } from "../src/core/league/season.js";
import { newMod } from "../src/core/league/game.js";
import { gradeValue, grade, applyBatterSkills, practiceCue, injuryMul, recoveryBonus, stealAdjust, errorMul, skillList } from "../src/core/league/skills.js";
import { newCareer, heroOf } from "../src/core/career.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "speed", draftClass: "col1" };
const bat = (skills, extra = {}) => ({ role: "f", ab: { contact: 60, power: 60, speed: 60, arm: 60, fielding: 60, mental: 60, ...extra }, skills });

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
    ok(withSk / f.length > 0.5 && withSk / f.length < 0.98, `持っている野手 ${Math.round((withSk / f.length) * 100)}%`);
    const pit = ps.filter((p) => p.role === "p");
    const pWith = pit.filter((p) => p.skills && Object.keys(p.skills).length).length;
    ok(pWith / pit.length > 0.5 && pWith / pit.length < 0.98, `持っている投手 ${Math.round((pWith / pit.length) * 100)}%`);
    const role = (k) => CONFIG.skills.defs.find((d) => d.id === k).role || "f";
    for (const p of pit) for (const k of Object.keys(p.skills || {})) ok(role(k) !== "f", `投手が野手の能力 ${k}`);
    for (const p of f) for (const k of Object.keys(p.skills || {})) ok(role(k) !== "p", `野手が投手の能力 ${k}`);
    for (const p of f) for (const [k, v] of Object.entries(p.skills || {})) ok(CONFIG.skills.defs.some((d) => d.id === k) && (v === true || CONFIG.skills.grades.includes(v)), `${k}=${v}`);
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
};
