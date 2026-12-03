import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { availableActions } from "../src/core/hero/week.js";
import { acceptMeet, declineMeet, dateGain, canPropose, propose, holdWedding, familyCost, familyFarewell, isMarried } from "../src/core/hero/family.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const V = CONFIG.life.love;
const hasAction = (p, G, id) => availableActions(p, G.week).find((x) => x.action.id === id).ok;
const meet = (p, trait = "gourmet") => { p.life.meetOffer = { name: "佐藤 陽菜", kind: "shop", trait }; return acceptMeet(p); };

export const tests = {
  "出会い：1年のうちにだいたい1回は知らせが来る": () => {
    let n = 0;
    for (let s = 0; s < 6; s++) {
      const G = newCareer(`fam-meet-${s}`, HERO);
      const p = heroOf(G);
      for (let w = 0; w < 41; w++) { advanceWeek(G, { action: "rest" }); if (p.life.meetOffer) { n++; declineMeet(p); } }
    }
    ok(n >= 3 && n <= 18, `6年で${n}回`);
  },

  "デート：相手がいるときだけ選べる。好きな行き先だと多く上がり、50で交際": () => {
    const G = newCareer("fam-date", HERO);
    const p = heroOf(G);
    p.life.money = 1000;
    ok(!hasAction(p, G, "date"), "相手がいないのに選べた");
    meet(p, "gourmet");
    ok(hasAction(p, G, "date"), "相手がいるのに選べない");
    ok(dateGain(p, "meal") > dateGain(p, "park"), "好きな行き先が効いていない");
    let started = false;
    for (let i = 0; i < 4 && !started; i++) started = advanceWeek(G, { action: "date", place: "meal" }).news.some((n) => n.text.includes("付き合う"));
    ok(started, "交際が始まらない");
    equal(p.life.partner.stage, "dating");
  },

  "交際：デートしないと親密度が下がり、0で自然消滅": () => {
    const G = newCareer("fam-decay", HERO);
    const p = heroOf(G);
    meet(p);
    p.life.partner.affinity = 5;
    let gone = false;
    for (let i = 0; i < 8 && !gone; i++) gone = advanceWeek(G, { action: "rest" }).news.some((n) => n.text.includes("途絶えた"));
    ok(gone, "消滅しない");
    equal(p.life.partner, null);
  },

  "プロポーズ → 結婚式：寮からマンションへ、家族の生活費、家族と過ごす行動、引退の言葉": () => {
    const G = newCareer("fam-wed", HERO);
    const p = heroOf(G);
    p.life.money = 5000;
    meet(p);
    Object.assign(p.life.partner, { stage: "dating", affinity: 100, weeks: V.proposeAfterWeeks });
    ok(canPropose(p), "プロポーズできない");
    const rng = Rng.fromSeed("fam");
    let r;
    for (let i = 0; i < 20; i++) { p.life.partner.affinity = 100; r = propose(p, "grand", rng); if (r.ok) break; }
    ok(r.ok, "うまくいかない");
    const text = holdWedding(G, "small");
    ok(text.includes("マンション"), "寮を出ていない");
    ok(isMarried(p), "結婚していない");
    equal(p.life.home, "mansion");
    equal(familyCost(p), CONFIG.life.family.livingPerMonth);
    ok(hasAction(p, G, "family") && !hasAction(p, G, "date"), "行動が切り替わっていない");
    ok(familyFarewell(p).includes("佐藤 陽菜"), "引退の言葉がない");
  },

  "子ども：結婚していると生まれ、最大3人": () => {
    const G = newCareer("fam-kids", HERO);
    const p = heroOf(G);
    p.life.spouse = { name: "佐藤 陽菜", kind: "shop", trait: "gourmet", year: 1 };
    p.life.children = [];
    const save = CONFIG.life.family.childChance;
    CONFIG.life.family.childChance = 1;
    CONFIG.life.family.childGapWeeks = 0;
    try {
      for (let i = 0; i < 6; i++) advanceWeek(G, { action: "rest" });
    } finally { CONFIG.life.family.childChance = save; CONFIG.life.family.childGapWeeks = 40; }
    equal(p.life.children.length, 3);
    equal(familyCost(p), CONFIG.life.family.livingPerMonth + 3 * CONFIG.life.family.perChildMonth);
  },
};
