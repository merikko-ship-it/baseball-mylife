import { Rng } from "../src/core/rng.js";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { evaluate, offerFor, salaryValue, signContract, askRaise, holdContract, closeContract, contractPending, refreshOldOffer, multiYearOptions, openContract, contractStartWeek } from "../src/core/hero/contract.js";
import { isBigContract } from "../src/core/hero/president.js";
import { retireNow } from "../src/core/hero/retire.js";
import { moveTeam } from "../src/core/hero/dilemmas.js";
import { gameIssue, issueList, milestonesCrossed } from "../src/core/newspaper.js";
import { serialize, deserialize } from "../src/core/save.js";
import { blankBatting } from "../src/core/league/stats.js";
import { blankLine } from "../src/core/hero/trust.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const rest = (G, n) => { for (let i = 0; i < n; i++) advanceWeek(G, { action: "rest" }); };

export const tests = {
  "お金：月の変わり目に給料が入り、1年で給料12回・寮費12回出る": () => {
    const G = newCareer("pay", HERO);
    const p = heroOf(G);
    const m0 = p.life.money;
    let paid = 0, rent = 0;
    for (let i = 0; i < weeksPerYear(); i++) {
      const s = advanceWeek(G, { action: "rest" });
      paid += s.money.filter((x) => x.amount > 0).length;
      rent += s.money.filter((x) => x.text === "寮費").length;
    }
    equal(paid, 12, `1年の給料が12回でない: ${paid}`);
    equal(rent, 12, `1年の寮費が12回でない: ${rent}`);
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
    const o = offerFor(1280, 70, false);
    const A = CONFIG.contract.ask;
    const expected = Math.round((o.offer + Math.max(o.offer * A.minExtra, (o.value - o.offer) * A.gapShare)) / 10) * 10;
    equal(p.life.contract.offer, expected);
    ok(p.life.contract.asked && p.life.contract.holds === 0, "交渉の回数が変わった");
    ok(!refreshOldOffer(G), "2回目も出し直した");
  },

  "契約更改：増額は1回だけ、保留は2回まで、サインした年俸は翌年から": () => {
    const G = newCareer("contract", HERO);
    const p = heroOf(G);
    rest(G, contractStartWeek());
    ok(p.life.contract, "オフになっても契約更改が始まらない");
    ok(contractPending(G));
    askRaise(G, Rng.fromSeed("ask"));
    let threw = false;
    try { askRaise(G, Rng.fromSeed("ask")); } catch { threw = true; }
    ok(threw, "増額を2回求められる");
    holdContract(G, Rng.fromSeed("hold1"));
    ok(!contractPending(G), "保留した週にまだ交渉できる");
    advanceWeek(G, { action: "rest" });
    ok(contractPending(G), "翌週に再交渉できない");
    holdContract(G, Rng.fromSeed("hold2"));
    threw = false;
    try { holdContract(G, Rng.fromSeed("hold3")); } catch { threw = true; }
    ok(threw, "3回保留できる");
    const offer = p.life.contract.offer;
    const salaryNow = p.life.salary;
    signContract(G);
    equal(p.life.salary, salaryNow, "サインした週に年俸が変わった");
    rest(G, weeksPerYear() - G.week);
    equal(G.week, 0);
    equal(p.life.salary, offer);
    equal(p.life.contract, null);
  },

  "粘る：提示額が目安より低いと1回目40%・2回目30%詰まり、目安を超えない（育成上限あり）": () => {
    const G = newCareer("hold-close", HERO);
    const p = heroOf(G);
    G.week = contractStartWeek();
    p.life.contract = { year: G.L.year, score: 55, parts: [], before: 1000, offer: 4000, rate: 3, value: 8000, holds: 0, asked: false, done: false };
    const r1 = holdContract(G, Rng.fromSeed("hc1"));
    equal(r1.before, 4000);
    equal(r1.offer, 5600); // 4000 + (8000 - 4000) * 0.4
    equal(r1.closed, 1600);
    equal(r1.over, false);
    G.week++;
    const r2 = holdContract(G, Rng.fromSeed("hc2"));
    equal(r2.before, 5600);
    equal(r2.offer, 6320); // 5600 + (8000 - 5600) * 0.3
    equal(r2.closed, 720);
    ok(r2.offer <= 8000);

    // 育成選手は ikusei.maxSalary が上限
    const Gi = newCareer("hold-ikusei", { ...HERO, draftClass: "ikusei" });
    const pi = heroOf(Gi);
    Gi.week = contractStartWeek();
    pi.life.contract = { year: Gi.L.year, score: 30, parts: [], before: 300, offer: 420, rate: 0.4, value: 2400, holds: 0, asked: false, done: false };
    const ri = holdContract(Gi, Rng.fromSeed("hci"));
    equal(ri.offer, CONFIG.ikusei.maxSalary);
  },

  "粘る：提示額が目安以上なら額は変わらず over 扱い": () => {
    const G = newCareer("hold-over", HERO);
    const p = heroOf(G);
    G.week = contractStartWeek();
    p.life.contract = { year: G.L.year, score: 30, parts: [], before: 5000, offer: 3750, rate: -0.25, value: 2400, holds: 0, asked: false, done: false };
    const r1 = holdContract(G, Rng.fromSeed("ho1"));
    equal(r1.offer, 3750);
    equal(r1.closed, 0);
    equal(r1.over, true);
  },

  "粘る：悪い記事の確率・影響・コマイスポーツ記事の内容": () => {
    const G = newCareer("press-measure", HERO);
    const p = heroOf(G);
    const measure = (opts, trials = 400) => {
      let presses = 0;
      const rng = Rng.fromSeed(`press-${opts.tag}`);
      for (let i = 0; i < trials; i++) {
        G.week = contractStartWeek();
        G.paper = { seq: 0, issues: [], archive: [] };
        p.life.image = 50;
        p.life.trust = 50;
        p.life.contract = { year: G.L.year, score: 50, parts: [], before: 3000, offer: opts.offer, rate: 0, value: opts.value, holds: opts.holds, asked: false, done: false };
        const beforeImg = p.life.image;
        const beforeTrust = p.life.trust;
        const r = holdContract(G, rng);
        const lastIssue = G.paper.issues[G.paper.issues.length - 1];
        equal(lastIssue.kind, "contract");
        if (r.press) {
          presses++;
          equal(p.life.image, beforeImg + CONFIG.contract.hold.pressImage[opts.holds]);
          equal(p.life.trust, beforeTrust + CONFIG.contract.hold.pressTrust[opts.holds]);
          ok(lastIssue.head.includes("強気"), lastIssue.head);
        } else {
          equal(p.life.image, beforeImg);
          equal(p.life.trust, beforeTrust);
          ok(lastIssue.head.includes("継続"), lastIssue.head);
        }
      }
      return presses / trials;
    };
    const p1 = measure({ tag: "h1", offer: 7500, value: 10000, holds: 0 }); // 30%
    const p2 = measure({ tag: "h2", offer: 7500, value: 10000, holds: 1 }); // 60%
    const pLow = measure({ tag: "low", offer: 5000, value: 10000, holds: 0 }); // 70%未満なので半分 (15%)
    const pOver = measure({ tag: "over", offer: 11000, value: 10000, holds: 0 }); // 目安以上 (60%)
    ok(Math.abs(p1 - 0.3) < 0.08, `1回目確率=${p1}`);
    ok(Math.abs(p2 - 0.6) < 0.08, `2回目確率=${p2}`);
    ok(Math.abs(pLow - 0.15) < 0.06, `70%未満確率=${pLow}`);
    ok(Math.abs(pOver - 0.6) < 0.08, `目安以上確率=${pOver}`);
  },

  "増額を求める：gapに応じた確率・上がり幅・信頼低下約50%・粘った後でも可": () => {
    // 確率の計測（gap = 0.5 -> clamp(0.2 + 0.5 * 1.5, 0.05, 0.9) = 0.9、目安以上 -> 0.05）
    const G = newCareer("ask-measure", HERO);
    const p = heroOf(G);
    const runTrials = (offer, value, tag, trials = 400) => {
      let okCnt = 0, failCnt = 0, trustDropCnt = 0;
      const rng = Rng.fromSeed(`ask-${tag}`);
      for (let i = 0; i < trials; i++) {
        G.week = contractStartWeek();
        p.life.trust = 50;
        p.life.contract = { year: G.L.year, score: 50, parts: [], before: offer, offer, rate: 0, value, holds: 0, asked: false, done: false };
        const r = askRaise(G, rng);
        if (r.ok) okCnt++;
        else {
          failCnt++;
          if (p.life.trust < 50) trustDropCnt++;
        }
      }
      return { okRate: okCnt / trials, dropRate: failCnt ? trustDropCnt / failCnt : 0 };
    };
    const high = runTrials(5000, 10000, "high"); // 90%
    const mid = runTrials(8000, 10000, "mid"); // 0.2 + 0.2*1.5 = 50%
    const over = runTrials(12000, 10000, "over"); // 5%
    ok(Math.abs(high.okRate - 0.9) < 0.06, `high=${high.okRate}`);
    ok(Math.abs(mid.okRate - 0.5) < 0.08, `mid=${mid.okRate}`);
    ok(Math.abs(over.okRate - 0.05) < 0.04, `over=${over.okRate}`);
    ok(Math.abs(mid.dropRate - 0.5) < 0.1, `failTrustRate=${mid.dropRate}`);
    ok(Math.abs(over.dropRate - 0.5) < 0.08, `overFailTrustRate=${over.dropRate}`);

    // 上がり幅の確認（必ず通る乱数を使う）
    const alwaysPass = { chance: () => true };
    const G1 = newCareer("ask-amt1", HERO);
    heroOf(G1).life.contract = { year: 1, score: 60, parts: [], before: 4000, offer: 5000, rate: 0.25, value: 10000, holds: 0, asked: false, done: false };
    const r1 = askRaise(G1, alwaysPass);
    equal(r1.offer, 7500); // max(5000*0.05=250, (10000-5000)*0.5=2500) = +2500

    // 差が小さいときは最低 +5%
    const G2 = newCareer("ask-amt2", HERO);
    heroOf(G2).life.contract = { year: 1, score: 60, parts: [], before: 9000, offer: 9800, rate: 0.09, value: 10000, holds: 0, asked: false, done: false };
    const r2 = askRaise(G2, alwaysPass);
    equal(r2.offer, 10290); // max(9800*0.05=490, 200*0.5=100) = +490

    // 目安以上のときは +5%
    const G3 = newCareer("ask-amt3", HERO);
    heroOf(G3).life.contract = { year: 1, score: 60, parts: [], before: 12000, offer: 12000, rate: 0, value: 10000, holds: 0, asked: false, done: false };
    const r3 = askRaise(G3, alwaysPass);
    equal(r3.offer, 12600);

    // 粘ったあとでも増額を求められる
    const G4 = newCareer("ask-after-hold", HERO);
    G4.week = contractStartWeek();
    heroOf(G4).life.contract = { year: 1, score: 60, parts: [], before: 4000, offer: 5000, rate: 0.25, value: 10000, holds: 0, asked: false, done: false };
    holdContract(G4, Rng.fromSeed("h"));
    G4.week++;
    const r4 = askRaise(G4, alwaysPass);
    ok(r4.ok && r4.offer > 7000);
  },

  "複数年契約：条件判定・契約中の年俸固定・満了で通常に戻る・新聞・引退/移籍で終了": () => {
    // 育成不可・評価点30未満不可・30以上で95%/90%
    const Gi = newCareer("multi-ikusei", { ...HERO, draftClass: "ikusei" });
    const pi = heroOf(Gi);
    pi.life.contract = { year: 1, score: 40, parts: [], before: 300, offer: 400, value: 2000, holds: 0, asked: false, done: false };
    equal(multiYearOptions(pi, pi.life.contract).length, 0);

    const G = newCareer("multi-main", HERO);
    const p = heroOf(G);
    p.life.contract = { year: 1, score: 29.9, parts: [], before: 1000, offer: 1200, value: 2400, holds: 0, asked: false, done: false };
    equal(multiYearOptions(p, p.life.contract).length, 0);

    rest(G, contractStartWeek());
    p.life.contract = { year: G.L.year, score: 55, parts: [], before: 3000, offer: 5500, value: 8000, holds: 0, asked: false, done: false };
    const opts = multiYearOptions(p, p.life.contract);
    equal(opts.length, 2);
    equal(opts[0].years, 2);
    equal(opts[0].salary, 7600); // 8000 * 0.95
    equal(opts[1].years, 3);
    equal(opts[1].salary, 7200); // 8000 * 0.90

    // 2年契約にサイン -> 新聞記事・大型契約判定は年俸ベース（7600はbigではない）
    signContract(G, 2);
    equal(isBigContract(p.life.contract).big, false);
    const paperMulti = G.paper.issues.find((x) => x.kind === "contract" && x.head.includes("2年契約"));
    ok(paperMulti, "複数年契約の新聞記事が出ていない");
    equal(paperMulti.pr, 4);

    // 1年目オフを越えると年俸7600（契約1年目）。2年目オフは交渉なし（locked, 残り1年）で不振でも年俸固定
    rest(G, weeksPerYear() - G.week);
    equal(p.life.salary, 7600);
    equal(p.life.multiYear.left, 2);
    p.history.push({ year: G.L.year, age: p.age, teamId: p.teamId, s: { ...blankBatting(), g: 0, pa: 0 } });
    rest(G, contractStartWeek());
    ok(p.life.contract.locked, "2年目のオフに交渉画面になっている");
    equal(p.life.contract.multiYear.left, 1);
    equal(p.life.contract.offer, 7600);
    let threwAsk = false;
    try { askRaise(G, Rng.fromSeed("x")); } catch { threwAsk = true; }
    ok(threwAsk, "複数年契約中に増額できてしまった");
    let threwHold = false;
    try { holdContract(G, Rng.fromSeed("x")); } catch { threwHold = true; }
    ok(threwHold, "複数年契約中に粘れてしまった");

    // 2年目オフを越えると契約2年目の年俸も7600（left=1）。3年目オフで契約終了し通常の契約更改に戻る
    rest(G, weeksPerYear() - G.week);
    equal(p.life.salary, 7600);
    equal(p.life.multiYear.left, 1);
    rest(G, contractStartWeek());
    equal(p.life.multiYear, null);
    ok(!p.life.contract.locked, "2年契約終了後に通常更改へ戻らない");

    // 3年契約の満了確認
    p.life.contract.score = 60;
    p.life.contract.value = 10000;
    signContract(G, 3);
    equal(p.life.multiYear.left, 3);
    rest(G, weeksPerYear() - G.week); // 1年目の年俸9000（left=3）
    equal(p.life.salary, 9000);
    p.history.push({ year: G.L.year, age: p.age, teamId: p.teamId, s: { ...blankBatting(), g: 143, pa: 620, ab: 520, h: 190, d: 35, hr: 45, bb: 90 } });
    rest(G, contractStartWeek());
    ok(p.life.contract.locked && p.life.contract.multiYear.left === 2);
    equal(p.life.contract.offer, 9000);
    rest(G, weeksPerYear() - G.week); // 2年目の年俸9000（left=2）
    equal(p.life.salary, 9000);
    rest(G, contractStartWeek());
    ok(p.life.contract.locked && p.life.contract.multiYear.left === 1);
    rest(G, weeksPerYear() - G.week); // 3年目の年俸9000（left=1）
    equal(p.life.salary, 9000);
    equal(p.life.multiYear.left, 1);
    rest(G, contractStartWeek()); // 3年終了後のオフ -> 通常更改へ戻る
    equal(p.life.multiYear, null);
    ok(!p.life.contract.locked, "3年契約終了後に通常更改へ戻らない");

    // 移籍・引退で契約は終わり扱い
    p.life.contract.score = 60;
    p.life.contract.value = 10000;
    signContract(G, 2);
    ok(p.life.multiYear);
    moveTeam(G, (p.teamId + 1) % 12);
    equal(p.life.multiYear, null, "移籍で複数年契約が終わっていない");

    openContract(G);
    p.life.contract.score = 60;
    p.life.contract.value = 10000;
    signContract(G, 2);
    ok(p.life.multiYear);
    retireNow(G, "テスト引退");
    equal(p.life.multiYear, null, "引退で複数年契約が終わっていない");
  },

  "古いセーブ（holds だけあり value や multiYear がない）で落ちずに動く": () => {
    const G = newCareer("old-save-contract", HERO);
    const p = heroOf(G);
    G.week = contractStartWeek();
    p.life.contract = { year: G.L.year, score: 50, parts: [], before: 1200, offer: 1500, rate: 0.25, holds: 1, asked: false, done: false };
    const raw = JSON.parse(serialize(G));
    delete raw.L.players[raw.heroId].life.multiYear;
    const restored = deserialize(JSON.stringify(raw));
    const rp = heroOf(restored);
    equal(rp.life.multiYear, null);
    ok(refreshOldOffer(restored));
    ok(rp.life.contract.value > 0);
    const r = holdContract(restored, Rng.fromSeed("old-hold"));
    equal(r.holds, 2);
    restored.week++;
    askRaise(restored, Rng.fromSeed("old-ask"));
    signContract(restored);
    ok(rp.life.contract.done);
  },

  "契約更改：答えないまま年を越すと提示額でサイン": () => {
    const G = newCareer("contract2", HERO);
    const p = heroOf(G);
    rest(G, weeksPerYear());
    ok(p.life.salary > 0);
    const out = closeContract(p);
    equal(out.length, 0, "年越し後に契約が残っている");
  },

  "新聞：毎週末の号が出て、一軍の試合に出た日にも号が出る。年を越すと節目の号だけ残る": () => {
    const G = newCareer("paper", { ...HERO, draftClass: "corpHigh" });
    const p = heroOf(G);
    const W = weeksPerYear() - 1;
    for (let w = 0; w < W; w++) advanceWeek(G, p.life.fatigue > 60 || p.life.injury ? { action: "rest" } : { action: "batting" });
    const iss = G.paper.issues;
    equal(iss.filter((x) => x.kind === "weekly").length, W);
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
