import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf, startWeek, finishWeek, buildLabWeekStats } from "../src/core/career.js";
import { deserialize, serialize } from "../src/core/save.js";
import { addExp, calcAbilityCost } from "../src/core/hero/upgrade.js";
import { effectiveFielding } from "../src/core/league/lineup.js";
import {
  ensurePhase3,
  getCraftGearBonus,
  startLabAnalysis,
  startLabMission,
  advanceLabMission,
  investLab,
  execLabSpecial,
  gatherCraftMaterial,
  craftOrUpgradeGear,
} from "../src/core/hero/hobbyCraftLab.js";
import { cityPrefId, getPrefConfig, getTownState } from "../src/core/hero/outing.js";
import { phase3Screen, phase3TourneyWeek, hasActedPhase3ThisWeek } from "../src/ui/screens/hobbyCraftLabHost.js";
import { ok, equal } from "./assert.js";

const HERO_F = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1", teamId: 5 };
const HERO_P = { name: "佐藤 剛", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1", teamId: 0 };

export const tests = {
  "ensurePhase3を2回呼んでも結果が変わらない": () => {
    const hero = { id: 12, life: {} };
    const r1 = Rng.fromSeed("p3-12");
    ensurePhase3(hero, CONFIG, () => r1.next());
    const snap1 = JSON.stringify({ hobbies: hero.life.hobbies, craft: hero.life.craft, lab: hero.life.lab, trophyShelf: hero.life.trophyShelf });

    const r2 = Rng.fromSeed("p3-12");
    ensurePhase3(hero, CONFIG, () => r2.next());
    const snap2 = JSON.stringify({ hobbies: hero.life.hobbies, craft: hero.life.craft, lab: hero.life.lab, trophyShelf: hero.life.trophyShelf });

    equal(snap1, snap2);
    equal(Object.keys(hero.life.craft.workshops).length, 3);
    equal(Array.isArray(hero.life.gear), false); // 既存 life.gear と別領域
  },

  "migrateがゲーム本体のrngを消費せずフェーズ3項目を補完する": () => {
    const G = newCareer("p3-migrate", HERO_F);
    const raw = JSON.parse(serialize(G));
    const h = raw.L.players[raw.heroId];
    delete h.life.hobbies;
    delete h.life.craft;
    delete h.life.lab;
    delete h.life.trophyShelf;
    delete h.life.lastTourneyYear;

    const rngBefore = JSON.stringify(raw.rng);
    const restored = deserialize(JSON.stringify(raw));
    equal(JSON.stringify(restored.rng.getState()), rngBefore, "migrateがゲーム本体のrngを消費した");

    const rp = heroOf(restored);
    ok(rp.life.craft && Object.keys(rp.life.craft.workshops).length === 3);
    ok(rp.life.lab && Array.isArray(rp.life.lab.completedMissions));
    // 2回deserializeしても同じ職人データになる
    const restored2 = deserialize(JSON.stringify(raw));
    equal(JSON.stringify(heroOf(restored2).life.craft), JSON.stringify(rp.life.craft));
  },

  "addExpに研究所の動作解析倍率と工房道具のexpMulが掛かる": () => {
    const G = newCareer("p3-exp", HERO_F);
    const p = heroOf(G);
    p.life.money = 5000;
    p.life.exp = { str: 0, agi: 0, brk: 0, tec: 0, mnt: 0 };

    // 動作解析（tec +35%）
    const aRes = startLabAnalysis(p, "tec", G.L.year, CONFIG);
    equal(aRes.ok, true);
    const g1 = addExp(p, { tec: 100, mnt: 100 }, 1, CONFIG);
    equal(g1.tec, 135);
    equal(g1.mnt, 100);

    // 工房の本物バットⅠ（expMul +0.05）を重ねると tec = 100 * 1.05 * 1.35 = 142, mnt = 105
    p.life.craft.workshops.bat.isFake = false;
    gatherCraftMaterial(p, "wood", "donate", CONFIG);
    const cRes = craftOrUpgradeGear(p, "bat", CONFIG, () => 0.5);
    equal(cRes.ok, true);
    equal(getCraftGearBonus(p, CONFIG).expMul, 0.05);

    const g2 = addExp(p, { tec: 100, mnt: 100 }, 1, CONFIG);
    equal(g2.tec, 142);
    equal(g2.mnt, 105);
  },

  "工房の道具補正でp.abが変わらず、守備計算にだけ乗る": () => {
    const G = newCareer("p3-craft-ab", HERO_F);
    const p = heroOf(G);
    const abBefore = { ...p.ab };
    const defBefore = effectiveFielding(p, p.pos, CONFIG);

    p.life.money = 5000;
    p.life.craft.workshops.bat.isFake = false;
    p.life.craft.workshops.glove.isFake = false;
    gatherCraftMaterial(p, "wood", "donate", CONFIG);
    gatherCraftMaterial(p, "leather", "donate", CONFIG);
    craftOrUpgradeGear(p, "bat", CONFIG, () => 0.5);
    craftOrUpgradeGear(p, "glove", CONFIG, () => 0.5);

    const gb = getCraftGearBonus(p, CONFIG);
    equal(gb.abBonus.power, 2);
    equal(gb.abBonus.contact, 1);
    equal(gb.abBonus.fielding, 2);
    equal(JSON.stringify(p.ab), JSON.stringify(abBefore), "p.abが書き換わってしまった");
    equal(effectiveFielding(p, p.pos, CONFIG), defBefore + 2);
  },

  "advanceLabMissionがws.perfから作ったweekStatsで進み、達成で極意特能と栄光のかけら（大）を得る": () => {
    // 野手：active + post + intl の h が集計され、so は入らない
    const Gf = newCareer("p3-mission-f", HERO_F);
    const pf = heroOf(Gf);
    pf.life.money = 5000;
    pf.skills.spray = true; // hitArtist（hokkaido）の下位特能
    investLab(pf, "hokkaido", 2000, CONFIG);
    const mResF = startLabMission(pf, "hokkaido", "hitArtist", CONFIG);
    equal(mResF.ok, true);

    const fStats = buildLabWeekStats(pf, {
      active: { h: 10, hr: 1, so: 5 },
      farm: { h: 99, hr: 9, so: 0 },
      ex: { h: 99, hr: 9, so: 0 },
      post: { h: 5, hr: 0, so: 2 },
      intl: { h: 3, hr: 1, so: 1 },
    });
    equal(fStats.hits, 18);
    equal(fStats.so, undefined);

    const gloryBefore = pf.life.shards.glory.l;
    const compF = advanceLabMission(pf, fStats, CONFIG);
    equal(compF.completed, true);
    equal(pf.skills.hitArtist, true);
    equal(pf.life.shards.glory.l, gloryBefore + 1);

    // 投手：active + post + intl の so が集計される
    const Gp = newCareer("p3-mission-p", HERO_P);
    const pp = heroOf(Gp);
    pp.life.money = 5000;
    pp.skills.grit = "A"; // ironSoul（fukuoka）の下位特能（grade型）
    investLab(pp, "fukuoka", 2000, CONFIG);
    const mResP = startLabMission(pp, "fukuoka", "ironSoul", CONFIG);
    equal(mResP.ok, true);

    const pStats = buildLabWeekStats(pp, {
      active: { so: 12, w: 1 },
      farm: { so: 50, w: 3 },
      post: { so: 5, w: 1 },
      intl: { so: 3, w: 0 },
    });
    equal(pStats.so, 20);
    equal(pStats.wins, 2);

    const compP = advanceLabMission(pp, pStats, CONFIG);
    equal(compP.completed, true);
    equal(pp.skills.ironSoul, true);
  },

  "finishWeekが動作解析とミッション期限を進め、全国大会週換算と12球団ID解決が動く": () => {
    const G = newCareer("p3-week", HERO_F);
    const p = heroOf(G);
    p.life.money = 5000;
    startLabAnalysis(p, "str", G.L.year, CONFIG);
    equal(p.life.lab.analysisWeeks, 10);

    startWeek(G, { action: "rest" });
    finishWeek(G, CONFIG);
    equal(p.life.lab.analysisWeeks, 9);

    // 全12球団から街ID・設定が解決できる
    const seen = new Set();
    for (const t of CONFIG.teams) {
      const prefId = cityPrefId(t.id, CONFIG);
      seen.add(prefId);
      const pref = getPrefConfig(prefId, CONFIG);
      ok(typeof pref.name === "string" && pref.name.length > 0);
      equal(pref.labSkills.length, 3);
      for (const sid of pref.labSkills) {
        const def = CONFIG.skills.defs.find((d) => d.id === sid);
        ok(def && def.kind === "super", `不明な極意特能: ${sid}`);
      }
    }
    equal(seen.size, 12);
    equal(getTownState(p, "shizuoka").lv, 1);

    // 年の最後の5週が 40〜44 に換算される
    const totalW = weeksPerYear(CONFIG);
    equal(phase3TourneyWeek(totalW - 5, CONFIG), 40);
    equal(phase3TourneyWeek(totalW - 1, CONFIG), 44);
    equal(hasActedPhase3ThisWeek(p, G.L.year, G.week), false);
    p.life.p3ActWeek = { year: G.L.year, week: G.week };
    equal(hasActedPhase3ThisWeek(p, G.L.year, G.week), true);
  },

  "趣味を遊んだときのメッセージに獲得経験点（技+○など）が含まれる": async () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    class MockNode {
      constructor() { this.childNodes = []; }
      append(...items) { this.childNodes.push(...items); }
    }
    class MockEl extends MockNode {
      constructor(tag) {
        super();
        this.tagName = String(tag).toUpperCase();
        this.innerHTML = "";
        this.listeners = new Map();
      }
      setAttribute() {}
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type).add(fn);
      }
      async dispatchClick(target) {
        const s = this.listeners.get("click");
        if (!s) return;
        for (const fn of [...s]) await fn({ target });
      }
    }
    globalThis.Node = MockNode;
    globalThis.document = { createElement: (t) => new MockEl(t), createTextNode: (t) => t };
    try {
      const G = newCareer("p3-hobby-msg", HERO_F);
      const p = heroOf(G);
      p.life.money = 500;
      const app = { S: { G, settings: { speed: "fast" } }, go() {}, refresh() {}, save: async () => {} };
      const view = phase3Screen(app);
      const target = { disabled: false, dataset: { p3HobbyPlay: "darts" }, closest: (s) => (s === "button" ? target : null) };
      await view.body[0].dispatchClick(target);
      const toast = app.S.p3Ui?.toast || "";
      ok(toast.includes("ダーツ") && toast.includes("技+") && toast.includes("心+"), `趣味メッセージに経験点がない: ${toast}`);
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node;
      else globalThis.Node = prevNode;
    }
  },

  "限界突破で80以上の能力強化費用が下がり、極限理論が永続経験点アップに効く（古いセーブ互換あり）": () => {
    const G = newCareer("p3-limit-break", HERO_F);
    const p = heroOf(G);
    p.forte = { strong: [], weak: [] };
    p.life.money = 100000;
    const sumExp = (e) => Object.values(e).reduce((a, b) => a + b, 0);
    const lbMul = CONFIG.lifeSystems.lab.potLimitBreakCostMul;
    const extBoost = CONFIG.lifeSystems.lab.extremeTheoryExpBoost;

    p.ab.contact = 79;
    const before79 = sumExp(calcAbilityCost(p, "contact", CONFIG));
    p.ab.contact = 80;
    const before80 = sumExp(calcAbilityCost(p, "contact", CONFIG));
    p.ab.contact = 90;
    const before90 = sumExp(calcAbilityCost(p, "contact", CONFIG));

    const homePref = cityPrefId(p.teamId, CONFIG);
    investLab(p, homePref, CONFIG.lifeSystems.lab.homeBreakthroughInvest, CONFIG);
    const res = execLabSpecial(p, homePref, "pot", G.L.year, CONFIG, () => 0.5);
    equal(res.ok, true);
    equal(p.life.lab.potUnlocked, true);
    ok(res.msg.includes("80を超える能力") && !res.msg.includes("伸びしろ") && !res.msg.includes("170km/h"));

    p.ab.contact = 79;
    equal(sumExp(calcAbilityCost(p, "contact", CONFIG)), before79, "80未満の費用が変わった");
    p.ab.contact = 80;
    equal(sumExp(calcAbilityCost(p, "contact", CONFIG)), Math.round(before80 * lbMul), "80の費用が設定倍率にならない");
    p.ab.contact = 90;
    equal(sumExp(calcAbilityCost(p, "contact", CONFIG)), Math.round(before90 * lbMul), "90の費用が設定倍率にならない");

    // 極限トレーニング理論
    const extRes = execLabSpecial(p, homePref, "extreme", G.L.year, CONFIG, () => 0.5);
    equal(extRes.ok, true);
    equal(p.life.expBoostPermanent, extBoost);
    p.life.exp = { str: 0, agi: 0, brk: 0, tec: 0, mnt: 0 };
    const gExt = addExp(p, { tec: 100 }, 1, CONFIG);
    equal(gExt.tec, Math.round(100 * (1 + extBoost)));

    // 古いセーブの potUnlocked: true を読み込んだケース
    const raw = JSON.parse(serialize(G));
    const restored = deserialize(JSON.stringify(raw));
    const rp = heroOf(restored);
    rp.forte = { strong: [], weak: [] };
    rp.ab.power = 85;
    const base85 = calcAbilityCost({ ab: { power: 85 }, forte: { strong: [], weak: [] }, life: { lab: { potUnlocked: false } } }, "power", CONFIG);
    const unlocked85 = calcAbilityCost(rp, "power", CONFIG);
    equal(sumExp(unlocked85), Math.round(sumExp(base85) * lbMul), "古いセーブのpotUnlocked:trueで倍率がかからない");
  },
};
