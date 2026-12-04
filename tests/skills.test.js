import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { createLeague } from "../src/core/league/season.js";
import { newMod, playGame } from "../src/core/league/game.js";
import { monthForLeagueDay } from "../src/core/calendar.js";
import { serialize, deserialize } from "../src/core/save.js";
import { teamPlayers } from "../src/core/league/season.js";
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
};
