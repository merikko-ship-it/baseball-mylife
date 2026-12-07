import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { createLeague } from "../src/core/league/season.js";
import { newMod, playGame } from "../src/core/league/game.js";
import { monthForLeagueDay, phaseWeek } from "../src/core/calendar.js";
import { serialize, deserialize } from "../src/core/save.js";
import { teamPlayers } from "../src/core/league/season.js";
import {
  gradeValue, grade, applyBatterSkills, applyPitcherSkills, practiceCue, injuryMul, recoveryBonus, stealAdjust,
  runningAdjust, extraBaseOutRate, sacFlyMul, doublePlayMul, advanceOnOutMul, buntAdjust, teamDefBonus, errorMul,
  pitchFatigueMul, starterBattersLimit, relieverBattersLimit, shouldHoldFifth, shouldUseCloser, isOneBatterDone,
  pickRelieverIndex, findOneBatterReliever, skillList, skillDef, forRole,
  applyAutoBattingStyle, autoTacticRates, chooseAutoTactic, conditionSwingMul, rollGameForm,
  byFeelFastballDelta, tendencyDef, tendencyList, hasTendency,
} from "../src/core/league/skills.js";
import { fastballShare, insideShare, choosePitch } from "../src/core/league/atbat.js";
import { buildLineup, pickAutoPinchHitter, pickAutoPinchRunner, pickAutoDefSub } from "../src/core/league/lineup.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { pendingTodo } from "../src/core/batch.js";
import {
  meetingPhaseId, canHoldMeeting, meetingPending, availableTendencies,
  exclusivePartner, applyMeeting,
} from "../src/core/hero/meeting.js";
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

  "spin なしの practiceCue（great / insight / atCap）で特殊能力のきっかけがたまる": () => {
    const G = newCareer("cue-nospin", HERO);
    const p = heroOf(G);
    const rng = Rng.fromSeed("cue-nospin-rng");
    equal(practiceCue(p, rng, ["power"], { great: false, insight: false, atCap: false }).length, 0);
    const evIn = practiceCue(p, rng, ["power"], { great: false, insight: true, atCap: false });
    ok(evIn.length > 0, "ひらめきできっかけがたまらない");
    const evGr = practiceCue(p, rng, ["power"], { great: true, insight: false, atCap: false });
    ok(evGr.length > 0, "大成功できっかけがたまらない");
    let capHits = 0;
    for (let i = 0; i < 60; i++) {
      if (practiceCue(p, rng, ["speed"], { great: false, insight: false, atCap: true }).length) capHits++;
    }
    ok(capHits >= 2, `atCap できっかけがたまらない ${capHits}`);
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
    // 2026-12-07：極意特能23種（heroOnly）を足して計138種。T-006 の115種はそのまま
    equal(CONFIG.skills.defs.length, 138);
    const defs = CONFIG.skills.defs.filter((d) => !d.heroOnly);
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

  "T-007：記号 A（回・点差・アウト・満塁・裏）が場面どおりに効く": () => {
    const b = bat({ walkoff: true, basesFull: true, tieBreaker: true, lastDitch: true, insurance: true });
    const mWalk = newMod();
    applyBatterSkills(mWalk, b, { bottom: true, inning: 9, lead: -1, outs: 2 });
    equal(mWalk.contact, 4 + 3); // walkoff + lastDitch
    equal(mWalk.power, 2);

    const mWalkTie = newMod();
    applyBatterSkills(mWalkTie, b, { bottom: true, inning: 10, lead: 0 });
    equal(mWalkTie.contact, 4 + 3); // walkoff + tieBreaker
    equal(mWalkTie.power, 4);

    const mWalkOffNo = newMod();
    applyBatterSkills(mWalkOffNo, bat({ walkoff: true }), { bottom: false, inning: 9, lead: 0 });
    equal(mWalkOffNo.contact, 0, "表の攻撃では walkoff は効かない");
    applyBatterSkills(mWalkOffNo, bat({ walkoff: true }), { bottom: true, inning: 9, lead: -2 });
    equal(mWalkOffNo.contact, 0, "2点負けでは walkoff は効かない");
    applyBatterSkills(mWalkOffNo, bat({ walkoff: true }), { bottom: true, inning: 9, lead: 1 });
    equal(mWalkOffNo.contact, 0, "リードでは walkoff は効かない");
    applyBatterSkills(mWalkOffNo, bat({ walkoff: true }), { bottom: true, inning: 8, lead: 0 });
    equal(mWalkOffNo.contact, 0, "8回では walkoff は効かない");

    const mFull = newMod();
    applyBatterSkills(mFull, bat({ basesFull: true }), { basesFull: true });
    equal(mFull.contact, 4); equal(mFull.power, 2);
    const mFullNo = newMod();
    applyBatterSkills(mFullNo, bat({ basesFull: true }), { basesFull: false });
    equal(mFullNo.contact, 0);

    const mTie = newMod();
    applyBatterSkills(mTie, bat({ tieBreaker: true }), { inning: 6, lead: 0 });
    equal(mTie.contact, 3); equal(mTie.power, 2);
    const mTieNo = newMod();
    applyBatterSkills(mTieNo, bat({ tieBreaker: true }), { inning: 5, lead: 0 });
    equal(mTieNo.contact, 0);

    const mLast = newMod();
    applyBatterSkills(mLast, bat({ lastDitch: true }), { outs: 2, lead: -3 });
    equal(mLast.contact, 3);
    const mLastNo = newMod();
    applyBatterSkills(mLastNo, bat({ lastDitch: true }), { outs: 1, lead: -3 });
    equal(mLastNo.contact, 0);

    const mIns = newMod();
    applyBatterSkills(mIns, bat({ insurance: true }), { inning: 7, lead: 2 });
    equal(mIns.contact, 3); equal(mIns.power, 1);
    const mInsNo = newMod();
    applyBatterSkills(mInsNo, bat({ insurance: true }), { inning: 6, lead: 2 });
    equal(mInsNo.contact, 0);
  },

  "T-007：記号 C（その試合の安打・本塁打・初対戦）が打者と投手で効く": () => {
    const b = bat({ hotStreak: true, firstLook: true, hrChain: true });
    const m1 = newMod();
    applyBatterSkills(m1, b, { gameHits: 1, gameHr: 1, firstMatchup: true });
    equal(m1.contact, 3 + 2);
    ok(m1.hrMul > 1);
    const m2 = newMod();
    applyBatterSkills(m2, b, { gameHits: 0, gameHr: 0, firstMatchup: false });
    equal(m2.contact, 0); equal(m2.hrMul, 1);

    const mp1 = newMod();
    applyPitcherSkills(mp1, pit({ hiddenArm: true }), { firstMatchup: true });
    ok(mp1.kMul > 1);
    const mp2 = newMod();
    applyPitcherSkills(mp2, pit({ hiddenArm: true }), { firstMatchup: false });
    equal(mp2.kMul, 1);
  },

  "T-007：記号 I・K・L・M・P（本拠地・月・打順・代打・ポストシーズン）が効く": () => {
    const mHome = newMod();
    applyBatterSkills(mHome, bat({ homeCrowd: true }), { home: true });
    equal(mHome.contact, 1.5); equal(mHome.power, 1);
    const mAway = newMod();
    applyBatterSkills(mAway, bat({ homeCrowd: true }), { home: false });
    equal(mAway.contact, 0);

    // K：春・夏・秋（秋はポストシーズン除外）
    const bSeason = bat({ spring: true, summer: true, autumn: true });
    const mApr = newMod(); applyBatterSkills(mApr, bSeason, { month: 4 }); equal(mApr.contact, 2);
    const mJul = newMod(); applyBatterSkills(mJul, bSeason, { month: 7 }); equal(mJul.contact, 2);
    const mSep = newMod(); applyBatterSkills(mSep, bSeason, { month: 9, postseason: false }); equal(mSep.contact, 2);
    const mOctPs = newMod(); applyBatterSkills(mOctPs, bSeason, { month: 10, postseason: true }); equal(mOctPs.contact, 0);
    const mJun = newMod(); applyBatterSkills(mJun, bSeason, { month: 6 }); equal(mJun.contact, 0);

    const pSeason = pit({ spring: true, summer: true, autumn: true, bigStage: true });
    const mpMay = newMod(); applyPitcherSkills(mpMay, pSeason, { month: 5 }); equal(mpMay.pitcher, 3);
    const mpAug = newMod(); applyPitcherSkills(mpAug, pSeason, { month: 8 }); equal(mpAug.pitcher, 3);
    const mpOct = newMod(); applyPitcherSkills(mpOct, pSeason, { month: 10, postseason: false }); equal(mpOct.pitcher, 3);
    const mpPs = newMod(); applyPitcherSkills(mpPs, pSeason, { month: 10, postseason: true }); equal(mpPs.pitcher, 4); // bigStage のみ

    ok(monthForLeagueDay(0) === 4 && monthForLeagueDay(142) === 9);

    const mLow = newMod(); applyBatterSkills(mLow, bat({ lowerOrder: true }), { order: 6 }); equal(mLow.contact, 2);
    const mTop = newMod(); applyBatterSkills(mTop, bat({ lowerOrder: true }), { order: 5 }); equal(mTop.contact, 0);

    const mPh = newMod(); applyBatterSkills(mPh, bat({ pinchHit: true }), { pinchHit: true }); equal(mPh.contact, 4); equal(mPh.power, 2);
    const mNoPh = newMod(); applyBatterSkills(mNoPh, bat({ pinchHit: true }), { pinchHit: false }); equal(mNoPh.contact, 0);

    const mPsB = newMod(); applyBatterSkills(mPsB, bat({ bigStage: true }), { postseason: true }); equal(mPsB.contact, 3); equal(mPsB.power, 2);
  },

  "T-007：記号 O（場の空気を変える）が打者と投手で効く": () => {
    // 次の打者が持っていれば、今の打者に特殊能力がなくても contact +1.5
    const nextP = bat({ presence: true });
    const mNext = newMod();
    applyBatterSkills(mNext, { role: "f", ab: { contact: 60, power: 60, speed: 60, arm: 60, fielding: 60, mental: 60 } }, { nextBatter: nextP });
    equal(mNext.contact, 1.5);
    // 自分が自分の次の打者扱いなら効かない
    const mSelf = newMod();
    applyBatterSkills(mSelf, nextP, { nextBatter: nextP });
    equal(mSelf.contact, 0);

    // 投手が持っていれば、正の得点圏能力（clutch A / showman / basesFull）を半減、マイナス（timid / clutch G）は弱めない
    const presP = pit({ presence: true });
    const mPos = newMod();
    applyBatterSkills(mPos, bat({ clutch: "A", showman: true, basesFull: true }), { risp: true, basesFull: true, pitcher: presP });
    const eC = skillDef("clutch").effect, eS = skillDef("showman").effect, eB = skillDef("basesFull").effect;
    equal(mPos.contact, (3 * eC.contact + eS.contact + eB.contact) * 0.5);
    equal(mPos.power, (3 * eC.power + eS.power + eB.power) * 0.5);

    const mNeg = newMod();
    applyBatterSkills(mNeg, bat({ clutch: "G", timid: true }), { risp: true, pitcher: presP });
    equal(mNeg.contact, -3 * eC.contact + skillDef("timid").effect.contact);
  },

  "T-007：記号 R（因縁の相手）の試合効果・架空配布・主人公習得・セーブ互換": () => {
    const b = { ...bat({ rival: true }), rivalTeam: 3 };
    const mHit = newMod(); applyBatterSkills(mHit, b, { oppTeamId: 3 });
    equal(mHit.contact, 2); equal(mHit.power, 1);
    const mMiss = newMod(); applyBatterSkills(mMiss, b, { oppTeamId: 4 });
    equal(mMiss.contact, 0);
    // rivalTeam や oppTeamId が未設定のとき undefined === undefined で誤発火しない
    const mUndef = newMod(); applyBatterSkills(mUndef, bat({ rival: true }), {});
    equal(mUndef.contact, 0);

    const c = { ...pit({ rival: true }), rivalTeam: 5 };
    const mpHit = newMod(); applyPitcherSkills(mpHit, c, { oppTeamId: 5 });
    equal(mpHit.pitcher, 3);
    const mpUndef = newMod(); applyPitcherSkills(mpUndef, pit({ rival: true }), {});
    equal(mpUndef.pitcher, 0);

    // 架空選手：rival を持つ選手は自球団以外で同じリーグの rivalTeam を持つ
    const L = createLeague(Rng.fromSeed("t007-rival-npc"));
    const rivalPlayers = Object.values(L.players).filter((p) => p.skills && p.skills.rival);
    ok(rivalPlayers.length > 0, "架空選手に rival がいない");
    for (const p of rivalPlayers) {
      ok(p.rivalTeam != null && p.rivalTeam !== p.teamId, `rivalTeam が不正: ${p.rivalTeam}`);
      equal(CONFIG.teams[p.rivalTeam].league, CONFIG.teams[p.teamId].league);
    }

    // 主人公の practiceCue で rival を覚えたときに rivalTeam が決まり、skillList の説明に出る
    const G = newCareer("t007-rival-hero", HERO);
    const h = heroOf(G);
    h.life.cues = { rival: 2 };
    // mental 練習で他の候補を持たせておくことで rival に寄せる
    for (const d of CONFIG.skills.defs) {
      if (d.id !== "rival" && d.kind === "plus" && forRole(d, "f") && d.practice.includes("mental")) h.skills[d.id] = true;
      if (d.kind === "grade" && forRole(d, "f") && d.practice.includes("mental")) h.skills[d.id] = "A";
    }
    const ev = practiceCue(h, Rng.fromSeed("t007-rival-cue"), ["mental"], { tier: "gold" });
    ok(ev.some((e) => e.id === "rival" && e.type === "learn"));
    ok(h.rivalTeam != null && h.rivalTeam !== h.teamId);
    const item = skillList(h).find((x) => x.id === "rival");
    ok(item && item.desc.includes(CONFIG.teams[h.rivalTeam].nickname));

    // 古いセーブ：rival はあるが rivalTeam がない選手を復元時に補完する
    delete h.rivalTeam;
    const restored = deserialize(serialize(G));
    const rh = heroOf(restored);
    ok(rh.rivalTeam != null && rh.rivalTeam !== rh.teamId);
  },

  "T-007：記号 U・V・W（投手ごとの失点・援護・点差とアウト）が効く": () => {
    // U：meltdown・unshaken・nearMiss
    const pU = pit({ meltdown: true, unshaken: true, nearMiss: true });
    const mAfterRun = newMod();
    applyPitcherSkills(mAfterRun, pU, { inningRuns: 2, justAllowedRun: true, runners: false, isStarter: true, gameRuns: 2, inning: 7 });
    equal(mAfterRun.pitcher, -4 + 3); // meltdown + unshaken(justAllowedRun が走者なしより優先)
    const mEmpty = newMod();
    applyPitcherSkills(mEmpty, pit({ unshaken: true }), { justAllowedRun: false, runners: false });
    equal(mEmpty.pitcher, -0.5);
    const mNear = newMod();
    applyPitcherSkills(mNear, pit({ nearMiss: true }), { isStarter: true, gameRuns: 0, inning: 7 });
    equal(mNear.pitcher, -4);
    const mNearRel = newMod();
    applyPitcherSkills(mNearRel, pit({ nearMiss: true }), { isStarter: false, gameRuns: 0, inning: 7 });
    equal(mNearRel.pitcher, 0, "先発以外は nearMiss 対象外");

    // V：味方の投手の noSupport / callSupport（打者に特殊能力がなくても効く）
    const plainB = { role: "f", ab: { contact: 60, power: 60, speed: 60, arm: 60, fielding: 60, mental: 60 } };
    const mSup = newMod(); applyBatterSkills(mSup, plainB, { teamPitcher: pit({ callSupport: true }) });
    equal(mSup.contact, 1);
    const mNoSup = newMod(); applyBatterSkills(mNoSup, plainB, { teamPitcher: pit({ noSupport: true }) });
    equal(mNoSup.contact, -1);

    // W：bigOut・noLetUp
    const mW = newMod();
    applyPitcherSkills(mW, pit({ bigOut: true, noLetUp: true }), { risp: true, outs: 2, lead: 4 });
    equal(mW.pitcher, 3 + 3);
    const mWNo = newMod();
    applyPitcherSkills(mWNo, pit({ bigOut: true, noLetUp: true }), { risp: true, outs: 1, lead: 3 });
    equal(mWNo.pitcher, 0);
  },

  "T-007：試合（playGame）で代打・ポストシーズン・月・相手球団が渡り完走する": () => {
    const L = createLeague(Rng.fromSeed("t007-game"));
    const home = teamPlayers(L, 0, "active");
    const away = teamPlayers(L, 1, "active");
    const ph = Object.values(L.players).find((p) => p.teamId === 0 && p.level === "farm" && p.role === "f");
    ph.skills = { ...(ph.skills || {}), pinchHit: true, bigStage: true, autumn: true, rival: true };
    ph.rivalTeam = 1;
    home[0].skills = { ...(home[0].skills || {}), presence: true };
    away[0].skills = { ...(away[0].skills || {}), presence: true };
    const seen = [];
    const res = playGame(
      Rng.fromSeed("t007-game-run"),
      { players: home, teamId: 0, pinch: { p: ph, chance: 1, fromInning: 1 } },
      { players: away, teamId: 1 },
      { stat: "ps", month: 10, postseason: true, hooks: { afterPA: (ctx) => seen.push(ctx.batter) } },
    );
    ok(res.innings >= 9);
    ok(seen.includes(ph), "代打が出場した");
  },

  "T-008：記号 B（併殺・進塁・打球傾向）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    // rollover / liner / popUp / grounder の併殺倍率
    close(doublePlayMul(bat({ rollover: true }), pit({})), 1.4);
    close(doublePlayMul(bat({ liner: true }), pit({})), 0.7);
    close(doublePlayMul(bat({}), pit({ popUp: true })), 0.7);
    close(doublePlayMul(bat({}), pit({ grounder: true })), 1.3);
    close(doublePlayMul(bat({ rollover: true }), pit({ grounder: true })), 1.4 * 1.3);

    // moveRunner：二塁走者がいる打席のみ hitMul ×1.02、凡打進塁 ×1.5
    const mr = bat({ moveRunner: true });
    const mOn2 = newMod(); applyBatterSkills(mOn2, mr, { onSecond: true });
    close(mOn2.hitMul, 1.02);
    const mNo2 = newMod(); applyBatterSkills(mNo2, mr, { onSecond: false });
    equal(mNo2.hitMul, 1);
    equal(advanceOnOutMul(mr), 1.5);
    equal(advanceOnOutMul(bat({})), 1);

    // liner / popUp / grounder の打席補正
    const mLin = newMod(); applyBatterSkills(mLin, bat({ liner: true }), {});
    close(mLin.hitMul, 1.015);
    const mpPop = newMod(); applyPitcherSkills(mpPop, pit({ popUp: true }), {});
    close(mpPop.hitMul, 0.98); close(mpPop.hrMul, 1.08);
    const mpGr = newMod(); applyPitcherSkills(mpGr, pit({ grounder: true }), {});
    close(mpGr.hrMul, 0.92); close(mpGr.hitMul, 1.01);
  },

  "T-008：記号 D（バント・バント封じ・投げた後の守り）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    const bSure = buntAdjust(bat({ buntSure: true }), pit({}));
    close(bSure.bunt, 0.08); equal(bSure.buntHit, 0);

    // buntMaster は buntSure と置きかわる（二重に加算しない）
    const bMaster = buntAdjust(bat({ buntSure: true, buntMaster: true }), pit({}));
    close(bMaster.bunt, 0.15); close(bMaster.buntHit, 0.04);

    // charge は一・三塁を守るときのみ、遊撃手では効かない
    const bCharge1B = buntAdjust(bat({}), pit({}), { 一塁手: bat({ charge: true }) });
    close(bCharge1B.bunt, -0.06); close(bCharge1B.buntHit, -0.03);
    const bChargeSS = buntAdjust(bat({}), pit({}), { 遊撃手: bat({ charge: true }) });
    equal(bChargeSS.bunt, 0); equal(bChargeSS.buntHit, 0);

    // pFielding：バント −0.05 と hitMul 0.99
    const pF = pit({ pFielding: true });
    const bPit = buntAdjust(bat({}), pF);
    close(bPit.bunt, -0.05);
    const mp = newMod(); applyPitcherSkills(mp, pF, {});
    close(mp.hitMul, 0.99);
  },

  "T-008：記号 E・F・G（全力疾走のケガ・コース別・二塁打割合）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    // E：allOut
    const ao = bat({ allOut: true });
    const mAo = newMod(); applyBatterSkills(mAo, ao, {});
    close(mAo.hitMul, 1.015);
    close(injuryMul(ao), 1.1);

    // F：打者（crowdPlate / pullPower / insideZone / outsideZone）
    const bF = bat({ crowdPlate: true, pullPower: true, insideZone: true, outsideZone: true });
    const mIn = newMod(); applyBatterSkills(mIn, bF, { pitchLoc: "in" });
    close(mIn.bbMul, 1.3); equal(mIn.contact, -2 + 3); close(mIn.hrMul, 1.08);
    const mOut = newMod(); applyBatterSkills(mOut, bF, { pitchLoc: "out" });
    equal(mOut.bbMul, 1); equal(mOut.contact, 3); equal(mOut.hrMul, 1);

    // F：投手（brushBack / crossAngle）
    const pF = pit({ brushBack: true, crossAngle: true });
    const mpInOppFast = newMod();
    applyPitcherSkills(mpInOppFast, pF, { pitchLoc: "in", pitchKind: "fast", sameSide: false });
    equal(mpInOppFast.pitcher, 2 + 3);
    const mpInSameFast = newMod();
    applyPitcherSkills(mpInSameFast, pF, { pitchLoc: "in", pitchKind: "fast", sameSide: true });
    equal(mpInSameFast.pitcher, 2, "同左右では crossAngle が効かない");
    const mpInOppBreak = newMod();
    applyPitcherSkills(mpInOppBreak, pF, { pitchLoc: "in", pitchKind: "break", sameSide: false });
    equal(mpInOppBreak.pitcher, 2, "変化球では crossAngle が効かない");
    const mpNoSide = newMod();
    applyPitcherSkills(mpNoSide, pit({ crossAngle: true }), { pitchLoc: "in", pitchKind: "fast" });
    equal(mpNoSide.pitcher, 0, "左右情報なしでは crossAngle が効かない");
    const mpOut = newMod();
    applyPitcherSkills(mpOut, pF, { pitchLoc: "out", pitchKind: "fast", sameSide: false });
    equal(mpOut.pitcher, 0, "外角では brushBack も crossAngle も効かない");

    // G：gapHitter
    const mGap = newMod(); applyBatterSkills(mGap, bat({ gapHitter: true }), {});
    close(mGap.doubleMul, 1.15);
  },

  "T-008：記号 H（犠飛・走塁・返球・本塁ブロック・tRunHard 入れ口）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    const hj = bat({ homeJump: true });
    close(sacFlyMul(hj), 1.3);
    equal(sacFlyMul(bat({})), 1);
    close(runningAdjust(hj, CONFIG, { fromSecondToHome: true }), 0.06);
    equal(runningAdjust(hj, CONFIG, { fromSecondToHome: false }), 0);

    // laserArm：外野のみ
    const ofLaser = { 中堅手: bat({ laserArm: true }) };
    const ifLaser = { 遊撃手: bat({ laserArm: true }) };
    close(runningAdjust(bat({}), CONFIG, { byPos: ofLaser }), -0.04);
    equal(runningAdjust(bat({}), CONFIG, { byPos: ifLaser }), 0);
    close(extraBaseOutRate(bat({}), CONFIG, { byPos: ofLaser, toHome: false }), 0.05);
    equal(extraBaseOutRate(bat({}), CONFIG, { byPos: ifLaser, toHome: false }), 0);

    // plateGuard：捕手で本塁突入時のみ
    const cGuard = { 捕手: bat({ plateGuard: true }) };
    close(extraBaseOutRate(bat({}), CONFIG, { byPos: cGuard, toHome: true }), 0.06);
    equal(extraBaseOutRate(bat({}), CONFIG, { byPos: cGuard, toHome: false }), 0);

    // tRunHard 入れ口（モック cfg.tendencies）
    const mockCfg = {
      ...CONFIG,
      tendencies: { defs: [{ id: "tRunHard", effect: { extraBase: 0.05, outRate: 0.03 } }] },
    };
    const rHard = { ...bat({}), tendencies: { tRunHard: true } };
    close(runningAdjust(rHard, mockCfg, { byPos: ofLaser }), 0.05 - 0.04);
    close(extraBaseOutRate(rHard, mockCfg, { byPos: cGuard, toHome: true }), 0.03 + 0.06);
  },

  "T-008：記号 J（チームの守備・失策・tForward / tRhythm 入れ口）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    const L = createLeague(Rng.fromSeed("t008-def"));
    const baseTeam = teamPlayers(L, 0, "active").map((p) => ({ ...p, skills: {}, tendencies: {} }));
    const baseLineup = buildLineup(baseTeam, 0);
    const ss = baseLineup.byPos["遊撃手"];
    const dh = baseLineup.byPos["指名打者"];

    // 守備位置の glove は L.def +2、DH は対象外
    ss.skills = { glove: true };
    const gloveLineup = buildLineup(baseTeam, 0);
    close(gloveLineup.def, baseLineup.def + 2);
    ss.skills = {};
    if (dh) {
      dh.skills = { glove: true };
      const dhLineup = buildLineup(baseTeam, 0);
      close(dhLineup.def, baseLineup.def);
    }

    // tForward・tRhythm 入れ口
    const mockCfg = {
      ...CONFIG,
      tendencies: {
        defs: [
          { id: "tForward", effect: { def: 1, errorMul: 1.15 } },
          { id: "tRhythm", effect: { errorMul: 0.9 } },
        ],
      },
    };
    const fFld = { ...bat({}), tendencies: { tForward: true } };
    const pRhy = { ...pit({}), tendencies: { tRhythm: true } };
    close(teamDefBonus({ 遊撃手: fFld, 指名打者: fFld }, mockCfg), 1);
    close(errorMul(fFld, mockCfg), 1.15);
    close(errorMul(bat({}), mockCfg, { pitcher: pRhy }), 0.9);
  },

  "T-008：記号 N・Q（一塁走者・二三塁走者の揺さぶり、捕手のリード・フレーミング、tNoShake 入れ口）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    const plainPit = { role: "p", throws: "R", ab: { velocity: 60, control: 60, stamina: 60, breaking: 60, mental: 60 } };

    // 投手に skills がなくても pest と捕手能力が効く
    const mPest = newMod();
    applyPitcherSkills(mPest, plainPit, { runnerOn1st: bat({ pest: true }) });
    equal(mPest.pitcher, -1.5);

    const ct = bat({ lowBlock: true, catcherLead: "A", framing: true });
    const mCat3 = newMod();
    applyPitcherSkills(mCat3, plainPit, { catcher: ct, runnerOn3rd: true });
    close(mCat3.pitcher, 1.5 + 3 * 0.8);
    close(mCat3.bbMul, 0.95); close(mCat3.kMul, 1.02);

    const mCatNo3 = newMod();
    applyPitcherSkills(mCatNo3, plainPit, { catcher: ct, runnerOn3rd: false });
    close(mCatNo3.pitcher, 3 * 0.8);

    // framingPlus は framing と置きかわる
    const ctPlus = bat({ framing: true, framingPlus: true });
    const mPlus = newMod();
    applyPitcherSkills(mPlus, plainPit, { catcher: ctPlus });
    close(mPlus.bbMul, 0.9); close(mPlus.kMul, 1.04);

    // tNoShake 入れ口：catcherLead と framing の1からの差分を1.5倍（lowBlock はそのまま）
    const mockCfg = {
      ...CONFIG,
      tendencies: { defs: [{ id: "tNoShake", effect: { catcherMul: 1.5 } }] },
    };
    const pNoShake = { ...plainPit, tendencies: { tNoShake: true } };
    const mNoShake = newMod();
    applyPitcherSkills(mNoShake, pNoShake, { catcher: ct, runnerOn3rd: true }, mockCfg);
    close(mNoShake.pitcher, 1.5 + 3 * 0.8 * 1.5);
    close(mNoShake.bbMul, 1 + (0.95 - 1) * 1.5);
    close(mNoShake.kMul, 1 + (1.02 - 1) * 1.5);

    // rushDefense：二塁または三塁走者のときのみ失策 ×1.3
    const rRush = bat({ rushDefense: true });
    close(errorMul(bat({}), CONFIG, { bases: [null, rRush, null] }), 1.3);
    close(errorMul(bat({}), CONFIG, { bases: [null, null, rRush] }), 1.3);
    equal(errorMul(bat({}), CONFIG, { bases: [rRush, null, null] }), 1);
  },

  "T-008：試合（playGame）で新特殊能力を含めて完走し得点整合性が保たれる": () => {
    const L = createLeague(Rng.fromSeed("t008-game"));
    const home = teamPlayers(L, 0, "active");
    const away = teamPlayers(L, 1, "active");
    home.filter((p) => p.role === "f").forEach((p, i) => {
      p.skills = {
        ...(p.skills || {}),
        moveRunner: true, liner: true, gapHitter: true, insideZone: true, outsideZone: true,
        homeJump: true, laserArm: true, plateGuard: true, glove: true, pest: true, rushDefense: true,
        catcherLead: "B", framing: true,
      };
      if (i % 2 === 0) p.skills.rollover = true;
    });
    away.filter((p) => p.role === "p").forEach((p) => {
      p.skills = { ...(p.skills || {}), brushBack: true, crossAngle: true, grounder: true, pFielding: true };
    });
    const res = playGame(Rng.fromSeed("t008-game-run"), { players: home, teamId: 0 }, { players: away, teamId: 1 }, { stat: "s" });
    ok(res.innings >= 9);
    equal(res.line[0].reduce((a, b) => a + b, 0), res.awayScore);
    equal(res.line[1].reduce((a, b) => a + b, 0), res.homeScore);
    let runs = 0;
    for (const p of [...home, ...away]) if (p.role === "f") runs += p.s.r;
    equal(runs, res.awayScore + res.homeScore);
  },

  "T-009：記号 S（changeLook・tFinesse・tPower・tRubberFirst・tRubberThird 入れ口）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    // changeLook：前の打者と球種が違うときだけ kMul ×1.04
    const pCh = pit({ changeLook: true });
    const mChanged = newMod();
    applyPitcherSkills(mChanged, pCh, { prevPitchName: "ストレート", pitchName: "スライダー" });
    close(mChanged.kMul, 1.04);
    const mSame = newMod();
    applyPitcherSkills(mSame, pCh, { prevPitchName: "ストレート", pitchName: "ストレート" });
    equal(mSame.kMul, 1);
    const mFirst = newMod();
    applyPitcherSkills(mFirst, pCh, { prevPitchName: null, pitchName: "スライダー" });
    equal(mFirst.kMul, 1);

    // S の作戦の傾向入れ口（モック cfg.tendencies）
    const mockCfg = {
      ...CONFIG,
      tendencies: {
        defs: [
          { id: "tFinesse", effect: { fastball: -0.1 } },
          { id: "tPower", effect: { fastball: 0.1 } },
          { id: "tRubberFirst", effect: { insideVsRight: -0.1, insideVsLeft: 0.1 } },
          { id: "tRubberThird", effect: { insideVsRight: 0.1, insideVsLeft: -0.1 } },
        ],
      },
    };
    const baseP = { ...pit({}), pitches: [{ name: "スライダー", lv: 4 }] };
    const baseFast = fastballShare(baseP, mockCfg);
    close(fastballShare({ ...baseP, tendencies: { tFinesse: true } }, mockCfg), baseFast - 0.1);
    close(fastballShare({ ...baseP, tendencies: { tPower: true } }, mockCfg), baseFast + 0.1);

    // tRubberFirst / tRubberThird：右打者・左打者・両打者で内角率が変わる
    const p1st = { ...baseP, throws: "R", tendencies: { tRubberFirst: true } };
    const p3rd = { ...baseP, throws: "R", tendencies: { tRubberThird: true } };
    close(insideShare(p1st, { bats: "R" }, mockCfg), 0.4);
    close(insideShare(p1st, { bats: "L" }, mockCfg), 0.6);
    close(insideShare(p1st, { bats: "S" }, mockCfg), 0.6, "右投手には左打席で内角 +0.1");
    close(insideShare(p3rd, { bats: "R" }, mockCfg), 0.6);
    close(insideShare(p3rd, { bats: "L" }, mockCfg), 0.4);

    // choosePitch の確率にも反映される
    const rng1 = Rng.fromSeed("t009-s-1"), rng2 = Rng.fromSeed("t009-s-2");
    let inCount1 = 0, inCount3 = 0;
    for (let i = 0; i < 400; i++) {
      if (choosePitch(rng1, p1st, mockCfg, { bats: "R" }).loc === "in") inCount1++;
      if (choosePitch(rng2, p3rd, mockCfg, { bats: "R" }).loc === "in") inCount3++;
    }
    ok(inCount1 < inCount3, `内角割合が反転していない: 1st=${inCount1}, 3rd=${inCount3}`);
  },

  "T-009：記号 T の特殊能力（longRelief・quickReady・pacing・stopper）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    // longRelief：2イニング目以降 +2・継投目安 +4
    const pLR = pit({ longRelief: true });
    const mLR = newMod(); applyPitcherSkills(mLR, pLR, { reliefMultiInning: true });
    equal(mLR.pitcher, 2);
    const mLRNo = newMod(); applyPitcherSkills(mLRNo, pLR, { reliefMultiInning: false });
    equal(mLRNo.pitcher, 0);
    equal(relieverBattersLimit(pLR), CONFIG.league.pitching.relieverBatters + 4);

    // quickReady：回途中登板の回だけ +3
    const pQR = pit({ quickReady: true });
    const mQR = newMod(); applyPitcherSkills(mQR, pQR, { midInningEntry: true });
    equal(mQR.pitcher, 3);
    const mQRNo = newMod(); applyPitcherSkills(mQRNo, pQR, { midInningEntry: false });
    equal(mQRNo.pitcher, 0);

    // pacing：走者なし -1.5・得点圏 +2・一塁のみ 0・打者目安 +2
    const pPac = pit({ pacing: true });
    const mPacEmp = newMod(); applyPitcherSkills(mPacEmp, pPac, { runners: false, risp: false });
    close(mPacEmp.pitcher, -1.5);
    const mPacRisp = newMod(); applyPitcherSkills(mPacRisp, pPac, { runners: true, risp: true });
    close(mPacRisp.pitcher, 2);
    const mPac1st = newMod(); applyPitcherSkills(mPac1st, pPac, { runners: true, risp: false });
    equal(mPac1st.pitcher, 0);
    equal(starterBattersLimit(pPac), starterBattersLimit(pit({})) + 2);
    equal(relieverBattersLimit(pPac), CONFIG.league.pitching.relieverBatters + 2);

    // stopper：走者あり登板の最初の打者 +4
    const pSt = pit({ stopper: true });
    const mSt = newMod(); applyPitcherSkills(mSt, pSt, { firstBatterWithRunners: true });
    equal(mSt.pitcher, 4);
    const mStNo = newMod(); applyPitcherSkills(mStNo, pSt, { firstBatterWithRunners: false });
    equal(mStNo.pitcher, 0);
  },

  "T-009：記号 T の作戦の傾向入れ口11種（継投・抑え・疲労）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    const mockCfg = {
      ...CONFIG,
      tendencies: {
        defs: [
          { id: "tMopUp", effect: { score: 25 } },
          { id: "tCloseGame", effect: { score: 20, maxDiff: 2 } },
          { id: "tLongLeash", effect: { starterBatters: 3 } },
          { id: "tSetupAce", effect: { score: 25, inning: 8 } },
          { id: "tWinHunger", effect: { inning: 5 } },
          { id: "tCloserRole", effect: { closerBonus: 15 } },
          { id: "tLeadRole", effect: { score: 20 } },
          { id: "tGoDistance", effect: { fromInning: 9 } },
          { id: "tOneBatter", effect: { fromInning: 7, maxBatters: 1, score: 30, offPenalty: -20 } },
          { id: "tSaveHunt", effect: { minLead: 0, maxLead: 3, noLeadFrom: 4, midInning: true } },
          { id: "tSaveEnergy", effect: { starterBatters: -2, pitchFatigue: 0.9 } },
        ],
      },
    };
    const baseLim = starterBattersLimit(pit({}), mockCfg);
    equal(starterBattersLimit({ ...pit({}), tendencies: { tLongLeash: true } }, mockCfg), baseLim + 3);
    equal(starterBattersLimit({ ...pit({}), tendencies: { tSaveEnergy: true } }, mockCfg), baseLim - 2);
    close(pitchFatigueMul({ ...pit({}), tendencies: { tSaveEnergy: true } }, mockCfg), 0.9);

    // tWinHunger
    const pWin = { ...pit({}), tendencies: { tWinHunger: true } };
    equal(shouldHoldFifth(pWin, 5, 1, mockCfg), true);
    equal(shouldHoldFifth(pWin, 5, 0, mockCfg), false);
    equal(shouldHoldFifth(pWin, 6, 1, mockCfg), false);

    // tCloserRole：能力がやや低い投手でも抑えに選ばれる
    const L = createLeague(Rng.fromSeed("t009-closer-role"));
    const roster = teamPlayers(L, 0, "active").map((p) => ({ ...p, skills: {}, tendencies: {} }));
    const baseL = buildLineup(roster, 0, mockCfg);
    const secondReliever = baseL.relievers[0];
    secondReliever.tendencies = { tCloserRole: true };
    // 抑えとの能力差が15未満になるよう調整して確認
    secondReliever.ab = { ...baseL.closer.ab, velocity: Math.max(20, baseL.closer.ab.velocity - 3) };
    const roleL = buildLineup(roster, 0, mockCfg);
    equal(roleL.closer, secondReliever);

    // tGoDistance & tSaveHunt
    const spGo = { ...pit({}), tendencies: { tGoDistance: true } };
    const clHunt = { ...pit({}), tendencies: { tSaveHunt: true } };
    const fakeF = (cur, cl) => ({ starter: cur, cur, closerUsed: false, bf: 20, ra: 1, L: { closer: cl } });
    equal(shouldUseCloser(fakeF(spGo, pit({})), 9, 2, true, mockCfg), false, "tGoDistance は目安未満で続投");
    equal(shouldUseCloser({ ...fakeF(spGo, pit({})), bf: 40 }, 9, 2, true, mockCfg), true);
    equal(shouldUseCloser(fakeF(pit({}), clHunt), 9, 0, true, mockCfg), true, "tSaveHunt は同点9回でも登板");
    equal(shouldUseCloser(fakeF(pit({}), clHunt), 9, 2, false, mockCfg), true, "tSaveHunt は9回途中セーブ機会でも登板");
    equal(shouldUseCloser(fakeF(pit({}), clHunt), 9, 4, true, mockCfg), false, "tSaveHunt は4点差以上では登板しない");

    // pickRelieverIndex：場面別の優先
    const pPlain = { ...pit({}), id: "plain" };
    const pMop = { ...pit({}), id: "mop", tendencies: { tMopUp: true } };
    const pClose = { ...pit({}), id: "close", tendencies: { tCloseGame: true } };
    const pSetup = { ...pit({}), id: "setup", tendencies: { tSetupAce: true } };
    const pLead = { ...pit({}), id: "lead", tendencies: { tLeadRole: true } };
    const pOne = { ...pit({}), id: "one", tendencies: { tOneBatter: true } };
    const pen = [pPlain, pMop, pClose, pSetup, pLead, pOne];
    equal(pen[pickRelieverIndex(pen, { inning: 6, lead: -4, batterLefty: false }, mockCfg)], pMop);
    equal(pen[pickRelieverIndex(pen, { inning: 7, lead: 0, batterLefty: false }, mockCfg)], pClose);
    equal(pen[pickRelieverIndex(pen, { inning: 8, lead: 5, batterLefty: false }, mockCfg)], pSetup);
    equal(pen[pickRelieverIndex(pen, { inning: 6, lead: 4, batterLefty: false }, mockCfg)], pLead);
    equal(pen[pickRelieverIndex(pen, { inning: 7, lead: 4, batterLefty: true }, mockCfg)], pOne);

    // tOneBatter：ワンポイント投入と1人投げ終わり交代
    equal(isOneBatterDone(pOne, 1, mockCfg), true);
    equal(isOneBatterDone(pOne, 0, mockCfg), false);
    equal(findOneBatterReliever(pen, pPlain, { inning: 7, batterLefty: true, runners: true, isStarter: true }, mockCfg), 5);
    equal(findOneBatterReliever(pen, pPlain, { inning: 7, batterLefty: true, runners: false, isStarter: true }, mockCfg), -1, "走者なしの先発は交代させない");
    equal(findOneBatterReliever(pen, pOne, { inning: 7, batterLefty: true, runners: true, isStarter: false }, mockCfg), -1);
  },

  "T-009：試合（playGame）で記号 S・T の特殊能力と傾向入れ口を含めて完走する": () => {
    const L = createLeague(Rng.fromSeed("t009-game"));
    const home = teamPlayers(L, 0, "active").map((p) => ({ ...p }));
    const away = teamPlayers(L, 1, "active").map((p) => ({ ...p }));
    home.filter((p) => p.role === "p").forEach((p, i) => {
      p.skills = { ...(p.skills || {}), changeLook: true, longRelief: true, quickReady: true, pacing: true, stopper: true };
      if (i === 1) p.tendencies = { tCloserRole: true, tSaveHunt: true };
      if (i === 2) p.tendencies = { tOneBatter: true, tRubberFirst: true };
      if (i === 3) p.tendencies = { tMopUp: true, tFinesse: true };
    });
    away.filter((p) => p.role === "p").forEach((p, i) => {
      p.skills = { ...(p.skills || {}), changeLook: true, longRelief: true, quickReady: true, stopper: true };
      if (i === 0) p.tendencies = { tLongLeash: true, tWinHunger: true, tGoDistance: true, tPower: true };
    });
    const mockCfg = {
      ...CONFIG,
      tendencies: {
        defs: [
          { id: "tFinesse", effect: { fastball: -0.1 } },
          { id: "tPower", effect: { fastball: 0.1 } },
          { id: "tRubberFirst", effect: { insideVsRight: -0.1, insideVsLeft: 0.1 } },
          { id: "tMopUp", effect: { score: 25 } },
          { id: "tLongLeash", effect: { starterBatters: 3 } },
          { id: "tWinHunger", effect: { inning: 5 } },
          { id: "tCloserRole", effect: { closerBonus: 15 } },
          { id: "tGoDistance", effect: { fromInning: 9 } },
          { id: "tOneBatter", effect: { fromInning: 7, maxBatters: 1, score: 30, offPenalty: -20 } },
          { id: "tSaveHunt", effect: { minLead: 0, maxLead: 3, noLeadFrom: 4, midInning: true } },
        ],
      },
    };
    const res1 = playGame(Rng.fromSeed("t009-game-1"), { players: home, teamId: 0 }, { players: away, teamId: 1 }, { stat: "s" });
    const res2 = playGame(Rng.fromSeed("t009-game-2"), { players: home, teamId: 0 }, { players: away, teamId: 1 }, { stat: "s" }, mockCfg);
    for (const res of [res1, res2]) {
      ok(res.innings >= 9);
      equal(res.line[0].reduce((a, b) => a + b, 0), res.awayScore);
      equal(res.line[1].reduce((a, b) => a + b, 0), res.homeScore);
    }
  },

  "T-010：作戦の傾向32種の登録・架空選手への付与（矛盾なし）・主人公は初期空": () => {
    const defs = CONFIG.tendencies.defs;
    equal(defs.length, 32);
    equal(new Set(defs.map((d) => d.id)).size, 32, "作戦の傾向 id が重複");
    for (const d of defs) {
      ok(d.id.startsWith("t") && d.name && d.desc && d.effect && typeof d.npc === "number", `定義不足 ${d.id}`);
    }
    const L = createLeague(Rng.fromSeed("t010-npc"));
    const ps = Object.values(L.players);
    const f = ps.filter((p) => p.role === "f");
    const pit = ps.filter((p) => p.role === "p");
    ok(f.some((p) => p.tendencies && Object.keys(p.tendencies).length > 0), "架空野手が作戦の傾向を持たない");
    ok(pit.some((p) => p.tendencies && Object.keys(p.tendencies).length > 0), "架空投手が作戦の傾向を持たない");
    for (const p of ps) {
      for (const [k, v] of Object.entries(p.tendencies || {})) {
        equal(v, true);
        const d = tendencyDef(k);
        ok(d && forRole(d, p.role), `${p.role} に不適切な傾向 ${k}`);
      }
      for (const [a, b] of CONFIG.tendencies.exclusive) {
        ok(!(hasTendency(p, a) && hasTendency(p, b)), `矛盾する傾向を同時に所持: ${a} / ${b}`);
      }
    }
    const G = newCareer("t010-hero", HERO);
    equal(tendencyList(heroOf(G)).length, 0, "主人公は入団時にランダム傾向を持たない");
  },

  "T-010：盗塁系の作戦の傾向（tGreenLight・tSafeRun・tWaitOut）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    const rGreen = { ...bat({}), tendencies: { tGreenLight: true } };
    const rSafe = { ...bat({}), tendencies: { tSafeRun: true } };
    const bWait = { ...bat({}), tendencies: { tWaitOut: true } };
    close(stealAdjust(rGreen).attemptMul, 1.5);
    equal(stealAdjust(rGreen).success, 0);
    close(stealAdjust(rSafe).attemptMul, 0.6);
    close(stealAdjust(rSafe).success, 0.04);
    close(stealAdjust(bat({}), CONFIG, null, bWait).attemptMul, 1.2);
  },

  "T-010：記号 X（自動の打ち方・自動の作戦、および指示モードで上書きしないこと）が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    const D = CONFIG.league.direct;

    const mFree = newMod();
    applyAutoBattingStyle(mFree, { ...bat({}), tendencies: { tFreeSwing: true } });
    close(mFree.kMul, 1 + (D.aggressive.kMul - 1) * 0.5);
    close(mFree.bbMul, 1 + (D.aggressive.bbMul - 1) * 0.5);

    const mWait = newMod();
    applyAutoBattingStyle(mWait, { ...bat({}), tendencies: { tWaitOut: true } });
    close(mWait.kMul, 1 + (D.patient.kMul - 1) * 0.5);
    close(mWait.bbMul, 1 + (D.patient.bbMul - 1) * 0.5);

    const mFull = newMod();
    applyAutoBattingStyle(mFull, { ...bat({}), tendencies: { tFullSwing: true } });
    equal(mFull.power, 3); equal(mFull.contact, -3);

    const mShort = newMod();
    applyAutoBattingStyle(mShort, { ...bat({}), tendencies: { tShortSwing: true } });
    equal(mShort.contact, 3); equal(mShort.power, -3);

    const sit = { bases: [{ ...bat({}), ab: { ...bat({}).ab, speed: 72 } }, null, null], outs: 0, inning: 7, lead: 0 };
    const rPlain = autoTacticRates(bat({}), sit);
    const rConn = autoTacticRates({ ...bat({}), tendencies: { tConnector: true } }, sit);
    const rFree = autoTacticRates({ ...bat({}), tendencies: { tFreeSwing: true } }, sit);
    const rFull = autoTacticRates({ ...bat({}), tendencies: { tFullSwing: true } }, sit);
    const rShort = autoTacticRates({ ...bat({}), tendencies: { tShortSwing: true } }, sit);
    close(rConn.bunt, rPlain.bunt * 1.5);
    close(rFree.bunt, rPlain.bunt * 0.5);
    close(rFull.bunt, rPlain.bunt * 0.5);
    close(rFree.hitAndRun, rPlain.hitAndRun * 1.5);
    close(rShort.hitAndRun, rPlain.hitAndRun * 1.3);

    const rng = Rng.fromSeed("t010-tac");
    const counts = { bunt: 0, hitAndRun: 0 };
    for (let i = 0; i < 400; i++) {
      const t1 = chooseAutoTactic(rng, { ...bat({}), tendencies: { tConnector: true } }, sit);
      if (t1 === "bunt") counts.bunt++;
      const t2 = chooseAutoTactic(rng, { ...bat({}), tendencies: { tFreeSwing: true } }, sit);
      if (t2 === "hitAndRun") counts.hitAndRun++;
    }
    ok(counts.bunt > 30 && counts.hitAndRun > 15, `自動作戦回数 bunt=${counts.bunt}, hitAndRun=${counts.hitAndRun}`);

    // 手動打撃指示（input あり）では自動の打ち方が掛からない
    const L = createLeague(Rng.fromSeed("t010-manual"));
    const home = teamPlayers(L, 0, "active").map((p) => ({ ...p, skills: {}, tendencies: {} }));
    const away = teamPlayers(L, 1, "active").map((p) => ({ ...p, skills: {}, tendencies: {} }));
    const targetBatter = home.find((p) => p.role === "f");
    targetBatter.hero = true;
    targetBatter.tendencies = { tFullSwing: true };
    let sawManualMod = false;
    playGame(Rng.fromSeed("t010-manual-run"), { players: home, teamId: 0 }, { players: away, teamId: 1 }, {
      stat: null,
      hooks: {
        beforePA(ctx) {
          if (ctx.batter === targetBatter) ctx.input = { pitch: null, loc: null, style: null, tactic: null };
        },
        afterPA(ctx) {
          if (ctx.batter === targetBatter && ctx.mod) {
            equal(ctx.mod.power, 0, "手動打撃指示の打席に tFullSwing が入らない");
            equal(ctx.mod.contact, 0);
            sawManualMod = true;
          }
        },
      },
    });
    ok(sawManualMod);
  },

  "T-010：記号 Y（tBenchBat・tLateLegs・tLateGlove と主人公保護）が効く": () => {
    // tBenchBat：先発評価 ×0.95 で僅差なら控えへ、代打では ×1.3 で優先
    const baseStarter = { ...bat({}), id: "st", pos: "一塁手", ab: { contact: 68, power: 68, speed: 60, arm: 60, fielding: 60, mental: 60 } };
    const benchBat = { ...bat({}), id: "bb", pos: "一塁手", ab: { contact: 69, power: 69, speed: 60, arm: 60, fielding: 60, mental: 60 }, tendencies: { tBenchBat: true } };
    const mkPos = (id, pos) => ({ ...bat({}), id, pos, ab: { contact: 76, power: 76, speed: 70, arm: 70, fielding: 76, mental: 70 } });
    const team = [
      mkPos("c", "捕手"), mkPos("1b", "一塁手"), mkPos("2b", "二塁手"), mkPos("3b", "三塁手"),
      mkPos("ss", "遊撃手"), mkPos("lf", "左翼手"), mkPos("cf", "中堅手"), mkPos("rf", "右翼手"),
      baseStarter, benchBat,
      ...Array.from({ length: 8 }, (_, i) => ({ ...pit({}), id: `p${i}` })),
    ];
    const lu = buildLineup(team, 0);
    ok(lu.bench.includes(benchBat), "tBenchBat 持ちは僅差ならベンチ（代打待機）に回りやすい");

    const weakSlot = { p: { ...bat({}), ab: { contact: 50, power: 50, speed: 50, arm: 50, fielding: 50, mental: 50 } }, pos: "二塁手" };
    const plainPinch = { ...bat({}), ab: { contact: 68, power: 68, speed: 60, arm: 60, fielding: 60, mental: 60 } };
    equal(pickAutoPinchHitter([plainPinch, benchBat], weakSlot, { inning: 8, lead: -1 }), benchBat);
    equal(pickAutoPinchHitter([plainPinch, benchBat], { ...weakSlot, p: { ...weakSlot.p, hero: true } }, { inning: 8, lead: -1 }), null, "主人公には代打を出さない");

    // tLateLegs：終盤接戦の代走優先
    const slowRunner = { ...bat({}), ab: { contact: 60, power: 60, speed: 45, arm: 60, fielding: 60, mental: 60 } };
    const fastPlain = { ...bat({}), ab: { contact: 60, power: 60, speed: 78, arm: 60, fielding: 60, mental: 60 } };
    const lateLegs = { ...bat({}), ab: { contact: 60, power: 60, speed: 72, arm: 60, fielding: 60, mental: 60 }, tendencies: { tLateLegs: true } };
    equal(pickAutoPinchRunner([fastPlain, lateLegs], slowRunner, weakSlot, { inning: 8, lead: 0 }), lateLegs);

    // tLateGlove：8回以降リード時の守備固め優先（ビハインドでは出さない）
    const weakDef = { p: { ...bat({}), pos: "遊撃手", ab: { contact: 70, power: 70, speed: 60, arm: 50, fielding: 45, mental: 60 } }, pos: "遊撃手" };
    const defPlain = { ...bat({}), pos: "遊撃手", ab: { contact: 55, power: 50, speed: 60, arm: 75, fielding: 75, mental: 60 } };
    const defTend = { ...bat({}), pos: "遊撃手", ab: { contact: 55, power: 50, speed: 60, arm: 72, fielding: 72, mental: 60 }, tendencies: { tLateGlove: true } };
    const ds = pickAutoDefSub([defPlain, defTend], [weakDef], { inning: 8, lead: 2 });
    ok(ds && ds.sub === defTend);
    equal(pickAutoDefSub([defPlain, defTend], [weakDef], { inning: 8, lead: -1 }), null);
  },

  "T-010：記号 Z（tStreaky・tSteady・tByFeel）と本番 CONFIG での T-008/T-009 傾向が効く": () => {
    const close = (a, b, msg) => ok(Math.abs(a - b) < 1e-9, msg || `${a} ≠ ${b}`);
    close(conditionSwingMul({ ...bat({}), tendencies: { tStreaky: true } }), 1.5);
    close(conditionSwingMul({ ...bat({}), tendencies: { tSteady: true } }), 0.6);

    // 主人公の週の調子変動頻度：tStreaky > 通常 > tSteady
    const countCondChanges = (td) => {
      const G = newCareer("t010-cond", HERO);
      const p = heroOf(G);
      p.tendencies = td;
      let changes = 0;
      for (let i = 0; i < 60; i++) {
        const prev = p.life.condition;
        advanceWeek(G, { action: "rest" });
        if (p.life.condition !== prev) changes++;
      }
      return changes;
    };
    const chSteady = countCondChanges({ tSteady: true });
    const chNormal = countCondChanges({});
    const chStreaky = countCondChanges({ tStreaky: true });
    ok(chSteady <= chNormal && chNormal <= chStreaky && chSteady < chStreaky, `調子変化回数 steady=${chSteady}, normal=${chNormal}, streaky=${chStreaky}`);

    // 架空選手の試合ごと調子補正（hero は 0）
    equal(rollGameForm(Rng.fromSeed("h"), { ...bat({}), hero: true, tendencies: { tStreaky: true } }), 0);
    const sampleSd = (td) => {
      const rng = Rng.fromSeed("t010-gf");
      const p = { ...bat({}), tendencies: td };
      let s2 = 0;
      const N = 400;
      for (let i = 0; i < N; i++) { const v = rollGameForm(rng, p); s2 += v * v; }
      return Math.sqrt(s2 / N);
    };
    const sdSteady = sampleSd({ tSteady: true });
    const sdNormal = sampleSd({});
    const sdStreaky = sampleSd({ tStreaky: true });
    ok(sdSteady < sdNormal && sdNormal < sdStreaky, `試合調子 SD steady=${sdSteady.toFixed(2)}, normal=${sdNormal.toFixed(2)}, streaky=${sdStreaky.toFixed(2)}`);

    // tByFeel：好調で +0.08・不調で -0.08・普通で 0
    const pFeel = { ...pit({}), pitches: [{ name: "スライダー", lv: 4 }], tendencies: { tByFeel: true } };
    const baseFast = fastballShare(pFeel);
    close(byFeelFastballDelta(pFeel, 2), 0.08);
    close(byFeelFastballDelta(pFeel, -2), -0.08);
    equal(byFeelFastballDelta(pFeel, 0), 0);
    close(fastballShare(pFeel, CONFIG, { form: 2 }), baseFast + 0.08);
    close(fastballShare(pFeel, CONFIG, { form: -2 }), baseFast - 0.08);

    // 本番 CONFIG で T-008・T-009 の傾向がそのまま効く
    close(runningAdjust({ ...bat({}), tendencies: { tRunHard: true } }), 0.05);
    close(teamDefBonus({ 遊撃手: { ...bat({}), tendencies: { tForward: true } } }), 1);
    close(errorMul(bat({}), CONFIG, { pitcher: { ...pit({}), tendencies: { tRhythm: true } } }), 0.9);
    const mNoShake = newMod();
    applyPitcherSkills(mNoShake, { ...pit({}), tendencies: { tNoShake: true } }, { catcher: bat({ catcherLead: "A" }) });
    close(mNoShake.pitcher, 3 * 0.8 * 1.5);
    close(insideShare({ ...pit({}), throws: "R", tendencies: { tRubberFirst: true } }, { bats: "R" }), 0.4);
  },

  "T-010：実戦（playGame）で作戦の傾向を含めて完走し打席・得点整合性が保たれる": () => {
    const L = createLeague(Rng.fromSeed("t010-game"));
    const home = teamPlayers(L, 0, "active");
    const away = teamPlayers(L, 1, "active");
    for (let i = 0; i < 6; i++) {
      const res = playGame(Rng.fromSeed(`t010-g-${i}`), { players: home, teamId: 0, rot: i }, { players: away, teamId: 1, rot: i }, { stat: "s" });
      ok(res.innings >= 9);
      equal(res.line[0].reduce((a, b) => a + b, 0), res.awayScore);
      equal(res.line[1].reduce((a, b) => a + b, 0), res.homeScore);
    }
    let runs = 0;
    for (const p of [...home, ...away]) {
      if (p.role === "f") {
        runs += p.s.r;
        equal(p.s.pa, p.s.ab + p.s.bb + (p.s.sac || 0));
      }
    }
    ok(runs >= 0);
  },

  "T-011：監督との面談で野手・投手が作戦の傾向を選べ、変更・解除と入力検証が動く": () => {
    const throwsErr = (fn, msg) => {
      let failed = false;
      try { fn(); } catch { failed = true; }
      ok(failed, msg);
    };

    // 野手の時期判定と候補
    const G = newCareer("t011-bat", HERO);
    const p = heroOf(G);
    equal(meetingPhaseId(G), "selfTraining");
    ok(!canHoldMeeting(G), "自主トレ中は面談できない");
    ok(!meetingPending(G), "自主トレ中は未完了にならない");
    throwsErr(() => applyMeeting(G, ["tFreeSwing"]), "時期外でもエラーにならない");

    // 春季キャンプ
    G.week = phaseWeek("springCamp", 0);
    equal(meetingPhaseId(G), "springCamp");
    ok(canHoldMeeting(G), "春季キャンプ中は面談できる");
    ok(meetingPending(G), "春季キャンプ中は未完了になる");
    equal(pendingTodo(G), "監督との面談");
    const batOpts = availableTendencies(p);
    equal(batOpts.length, 14);
    ok(batOpts.every((d) => !d.role || d.role === "both"));

    // 選択して反映（skillList には混ざらない）
    const r1 = applyMeeting(G, ["tFreeSwing", "tGreenLight"]);
    equal(r1.picked.length, 2);
    ok(r1.changed);
    equal(tendencyList(p).map((x) => x.id).join(","), "tFreeSwing,tGreenLight");
    ok(skillList(p).every((s) => !s.id.startsWith("t")), "特殊能力一覧に作戦の傾向が混ざった");
    ok(!meetingPending(G), "面談後は未完了が消える");
    ok(G.log.some((n) => n.type === "meeting" && n.text.includes("早打ち")));

    // 上限超過・別役割・排他対の検証
    throwsErr(() => applyMeeting(G, ["tFreeSwing", "tFullSwing", "tGreenLight", "tConnector"]), "上限4つが通った");
    throwsErr(() => applyMeeting(G, ["tPower"]), "野手が投手用を選べた");
    throwsErr(() => applyMeeting(G, ["tFreeSwing", "tWaitOut"]), "排他対の同時選択が通った");
    equal(exclusivePartner("tFreeSwing"), "tWaitOut");
    equal(exclusivePartner("tFinesse"), "tPower");

    // オールスター・オフでも変更と解除ができる
    G.week = phaseWeek("allStar", 0);
    equal(meetingPhaseId(G), "allStar");
    ok(canHoldMeeting(G) && !meetingPending(G));
    const r2 = applyMeeting(G, ["tWaitOut"]);
    ok(r2.changed);
    equal(tendencyList(p).map((x) => x.id).join(","), "tWaitOut");

    G.week = phaseWeek("offseason", 0);
    equal(meetingPhaseId(G), "offseason");
    ok(canHoldMeeting(G) && !meetingPending(G));
    const r3 = applyMeeting(G, []);
    ok(r3.changed);
    equal(tendencyList(p).length, 0);

    // 投手の候補と選択
    const Gp = newCareer("t011-pit", { role: "p", name: "試験 投手", hand: "右投右打", type: "fastball", draftClass: "col1" });
    const pp = heroOf(Gp);
    const pitOpts = availableTendencies(pp);
    equal(pitOpts.length, 20);
    ok(pitOpts.every((d) => d.role === "p" || d.role === "both"));
    Gp.week = phaseWeek("springCamp", 0);
    applyMeeting(Gp, ["tPower", "tLongLeash", "tSteady"]);
    equal(tendencyList(pp).map((x) => x.id).join(","), "tSteady,tPower,tLongLeash");
    throwsErr(() => applyMeeting(Gp, ["tFreeSwing"]), "投手が野手用を選べた");
    throwsErr(() => applyMeeting(Gp, ["tFinesse", "tPower"]), "投手の排他対が通った");
  },

  "T-011：作戦の傾向はセーブ・復元でき、古いセーブ（tendencies 欄なし）も補われる": () => {
    const G = newCareer("t011-save", HERO);
    G.week = phaseWeek("springCamp", 0);
    applyMeeting(G, ["tShortSwing", "tSafeRun"]);
    const restored = deserialize(serialize(G));
    const rp = heroOf(restored);
    equal(tendencyList(rp).map((x) => x.id).join(","), "tSafeRun,tShortSwing");
    ok(!meetingPending(restored));

    // 古いセーブ（tendencies・meetingDone なし）を復元しても補われる
    const legacy = JSON.parse(serialize(G));
    delete legacy.L.players[legacy.heroId].tendencies;
    delete legacy.L.players[legacy.heroId].life.meetingDone;
    const migrated = deserialize(JSON.stringify(legacy));
    const mp = heroOf(migrated);
    equal(typeof mp.tendencies, "object");
    equal(tendencyList(mp).length, 0);
    ok(meetingPending(migrated));
  },
};
