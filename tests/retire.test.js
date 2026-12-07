import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { newCareer, heroOf, advanceWeek, chooseRetire } from "../src/core/career.js";
import { retirementCheck, honorTitle, canAskPosting } from "../src/core/hero/retire.js";
import { blankBatting } from "../src/core/league/stats.js";
import { serialize, deserialize } from "../src/core/save.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const R = CONFIG.retire;
const season = (G, s) => ({ year: G.L.year, age: heroOf(G).age, teamId: heroOf(G).teamId, s: { ...blankBatting(), ...s } });
const setAll = (p, v) => { for (const k of Object.keys(p.ab)) p.ab[k] = v; };

export const tests = {
  "引退：38歳になると強制で引退": () => {
    const G = newCareer("ret1", HERO);
    const p = heroOf(G);
    p.age = R.forcedAge;
    equal(retirementCheck(G, null).type, "forced");
  },

  "高卒下位は選手生命が長い：強制引退と衰えの始まりが3年遅い": () => {
    const G = newCareer("ret-long", { ...HERO, draftClass: "hsLow" });
    const p = heroOf(G);
    equal(p.longevity, 3);
    p.age = R.forcedAge;
    ok(retirementCheck(G, null)?.type !== "forced", "38歳で強制引退した");
    p.age = R.forcedAge + 3;
    equal(retirementCheck(G, null).type, "forced");
  },

  "引退：34歳以上で力が落ちて打てないと勧められる。よく打っていれば勧められない": () => {
    const G = newCareer("ret2", HERO);
    const p = heroOf(G);
    p.age = R.offerAge;
    setAll(p, R.offerOverall - 5);
    p.history = [season(G, { g: 120, pa: 450, ab: 400, h: 90, bb: 30 })];
    equal(retirementCheck(G, null)?.type, "offer");
    p.history = [season(G, { g: 140, pa: 600, ab: 520, h: 170, hr: 30, bb: 70 })];
    equal(retirementCheck(G, null), null, "OPSが高いのに勧められた");
    p.history = [season(G, { g: 10, pa: 30, ab: 28, h: 10 })];
    equal(retirementCheck(G, null)?.type, "offer", "出場が少ないのに勧められない");
    p.age = R.offerAge - 1;
    equal(retirementCheck(G, null), null, "若いのに勧められた");
  },

  "戦力外：育成のまま決まった年数を過ぎる／2年続けて一軍出場なし": () => {
    const G = newCareer("ret3", { ...HERO, draftClass: "ikusei" });
    const p = heroOf(G);
    ok(p.ikusei, "育成で入団していない");
    p.joinedYear = G.L.year - R.ikuseiLastYears + 1;
    equal(retirementCheck(G, null)?.type, "released");
    const H = newCareer("ret4", HERO);
    const q = heroOf(H);
    q.age = R.noGamesMinAge;
    q.history = [season(H, { g: 0 }), season(H, { g: 0 })];
    equal(retirementCheck(H, null)?.type, "released");
    q.age = R.noGamesMinAge - 1;
    ok(retirementCheck(H, null)?.type !== "released", "若いのに戦力外");
  },

  "引退すると通算成績と称号がまとまり、セーブにも残る": () => {
    const G = newCareer("ret5", HERO);
    for (let i = 0; i < weeksPerYear(); i++) advanceWeek(G, { action: "rest" });
    const r = chooseRetire(G, "テスト", 23);
    ok(G.retired);
    equal(r.age, 23);
    equal(r.years, heroOf(G).history.length);
    ok(r.honor && !/undefined|NaN|null/.test(r.honor));
    const H = deserialize(serialize(G));
    ok(H.retired && H.retirement.honor === r.honor, "セーブで引退が消えた");
  },

  "称号：いちばん目立つ実績から選ぶ": () => {
    ok(honorTitle({ h: 2100, hr: 100, g: 2000 }, {}, 18).includes("2100安打"));
    ok(honorTitle({ h: 2100, hr: 520, g: 2000 }, {}, 18).includes("520本塁打"));
    ok(honorTitle({ h: 500, hr: 10, g: 600 }, { MVP: 3 }, 12).includes("MVP3回"));
    equal(honorTitle({ h: 0, g: 0 }, {}, 3), "夢を追いかけた野球人");
  },

  "ポスティング：条件を満たす主力だけ、1度だけ申し出られる": () => {
    const G = newCareer("post", HERO);
    const p = heroOf(G);
    p.age = CONFIG.posting.minAge + 2;
    p.joinedYear = G.L.year - CONFIG.posting.minYears;
    setAll(p, CONFIG.posting.minOverall + 2);
    p.life.status = "core";
    ok(canAskPosting(G), "条件を満たしているのに申し出られない");
    p.life.status = "bench";
    ok(!canAskPosting(G), "控えなのに申し出られる");
    p.life.status = "core";
    p.life.postingAsked = true;
    ok(!canAskPosting(G), "2回申し出られる");
  },
};
