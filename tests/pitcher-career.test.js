import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { newCareer, heroOf, advanceWeek, pitchMode, startWeek, finishWeek } from "../src/core/career.js";
import { createLeague, playFullSeason } from "../src/core/league/season.js";
import { statusLabel, decidePitchRole, reviewStatus, blankPitchLine, recordWeek } from "../src/core/hero/trust.js";
import { openContract, setRoleWish, contractStartWeek } from "../src/core/hero/contract.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { ok, equal } from "./assert.js";

const HERO = { role: "p", name: "試験 投手", hand: "右投右打", type: "stamina", draftClass: "corpHigh" };
const perf = () => ({ active: blankPitchLine(), farm: blankPitchLine(), ex: blankPitchLine(), post: blankPitchLine(), allStar: blankPitchLine() });

export const tests = {
  "登板の決まり方：先発は6試合あけ、中継ぎは3連投しない。疲れすぎなら休み": () => {
    const G = newCareer("mode", HERO);
    const p = heroOf(G);
    Object.assign(p.life, { status: "starter", pitchRole: "sp", fatigue: 20, lastStart: 10, pitchLog: [10] });
    equal(pitchMode(p, 13, "active"), "out");
    equal(pitchMode(p, 16, "active"), "start");
    p.life.pitchRole = "rp";
    p.life.pitchLog = [14, 15];
    equal(pitchMode(p, 16, "active"), "out", "3連投");
    p.life.pitchLog = [13, 15];
    equal(pitchMode(p, 16, "active"), "setup");
    p.life.status = "core";
    equal(pitchMode(p, 16, "active"), "closer");
    p.life.status = "bench"; p.life.trust = 30;
    equal(pitchMode(p, 16, "active"), "mopup");
    p.life.trust = 70;
    equal(pitchMode(p, 16, "active"), "middle");
    p.life.fatigue = CONFIG.heroPitch.tiredSkip;
    equal(pitchMode(p, 16, "active"), "out", "疲れすぎ");
  },

  "立場の呼び名：中継ぎ（敗戦処理）・先発ローテ／勝ちパターン・エース／守護神": () => {
    const G = newCareer("label", HERO);
    const p = heroOf(G);
    const at = (status, role, trust) => { Object.assign(p.life, { status, pitchRole: role, trust }); return statusLabel(p); };
    equal(at("farm", "sp", 50), "二軍");
    equal(at("bench", "sp", 30), "敗戦処理");
    equal(at("bench", "sp", 60), "中継ぎ");
    equal(at("starter", "sp", 60), "先発ローテ");
    equal(at("starter", "rp", 60), "勝ちパターン");
    equal(at("core", "sp", 90), "エース");
    equal(at("core", "rp", 90), "守護神");
  },

  "1シーズン：投手の主人公は登板し、先発の間は6試合以上あき、3連投はしない": () => {
    const G = newCareer("season", HERO);
    const p = heroOf(G);
    const starts = [], apps = [];
    let pitchedFatigue = false;
    const simWeeks = phaseWeek("fallCamp", 0);
    for (let w = 0; w < simWeeks; w++) {
      startWeek(G, { action: p.life.injury || p.life.fatigue > 55 ? "rest" : "roadwork" });
      const s = finishWeek(G);
      const l = s.perf.active;
      if (l.g && s.rep.pitchFatigue > 0) pitchedFatigue = true;
      if (l.gs) starts.push(p.life.lastStart);
    }
    const log = p.life.pitchLog;
    ok(p.s.g > 0 && p.s.out > 0, `一軍で投げていない ${p.s.g}`);
    ok(pitchedFatigue, "登板で疲れない");
    for (let i = 1; i < starts.length; i++) ok(starts[i] - starts[i - 1] >= CONFIG.heroPitch.startGap || starts[i] === starts[i - 1], `先発の間隔 ${starts[i - 1]}→${starts[i]}`);
    for (let i = 2; i < log.length; i++) ok(!(log[i] - log[i - 2] === 2), "3連投した");
    equal(p.s.gs >= 0 && p.s.w + p.s.l <= p.s.g, true);
  },

  "見直し：二軍で好投すると一軍へ、ローテの力があれば先発ローテ、打ち込まれ続けると降格": () => {
    const G = newCareer("review", HERO);
    const p = heroOf(G), L = G.L;
    const info = weekInfo(15);
    // 二軍で好投（3週分）
    p.life.trust = 50; p.life.status = "farm"; p.level = "farm";
    for (let i = 0; i < 3; i++) { const pf = perf(); Object.assign(pf.farm, { g: 1, gs: 1, out: 21, r: 1, er: 1 }); recordWeek(p, L, 12 + i, pf); }
    let r = reviewStatus(L, p, { week: 15, info, perf: perf(), inSeason: true });
    equal(r && r.to, "bench", "一軍に上がらない");
    equal(p.level, "active");
    // 力があれば先発ローテ（スタミナが高いので先発）
    for (const k of Object.keys(p.ab)) p.ab[k] = 90;
    p.life.trust = 70;
    r = reviewStatus(L, p, { week: 16, info, perf: perf(), inSeason: true });
    equal(r && r.to, "starter"); equal(p.life.pitchRole, "sp"); equal(statusLabel(p), "先発ローテ");
    // 2週続けて打ち込まれる
    for (let i = 0; i < 2; i++) {
      const pf = perf(); Object.assign(pf.active, { g: 1, gs: 1, out: 12, r: 8, er: 8 });
      r = reviewStatus(L, p, { week: 17 + i, info, perf: pf, inSeason: true });
    }
    equal(r && r.to, "bench", "打ち込まれてもローテのまま");
  },

  "契約更改で中継ぎを希望すると、信頼度が高ければ翌年は中継ぎ": () => {
    const G = newCareer("wish", HERO);
    const p = heroOf(G);
    p.ab.stamina = 80;
    p.life.trust = 40;
    equal(decidePitchRole(p), "sp");
    while (G.week < contractStartWeek()) advanceWeek(G, { action: "rest" });
    if (!p.life.contract) openContract(G);
    setRoleWish(G, "rp");
    p.life.trust = 40;
    equal(decidePitchRole(p), "sp", "信頼度が低いのに希望が通る");
    p.life.trust = 80;
    while (G.week !== 0) advanceWeek(G, { action: "rest" });
    equal(p.life.pitchRole, "rp");
    let threw = false;
    try { setRoleWish(newCareer("f", { name: "野手 一郎", pos: "捕手", hand: "右投右打", type: "contact", draftClass: "hs1" }), "sp"); } catch { threw = true; }
    ok(threw, "野手が希望を出せる");
  },

  "ホールドとセーブ失敗がリーグの成績に記録される": () => {
    const rng = Rng.fromSeed("hold");
    const L = createLeague(rng);
    playFullSeason(L, rng, { farm: false });
    const ps = Object.values(L.players).filter((p) => p.role === "p");
    const hld = ps.reduce((s, p) => s + (p.s.hld || 0) + (p.c.hld || 0), 0);
    const bs = ps.reduce((s, p) => s + (p.s.bs || 0) + (p.c.bs || 0), 0);
    ok(hld > 100, `ホールド ${hld}`);
    ok(bs > 10, `セーブ失敗 ${bs}`);
  },
};
