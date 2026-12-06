import { newCareer, startWeek, finishWeek, advanceWeek, heroOf, expectedGain, matesCandidates, mateMatchForAction } from "../src/core/career.js";
import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { weekInfo } from "../src/core/calendar.js";
import { addMateAffinity, mateAffinity, mateMatch, teachChance, teachableSkills, tryTeachSkill } from "../src/core/hero/mates.js";
import { playWeek } from "../src/core/hero/week.js";
import { has } from "../src/core/league/skills.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "仲間 テスト", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "hs1" };
const PITCHER = { role: "p", name: "投手 テスト", hand: "右投右打", type: "fastball", draftClass: "hs1" };
const findWeek = (phaseId) => {
  for (let w = 0; w < 50; w++) {
    if (weekInfo(w).phase.id === phaseId) return w;
  }
  throw new Error(`時期が見つからない: ${phaseId}`);
};
const OFF_WEEK = findWeek("offseason");
const SELF_WEEK = findWeek("selfTraining");
const SEASON_WEEK = findWeek("seasonFirst");

export const tests = {
  "仲間候補：毎週2〜3人で同じ週なら何度呼んでも同じ、オフだけライバルも入る": () => {
    const G = newCareer("mates-cand", HERO);
    G.week = SEASON_WEEK;
    const rngBefore = JSON.stringify(G.rng.getState());
    const a = matesCandidates(G);
    const b = matesCandidates(G);
    equal(JSON.stringify(G.rng.getState()), rngBefore, "matesCandidates が乱数を消費した");
    ok(a.length >= CONFIG.practice.mates.candidates[0] && a.length <= CONFIG.practice.mates.candidates[1], `人数が範囲外: ${a.length}`);
    equal(a.map((x) => `${x.id}:${x.kind}`).join(","), b.map((x) => `${x.id}:${x.kind}`).join(","), "同じ週で候補が変わった");
    const hero = heroOf(G);
    ok(a.every((x) => x.player.teamId === hero.teamId && x.role === "f" && !x.isRival), "シーズン中に他球団・異役割・ライバルが入った");

    // オフ（offseason / selfTraining / ウインターリーグ中）はライバル（同じ役割）が候補に入る週がある
    let sawRivalOff = false;
    for (let y = 0; y < 8 && !sawRivalOff; y++) {
      G.L.year = 1 + y;
      for (const w of [OFF_WEEK, SELF_WEEK]) {
        G.week = w;
        if (matesCandidates(G).some((x) => x.isRival && x.role === "f")) sawRivalOff = true;
      }
    }
    ok(sawRivalOff, "オフの候補にライバルが出なかった");

    // ウインターリーグ中もオフ扱い
    hero.life.winter = { weeksLeft: 3, keys: ["contact", "power"], score: 0 };
    let sawRivalWinter = false;
    for (let y = 0; y < 8 && !sawRivalWinter; y++) {
      G.L.year = 20 + y;
      G.week = SEASON_WEEK;
      if (matesCandidates(G).some((x) => x.isRival)) sawRivalWinter = true;
    }
    ok(sawRivalWinter, "ウインターリーグ中にライバルが候補に出なかった");
  },

  "ふだんの「仲間と」：伸び×0.9・疲れ×0.7・親密度上昇・やる気上昇・先輩は mentor.affinity": () => {
    const G = newCareer("mates-normal", HERO);
    const hero = heroOf(G);
    hero.ab.contact = 40;
    hero.pot.contact = 80;
    hero.ab.power = 80;
    const mate = Object.values(G.L.players).find((x) => !x.hero && x.teamId === hero.teamId && x.role === "f" && x.id !== hero.life.mentor?.id);
    mate.ab.contact = 30;
    mate.ab.power = 70; // 得意はパワーなので打撃練習(ミート)とは不一致

    const eNorm = expectedGain(G, "batting", { week: OFF_WEEK, mode: "normal" }).contact;
    const eMate = expectedGain(G, "batting", { week: OFF_WEEK, mode: "mates", mate }).contact;
    ok(Math.abs(eMate - eNorm * CONFIG.practice.mates.growthMul) < 1e-6, `ふだんの仲間倍率が0.9でない: ${eMate / eNorm}`);

    G.week = OFF_WEEK;
    const f0 = hero.life.fatigue;
    const m0 = hero.life.motivation;
    const batFat = CONFIG.actions.find((a) => a.id === "batting").fatigue;
    const rep = playWeek(hero, G.rng, { week: OFF_WEEK, action: "batting", mode: "mates", mate });
    equal(rep.mode, "mates");
    equal(rep.mate.id, mate.id);
    equal(rep.mate.name, mate.name);
    equal(rep.mate.matched, false);
    equal(rep.mate.mul, CONFIG.practice.mates.growthMul);
    const expectedFat = Math.max(0, f0 + batFat * CONFIG.practice.mates.fatigueMul - CONFIG.fatigue.weeklyRecovery);
    ok(Math.abs(hero.life.fatigue - expectedFat) < 1e-6, `疲れが×0.7でない: ${hero.life.fatigue} ≠ ${expectedFat}`);
    ok(hero.life.motivation > m0, "仲間と練習でやる気が増えなかった");
    equal(hero.life.mates[mate.id], CONFIG.practice.mates.affinityGain, "チームメイトの親密度が増えない");

    // 先輩と練習したときは life.mentor.affinity が増え、life.mates には入らない
    const mentor = G.L.players[hero.life.mentor.id];
    const ma0 = hero.life.mentor.affinity;
    playWeek(hero, G.rng, { week: OFF_WEEK, action: "batting", mode: "mates", mate: mentor });
    equal(hero.life.mentor.affinity, ma0 + CONFIG.practice.mates.mentorAffinityGain, "先輩の親密度が増えない");
    equal(hero.life.mates[mentor.id], undefined, "先輩が life.mates にも入った");
  },

  "得意な練習の判定と倍率上限（効き1のみ対象・差10で1.4倍・差30以上で上限1.8倍・疲れ×1.0）": () => {
    const G = newCareer("mates-match", HERO);
    const hero = heroOf(G);
    const mate = Object.values(G.L.players).find((x) => !x.hero && x.teamId === hero.teamId && x.role === "f");
    for (const k of CONFIG.ability.keys) mate.ab[k] = 30;

    // 相手のいちばん高い能力を肩力(arm)にする → 守備練習(fielding:1, arm:0.6)では一致しない、特守(arm)なら一致
    mate.ab.arm = 80;
    hero.ab.arm = 50;
    const mDef = mateMatchForAction(G, "defense", mate);
    equal(mDef.matched, false, "効き0.6の能力で得意一致になってしまった");
    const mSpec = mateMatchForAction(G, "special", mate, { target: "arm" });
    equal(mSpec.matched, true);
    equal(mSpec.mul, CONFIG.practice.mates.matchMaxMul);

    // ミートが最高で差10 → 1.4倍、差35 → 上限1.8倍、主人公≧相手 → 不一致
    mate.ab.arm = 30;
    mate.ab.contact = 70;
    hero.ab.contact = 60;
    const m10 = mateMatch(hero, mate, { contact: 1 });
    equal(m10.matched, true);
    equal(m10.mul, Math.round((CONFIG.practice.mates.matchBaseMul + 10 * CONFIG.practice.mates.matchPerDiff) * 1000) / 1000);
    equal(m10.fatigueMul, CONFIG.practice.mates.matchFatigueMul);

    hero.ab.contact = 35;
    const m35 = mateMatch(hero, mate, { contact: 1 });
    equal(m35.matched, true);
    equal(m35.mul, CONFIG.practice.mates.matchMaxMul);

    hero.ab.contact = 70;
    equal(mateMatch(hero, mate, { contact: 1 }).matched, false, "同値で得意一致になった");

    // 疲れ×1.0・rep.mate と expectedGain の一致
    hero.ab.contact = 40;
    const f0 = hero.life.fatigue;
    const batFat = CONFIG.actions.find((a) => a.id === "batting").fatigue;
    let verified = false;
    for (let i = 0; i < 10 && !verified; i++) {
      const G2 = newCareer("mates-exp-" + i, HERO);
      const h2 = heroOf(G2);
      const mate2 = Object.values(G2.L.players).find((x) => !x.hero && x.teamId === h2.teamId && x.role === "f");
      for (const k of CONFIG.ability.keys) mate2.ab[k] = 30;
      mate2.ab.contact = 70;
      h2.ab.contact = 40;
      const rngBefore = JSON.stringify(G2.rng.getState());
      const exp = expectedGain(G2, "batting", { week: OFF_WEEK, mode: "mates", mateId: mate2.id }).contact;
      equal(JSON.stringify(G2.rng.getState()), rngBefore, "expectedGain(mates) が乱数を消費した");
      const rep = playWeek(h2, G2.rng, { week: OFF_WEEK, action: "batting", mode: "mates", mate: mate2 });
      if (!rep.great) {
        ok(Math.abs(rep.equiv.contact - exp) < 1e-6, `${rep.equiv.contact} ≠ ${exp}`);
        equal(rep.mate.matched, true);
        equal(rep.mate.mul, CONFIG.practice.mates.matchMaxMul);
        const expFat = Math.max(0, f0 + batFat * CONFIG.practice.mates.matchFatigueMul - CONFIG.fatigue.weeklyRecovery);
        ok(Math.abs(h2.life.fatigue - expFat) < 1e-6, "一致時の疲れが×1.0でない");
        verified = true;
      }
    }
    ok(verified, "非大成功の週が確認できなかった");
  },

  "伝授：持てない役割の特殊能力・作戦の傾向・マイナス型を選ばず、確率とログが正しい": () => {
    const M = CONFIG.practice.mates;
    ok(Math.abs(teachChance(0) - M.teachBase) < 1e-9);
    ok(Math.abs(teachChance(M.affinityMax) - M.teachMax) < 1e-9);

    // 野手主人公：相手が投手専用の特殊能力とマイナス型と作戦の傾向だけ持っていても対象外
    const Gf = newCareer("teach-filter-f", HERO);
    const hf = heroOf(Gf);
    hf.skills = {};
    const mateF = Object.values(Gf.L.players).find((x) => !x.hero && x.teamId === hf.teamId && x.role === "f");
    mateF.skills = { punchout: true, gyro: true, whiffs: true, gopher: true, slugger: true };
    mateF.tendencies = { tFreeSwing: true, tFullSwing: true, tNoShake: true };
    const listF = teachableSkills(hf, mateF);
    equal(listF.map((d) => d.id).join(","), "slugger", `野手の伝授候補に不正な能力が入った: ${listF.map((d) => d.id)}`);
    ok(!listF.some((d) => d.id.startsWith("t")), "作戦の傾向が伝授候補に入った");

    // 投手主人公：相手が野手専用しか持っていなければ伝授候補が空、投手専用・共通だけ候補
    const Gp = newCareer("teach-filter-p", PITCHER);
    const hp = heroOf(Gp);
    hp.skills = {};
    const mateP = Object.values(Gp.L.players).find((x) => !x.hero && x.teamId === hp.teamId && x.role === "p");
    mateP.skills = { slugger: true, vsLefty: "A", stealing: "A", fade: true, heavy: true, durable: "B" };
    mateP.tendencies = { tFinesse: true, tPower: true };
    const listP = teachableSkills(hp, mateP);
    equal(listP.map((d) => d.id).sort().join(","), "durable,heavy", `投手の伝授候補が不正: ${listP.map((d) => d.id)}`);

    // 得意不一致の練習では伝授されない
    mateF.ab.contact = 30;
    mateF.ab.power = 80;
    hf.ab.contact = 60;
    for (let i = 0; i < 100; i++) {
      const r = playWeek(hf, Gf.rng, { week: OFF_WEEK, action: "batting", mode: "mates", mate: mateF });
      equal(r.taught, null, "得意不一致で伝授が起きた");
    }

    // 得意一致 + startWeek/finishWeek で覚えたら rep.taught, practiceLog.teach++, G.log に入る
    let taughtSummary = null;
    for (let i = 0; i < 400 && !taughtSummary; i++) {
      const G = newCareer("teach-run-" + i, HERO);
      const h = heroOf(G);
      h.skills = {};
      const m = Object.values(G.L.players).find((x) => !x.hero && x.teamId === h.teamId && x.role === "f");
      for (const k of CONFIG.ability.keys) m.ab[k] = 30;
      m.ab.contact = 80;
      h.ab.contact = 40;
      m.skills = { spray: true, punchout: true };
      m.tendencies = { tFreeSwing: true };
      h.life.mates[m.id] = 100; // 親密度最大で 5%
      G.week = OFF_WEEK;
      startWeek(G, { action: "batting", mode: "mates", mateId: m.id });
      const s = finishWeek(G);
      if (s.rep.taught) taughtSummary = { G, s, m };
    }
    ok(taughtSummary, "400回の試行で伝授が一度も起きなかった");
    const { G: Gt, s: st, m: mt } = taughtSummary;
    equal(st.rep.taught.skillId, "spray");
    equal(st.rep.taught.fromName, mt.name);
    ok(has(heroOf(Gt), "spray"), "主人公が伝授された特殊能力を持っていない");
    equal(heroOf(Gt).life.practiceLog.teach, 1, "practiceLog.teach が増えていない");
    ok(Gt.log.some((n) => n.type === "skill" && n.text.includes(mt.name)), "G.log に伝授が記録されていない");

    // 親密度が低いとき(2%)より高いとき(5%)のほうが確率が高い
    const rng = Rng.fromSeed("teach-rate");
    let low = 0, high = 0;
    for (let i = 0; i < 3000; i++) {
      hf.skills = {};
      hf.life.mates[mateF.id] = 0;
      if (tryTeachSkill(hf, mateF, rng)) low++;
      hf.skills = {};
      hf.life.mates[mateF.id] = 100;
      if (tryTeachSkill(hf, mateF, rng)) high++;
    }
    ok(Math.abs(low / 3000 - M.teachBase) < 0.006, `親密度0の伝授率が teachBase 前後でない: ${low / 3000}`);
    ok(Math.abs(high / 3000 - M.teachMax) < 0.008 && high > low, `親密度100の伝授率が teachMax 前後でない: ${high / 3000}`);
  },

  "ライバルと練習：ライバルも同じ能力が少し伸びる": () => {
    const G = newCareer("mates-rival", HERO);
    const hero = heroOf(G);
    const rInfo = hero.life.rivals.list.find((r) => r.kind === "title");
    const rival = G.L.players[rInfo.id];
    rival.ab.contact = 80;
    rival.pot.contact = 95;
    hero.ab.contact = 50;
    const rBefore = rival.ab.contact;
    const rep = playWeek(hero, G.rng, { week: OFF_WEEK, action: "batting", mode: "mates", mate: rival });
    ok(rep.equiv.contact > 0, "主人公が伸びていない");
    const rGain = rival.ab.contact - rBefore;
    ok(Math.abs(rGain - rep.equiv.contact * CONFIG.practice.mates.rivalGainMul) < 1e-6, `ライバルの伸びが半分でない: ${rGain} vs ${rep.equiv.contact}`);
    ok(hero.life.mates[rival.id] > 0, "ライバルの親密度が増えていない");

    // 親密度上限100で止まる
    for (let i = 0; i < 20; i++) addMateAffinity(hero, rival);
    equal(mateAffinity(hero, rival), CONFIG.practice.mates.affinityMax);
  },
};
