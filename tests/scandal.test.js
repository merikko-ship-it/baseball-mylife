import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { goGamble, scandalChance, hushCost, answerScandal } from "../src/core/hero/scandal.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const S = CONFIG.life.scandal;
const pend = (p, kind = "gamble") => { p.life.scandal = { pending: true, kind, year: 1, week: 0 }; };

export const tests = {
  "ギャンブル：払い戻しは平均75%前後で、行くほどのめりこむ": () => {
    const G = newCareer("sc-gamble", HERO);
    const p = heroOf(G);
    const rng = Rng.fromSeed("gamble");
    let bet = 0, back = 0, big = 0;
    for (let i = 0; i < 20000; i++) {
      p.life.money = 1000;
      const r = goGamble(p, 10, rng);
      bet += r.bet; back += r.payout;
      if (r.mul >= CONFIG.life.gamble.bigWin) big++;
    }
    const rate = back / bet;
    ok(rate > 0.7 && rate < 0.8, `払い戻し率 ${rate.toFixed(3)}`);
    ok(big > 0, "大当たりがない");
    equal(p.life.addict, 100);
  },

  "競馬・競艇の週：賭けた額が動き、行かない週はのめりこみが抜ける": () => {
    const G = newCareer("sc-week", HERO);
    const p = heroOf(G);
    p.life.money = 500;
    const s = advanceWeek(G, { action: "gamble", bet: 100 });
    ok(s.news.some((n) => n.type === "gamble"), "結果の知らせがない");
    const a = p.life.addict;
    ok(a > 0, "のめりこみがたまらない");
    advanceWeek(G, { action: "rest" });
    ok(p.life.addict < a, "抜けない");
  },

  "週刊誌の目：何もしなければ0、のめりこみ・夜遊び・車で上がる": () => {
    const G = newCareer("sc-chance", HERO);
    const p = heroOf(G);
    equal(scandalChance(p), 0);
    p.life.addict = 80;
    const c1 = scandalChance(p);
    ok(c1 > 0.05, `のめりこみ80で ${c1}`);
    p.life.night = 3;
    p.life.cars = ["super"];
    ok(scandalChance(p) > c1 && scandalChance(p) <= S.maxChance, "上がらない");
  },

  "記者の連絡：謝ると記事になり、のめりこみが0に。罰金と信頼度": () => {
    const G = newCareer("sc-apo", HERO);
    const p = heroOf(G);
    p.life.addict = 70; p.life.money = 1000;
    const img = p.life.image, tr = p.life.trust;
    pend(p);
    const news = answerScandal(G, "apologize", G.rng);
    ok(news.some((n) => n.text.startsWith("週刊誌に「")), "記事にならない");
    ok(p.life.image < img && p.life.trust < tr && p.life.money < 1000, "下がっていない");
    equal(p.life.addict, 0);
    equal(p.life.scandal, null);
  },

  "記者の連絡：もみ消すとお金がかかり、たいていは収まる。もみ消すたびに高くなる": () => {
    const G = newCareer("sc-hush", HERO);
    const p = heroOf(G);
    p.life.salary = 20000;
    p.life.money = 1000000;
    const c0 = hushCost(p);
    equal(c0, 1000);
    let quiet = 0;
    const rng = Rng.fromSeed("hush");
    for (let i = 0; i < 40; i++) {
      pend(p);
      const img = p.life.image;
      answerScandal(G, "hush", rng);
      if (p.life.image === img) quiet++;
    }
    ok(quiet >= 25 && quiet < 40, `収まった ${quiet}/40`);
    ok(hushCost(p) > c0 && hushCost(p) <= 20000 * S.hush.maxRate, "値段が上がらない");
  },

  "記者の連絡：答えないまま週を越すと知らんぷり": () => {
    const G = newCareer("sc-ignore", HERO);
    const p = heroOf(G);
    pend(p, "night");
    const s = advanceWeek(G, { action: "rest" });
    ok(s.news.some((n) => n.type === "scandal"), "知らんぷりの結果がない");
    ok(!p.life.scandal || p.life.scandal.week !== 0 || !p.life.scandal.pending, "まだ答えていない");
  },
};
