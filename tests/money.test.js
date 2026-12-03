import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { evaluate, offerFor, salaryValue, signContract, askRaise, holdContract, closeContract, contractPending, refreshOldOffer } from "../src/core/hero/contract.js";
import { gameIssue, issueList, milestonesCrossed } from "../src/core/newspaper.js";
import { serialize, deserialize } from "../src/core/save.js";
import { blankBatting } from "../src/core/league/stats.js";
import { blankLine } from "../src/core/hero/trust.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const rest = (G, n) => { for (let i = 0; i < n; i++) advanceWeek(G, { action: "rest" }); };

export const tests = {
  "お金：月の変わり目に給料が入り、寮費が出る": () => {
    const G = newCareer("pay", HERO);
    const p = heroOf(G);
    const m0 = p.life.money;
    let paid = 0;
    for (let i = 0; i < 6; i++) { const s = advanceWeek(G, { action: "rest" }); paid += s.money.filter((x) => x.amount > 0).length; }
    ok(paid >= 2, `6週で給料が${paid}回`);
    ok(p.life.money > m0 - CONFIG.money.equipmentPerYear, "給料が入っていない");
  },

  "評価点：出場・打撃・タイトルで上がり、0より下にはならない（上は頭打ちなし）": () => {
    const G = newCareer("eval", HERO);
    const p = heroOf(G);
    const s = { ...blankBatting(), g: 143, pa: 600, ab: 520, h: 170, d: 30, hr: 30, bb: 70 };
    const e1 = evaluate(p, G.L, s);
    p.titles.push({ year: G.L.year, name: "首位打者" });
    const e2 = evaluate(p, G.L, s);
    ok(e2.score >= e1.score, "タイトルで上がらない");
    ok(e1.score >= 0 && e2.score > e1.score);
    const none = evaluate(p, G.L, null);
    ok(none.score < e1.score);
  },

  "評価点：一軍に出ていない年は、二軍で打てば評価が上がる": () => {
    const G = newCareer("evalFarm", { ...HERO, draftClass: "hs1" });
    const p = heroOf(G);
    const farmGood = { ...blankBatting(), g: 110, pa: 450, ab: 400, h: 120, d: 25, hr: 12, bb: 45 };
    const farmBad = { ...blankBatting(), g: 110, pa: 450, ab: 420, h: 85, d: 10, hr: 2, bb: 25 };
    const none = evaluate(p, G.L, null).score;
    const good = evaluate(p, G.L, null, CONFIG, farmGood).score;
    const bad = evaluate(p, G.L, null, CONFIG, farmBad).score;
    ok(good > bad && good > none, `二軍の評価 ${none} / ${bad} / ${good}`);
    // 二軍で打った年は、打てなかった年より年俸が上。下がっても少し
    ok(offerFor(1200, good, false).offer > offerFor(1200, bad, false).offer, "二軍で打っても打たなくても同じ");
    ok(offerFor(1200, good, false).offer >= 1200 * 0.95, "二軍で打った年に大きく下がる");
    // 一軍のレギュラーには二軍の成績は効かない
    const reg = { ...blankBatting(), g: 143, pa: 600, ab: 520, h: 150, d: 25, hr: 20, bb: 60 };
    equal(evaluate(p, G.L, reg, CONFIG, farmGood).score, evaluate(p, G.L, reg).score);
  },

  "提示額：評価に見合う目安へ近づく。下がるのは最大25%、最低年俸を下回らない": () => {
    // 評価が高いと目安へ大きく近づく（低い年俸からでも一気に上がる）。下がるのは最大25%
    ok(offerFor(1200, 60, false).offer >= 4000, `活躍した若手 ${offerFor(1200, 60, false).offer}`);
    ok(offerFor(1200, 31, false).offer > 1500, "守備の名手をとった若手が数%しか上がらない");
    equal(offerFor(10000, 100, false).offer, Math.round((10000 + (salaryValue(100) - 10000) * CONFIG.contract.upShare) / 10) * 10);
    equal(offerFor(1000, 100, false).offer, 1000 * (1 + CONFIG.contract.maxRate), "1年で上がるのは最大7倍");
    // 全試合出場・守備の名手の捕手（評価点およそ70）は、1,280万から8,000万前後へ
    const big = offerFor(1280, 70, false).offer;
    ok(big >= 6500 && big <= 9500, `全試合出場の若手 ${big}`);
    equal(offerFor(30000, 0, false).rate, -0.25);
    ok(offerFor(30000, 40, false).offer > 30000 * 0.75 - 1, "下がりすぎ");
    // 年俸の上限はない：評価点が100を超える大活躍なら、5億からさらに上がる
    ok(offerFor(50000, 130, false).offer > 50000, "5億で頭打ち");
    equal(salaryValue(120), 50000 + 20 * CONFIG.contract.beyondPer);
    equal(offerFor(500, 0, false).offer, CONFIG.minSalary);
    equal(offerFor(300, 0, true).offer, CONFIG.ikusei.minSalary);
  },

  "前の計算式のまま開いている交渉は、今の計算で出し直す（増額が通っていれば上乗せ）": () => {
    const G = newCareer("refresh", HERO);
    const p = heroOf(G);
    p.life.contract = { year: G.L.year, score: 70, parts: [], before: 1280, offer: 1790, rate: 0.4, holds: 0, asked: true, raised: true, done: false };
    ok(refreshOldOffer(G), "出し直さない");
    const base = offerFor(1280, 70, false).offer;
    equal(p.life.contract.offer, Math.round(base * (1 + CONFIG.contract.ask.extra) / 10) * 10);
    ok(p.life.contract.asked && p.life.contract.holds === 0, "交渉の回数が変わった");
    ok(!refreshOldOffer(G), "2回目も出し直した");
  },

  "契約更改：増額は1回だけ、保留は2回まで、サインした年俸は翌年から": () => {
    const G = newCareer("contract", HERO);
    const p = heroOf(G);
    rest(G, CONFIG.contract.week);
    ok(p.life.contract, "12月になっても契約更改が始まらない");
    ok(contractPending(G));
    askRaise(G, Rng.fromSeed("ask"));
    let threw = false;
    try { askRaise(G, Rng.fromSeed("ask")); } catch { threw = true; }
    ok(threw, "増額を2回求められる");
    holdContract(G);
    ok(!contractPending(G), "保留した週にまだ交渉できる");
    advanceWeek(G, { action: "rest" });
    ok(contractPending(G), "翌週に再交渉できない");
    holdContract(G);
    threw = false;
    try { holdContract(G); } catch { threw = true; }
    ok(threw, "3回保留できる");
    const offer = p.life.contract.offer;
    const salaryNow = p.life.salary;
    signContract(G);
    equal(p.life.salary, salaryNow, "サインした週に年俸が変わった");
    rest(G, 41 - G.week);
    equal(G.week, 0);
    equal(p.life.salary, offer);
    equal(p.life.contract, null);
  },

  "契約更改：答えないまま年を越すと提示額でサイン": () => {
    const G = newCareer("contract2", HERO);
    const p = heroOf(G);
    rest(G, 41);
    ok(p.life.salary > 0);
    const out = closeContract(p);
    equal(out.length, 0, "年越し後に契約が残っている");
  },

  "新聞：毎週末の号が出て、一軍の試合に出た日にも号が出る。年を越すと節目の号だけ残る": () => {
    const G = newCareer("paper", { ...HERO, draftClass: "corpHigh" });
    const p = heroOf(G);
    for (let w = 0; w < 40; w++) advanceWeek(G, p.life.fatigue > 60 || p.life.injury ? { action: "rest" } : { action: "batting" });
    const iss = G.paper.issues;
    equal(iss.filter((x) => x.kind === "weekly").length, 40);
    ok(iss.some((x) => x.kind === "game"), "試合の号がない");
    for (const x of iss) ok(x.head && x.sub && x.body.length >= 2 && !/undefined|NaN|null/.test(x.head + x.sub + x.body.join("")), `号 ${x.id}: ${x.head}`);
    const big = iss.filter((x) => x.pr <= 5).length;
    advanceWeek(G, { action: "rest" });
    equal(G.paper.issues.length, 0);
    equal(G.paper.archive.length, big);
    ok(G.paper.archive.every((x) => !x.scores && !x.standings), "残した号が重い");
    const H = deserialize(serialize(G));
    equal(issueList(H).length, big, "セーブで新聞が消えた");
  },

  "新聞：サヨナラ打は1面の最優先、記録の節目は記事に添える": () => {
    const G = newCareer("paper2", HERO);
    const p = heroOf(G);
    const line = { ...blankLine(), pa: 4, ab: 4, h: 1, rbi: 1 };
    const r = { home: p.teamId, away: (p.teamId + 1) % 12, homeScore: 3, awayScore: 2, walkoff: true, innings: 9, tie: false, line: [[], []], hits: [0, 0], errors: [0, 0] };
    const x = gameIssue(G, { result: r, heroLine: line, facts: { walkoff: true, milestones: ["今季100安打"] } });
    equal(x.pr, 2);
    ok(x.head.includes("サヨナラ"));
    ok(x.body.join("").includes("今季100安打"));
    p.s.h = 100;
    ok(milestonesCrossed(p, { ...line, h: 1 }).includes("今季100安打"));
  },
};
