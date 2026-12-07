import { Rng } from "../src/core/rng.js";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { createLeague, teamPlayers } from "../src/core/league/season.js";
import { buildLineup, DH } from "../src/core/league/lineup.js";
import { playGame } from "../src/core/league/game.js";
import { newCareer, heroOf, startWeek, nextGame, finishWeek, advanceWeek, weekPlan } from "../src/core/career.js";
import { reviewStatus, weeklyTrust, blankLine } from "../src/core/hero/trust.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const SEASON_WEEK = phaseWeek("seasonFirst", 1); // 公式戦 前半

function toWeek(G, week) {
  while (G.week < week) advanceWeek(G, { action: "rest" });
}

export const tests = {
  "起用：ベンチはスタメンから外れ、スタメン・主力は必ず出て打順が決まる": () => {
    const rng = Rng.fromSeed("lu");
    const L = createLeague(rng);
    const ps = teamPlayers(L, 0, "active");
    const weak = ps.filter((p) => p.role === "f").sort((a, b) => a.ab.contact - b.ab.contact)[0];
    const strong = ps.filter((p) => p.role === "f").sort((a, b) => b.ab.contact + b.ab.power - (a.ab.contact + a.ab.power))[0];
    ok(!buildLineup(ps, 0, CONFIG, { id: strong.id, mode: "bench" }).lineup.some((x) => x.p === strong), "bench なのにスタメン");
    const s = buildLineup(ps, 0, CONFIG, { id: weak.id, mode: "start" }).lineup.find((x) => x.p === weak);
    ok(s && s.pos === weak.pos, "start なのにスタメンでない／守備位置が違う");
    const top = buildLineup(ps, 0, CONFIG, { id: weak.id, mode: "top" }).lineup.findIndex((x) => x.p === weak);
    ok(top >= 0 && top <= 4, `top なのに${top + 1}番`);
    const bottom = buildLineup(ps, 0, CONFIG, { id: strong.id, mode: "bottom" }).lineup.findIndex((x) => x.p === strong);
    ok(bottom >= 5, `bottom なのに${bottom + 1}番`);
    const dh = buildLineup(ps, 0, CONFIG, { id: weak.id, mode: "start", pos: DH }).lineup;
    equal(dh.filter((x) => x.pos === DH).length, 1, "指名打者が1人でない");
    equal(dh.find((x) => x.p === weak).pos, DH);
    equal(dh.length, 9);
  },

  "起用：一軍ベンチは代打で週に1〜3打席ほど": () => {
    const rng = Rng.fromSeed("pinch");
    const L = createLeague(rng);
    const ps = teamPlayers(L, 0, "active");
    const hero = ps.find((p) => p.role === "f");
    const games = 600;
    for (let i = 0; i < games; i++) {
      playGame(rng, { players: ps, force: { id: hero.id, mode: "bench" }, pinch: { p: hero, chance: CONFIG.bench.pinchChance, fromInning: 7 } }, { players: teamPlayers(L, 1, "active") }, { stat: "s" });
    }
    const perWeek = (hero.s.pa / games) * 6;
    ok(perWeek >= 1 && perWeek <= 3, `週 ${perWeek.toFixed(2)} 打席`);
  },

  "選手生活：週を進めると暦が進み、二軍の主人公は二軍の試合に出る": () => {
    const G = newCareer("c1", HERO);
    const p = heroOf(G);
    equal(p.life.status, "farm");
    equal(p.life.trust, CONFIG.trust.start.col1);
    toWeek(G, SEASON_WEEK);
    const plan = weekPlan(G);
    ok(plan.games >= 5 && plan.games <= 6, `公式戦の週の試合数 ${plan.games}`);
    // 週の始めに二軍にいるようにして確かめる
    if (p.level !== "farm") { p.level = "farm"; p.life.status = "farm"; }
    p.life.injury = null; p.injured = false;
    const fs0 = p.fs.g;
    startWeek(G, { action: "batting" });
    let n = 0;
    const day0 = G.L.day;
    while (nextGame(G)) n++;
    equal(n, plan.games);
    equal(G.L.day - day0, plan.games, "リーグの日が進んでいない");
    ok(p.fs.g - fs0 === plan.games || p.injured, `二軍の試合に出ていない（${p.fs.g - fs0}試合）`);
    const sum = finishWeek(G);
    equal(sum.week, SEASON_WEEK);
    equal(G.week, SEASON_WEEK + 1);
  },

  "選手生活：週が始まっていないのに終われない、二重に始められない": () => {
    const G = newCareer("c2", HERO);
    let threw = false;
    try { finishWeek(G); } catch { threw = true; }
    ok(threw);
    startWeek(G, { action: "rest" });
    threw = false;
    try { startWeek(G, { action: "rest" }); } catch { threw = true; }
    ok(threw);
  },

  "選手生活：1年回すと年が変わり、成績が年度別に残り、人数がそろっている": () => {
    const G = newCareer("c3", HERO);
    const p = heroOf(G);
    const age = p.age;
    let yearEnd = null;
    for (let w = 0; w < weeksPerYear(); w++) {
      const s = advanceWeek(G, p.life.fatigue > 60 || p.life.injury ? { action: "rest" } : { action: "batting" });
      if (s.yearEnd) yearEnd = s;
    }
    ok(yearEnd, "年の終わりがない");
    equal(G.L.year, 2);
    equal(G.week, 0);
    equal(p.age, age + 1);
    equal(p.history.length, 1);
    equal(G.L.post, null, "新しい年にポストシーズンが残っている");
    const T = G.L.teams[p.teamId];
    const act = teamPlayers(G.L, T.id, "active");
    equal(act.filter((x) => x.role === "f").length, 13, "一軍の野手が13人でない");
    for (const t of G.L.teams) if (t.id !== T.id) equal(teamPlayers(G.L, t.id, "active").filter((x) => x.role === "f").length, 13);
  },

  "見直し：信頼度40以上で二軍で好成績なら一軍ベンチへ。一軍の人数は変わらない": () => {
    const G = newCareer("c4", HERO);
    const p = heroOf(G), L = G.L;
    p.life.trust = 45;
    p.life.recent = [1, 2, 3].map((w) => ({ year: 1, week: w, level: "farm", ...blankLine(), pa: 20, ab: 18, h: 8, bb: 2, d: 2 }));
    const before = teamPlayers(L, p.teamId, "active").length;
    const ch = reviewStatus(L, p, { week: SEASON_WEEK, info: weekInfo(SEASON_WEEK), perf: { active: blankLine() }, inSeason: true });
    ok(ch && ch.to === "bench", "一軍に上がらない");
    equal(p.level, "active");
    equal(teamPlayers(L, p.teamId, "active").length, before);
  },

  "見直し：信頼度が低くても、二軍で打ちまくれば一軍に呼ばれ、すぐには落ちない": () => {
    const G = newCareer("c4b", { ...HERO, draftClass: "hsLow" });
    const p = heroOf(G), L = G.L;
    p.life.trust = 20;
    p.life.recent = [1, 2, 3, 4].map((w) => ({ year: 1, week: w, level: "farm", ...blankLine(), pa: 15, ab: 13, h: 6, bb: 2, d: 2 }));
    const ch = reviewStatus(L, p, { week: SEASON_WEEK, info: weekInfo(SEASON_WEEK), perf: { active: blankLine() }, inSeason: true });
    ok(ch && ch.to === "bench", "二軍で打ちまくっても上がらない");
    ok(p.life.trust > CONFIG.trust.benchDown, "上がってすぐ信頼度で落ちる");
    // 打てていなければ上がらない
    const G2 = newCareer("c4c", { ...HERO, draftClass: "hsLow" });
    const q = heroOf(G2);
    q.life.trust = 20;
    q.life.recent = [1, 2, 3, 4].map((w) => ({ year: 1, week: w, level: "farm", ...blankLine(), pa: 15, ab: 14, h: 3, bb: 1 }));
    equal(reviewStatus(G2.L, q, { week: SEASON_WEEK, info: weekInfo(SEASON_WEEK), perf: { active: blankLine() }, inSeason: true }), null);
  },

  "見直し：一軍で重いケガをすると登録抹消": () => {
    const G = newCareer("c5", HERO);
    const p = heroOf(G), L = G.L;
    p.life.status = "starter";
    p.level = "active";
    p.life.trust = 70;
    p.life.injury = { id: "moderate", name: "中程度", weeksLeft: 4, weeks: 4 };
    const ch = reviewStatus(L, p, { week: SEASON_WEEK, info: weekInfo(SEASON_WEEK), perf: { active: blankLine() }, inSeason: true });
    ok(ch && ch.to === "farm");
    equal(p.level, "farm");
  },

  "信頼度：好成績で上がり、不振で下がる。打席が少ない週はあまり動かない": () => {
    const G = newCareer("c6", HERO);
    const p = heroOf(G);
    const info = weekInfo(SEASON_WEEK);
    const rep = { action: "batting", spin: {}, forcedRest: false, injury: null };
    const line = (pa, h, hr) => ({ ...blankLine(), pa, ab: pa, h, hr });
    p.life.trust = 50;
    const up = weeklyTrust(p, { active: line(20, 8, 2) }, rep, info).delta;
    p.life.trust = 50;
    const down = weeklyTrust(p, { active: line(20, 2, 0) }, rep, info).delta;
    p.life.trust = 50;
    const small = weeklyTrust(p, { active: line(4, 0, 0) }, rep, info).delta;
    ok(up > 0 && down < 0, `好成績 ${up} / 不振 ${down}`);
    ok(Math.abs(small) < Math.abs(down), `4打席の週 ${small}`);
  },

  "育成：支配下登録までは二軍の試合だけ、オープン戦はなし": () => {
    const G = newCareer("c7", { ...HERO, draftClass: "ikusei", age: 18 });
    const p = heroOf(G);
    equal(p.life.status, "ikusei");
    ok(p.ikusei);
    toWeek(G, phaseWeek("exhibition", 0));
    equal(weekPlan(G).games, 0, "育成なのにオープン戦がある");
  },

  "育成は高卒・大卒・社会人で、入団時の能力と選手生命が変わる": () => {
    const ovr = (p) => Object.values(p.ab).reduce((a, b) => a + b, 0) / 6;
    const hs = heroOf(newCareer("ik18", { ...HERO, draftClass: "ikusei", age: 18 }));
    const corp = heroOf(newCareer("ik24", { ...HERO, draftClass: "ikusei", age: 24 }));
    equal(hs.age, 18); equal(corp.age, 24);
    ok(ovr(corp) > ovr(hs) + 8, `能力 18歳${ovr(hs)} 24歳${ovr(corp)}`);
    equal(hs.longevity, 3); equal(corp.longevity, 0);
    ok(hs.ikusei && corp.ikusei);
  },

  "同じシード・同じ選択なら、同じ選手生活になる": () => {
    const run = () => {
      const G = newCareer("same", HERO);
      const p = heroOf(G);
      for (let w = 0; w < 30; w++) advanceWeek(G, p.life.fatigue > 60 || p.life.injury ? { action: "rest" } : { action: "batting" });
      return JSON.stringify([p.ab, p.s, p.fs, p.life.trust, p.life.status]);
    };
    equal(run(), run());
  },
};
