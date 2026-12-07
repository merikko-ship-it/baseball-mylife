import { Rng } from "../src/core/rng.js";
import { CONFIG } from "../src/core/config.js";
import { createLeague } from "../src/core/league/season.js";
import { rollPotential } from "../src/core/league/player.js";
import { createHero } from "../src/core/hero/create.js";
import {
  forteEligibleKeys, forteTag, forteGrowthMul, fortePotDelta, forteStartDelta, formatForteSummary,
} from "../src/core/hero/abilities.js";
import { playWeek, expectedGain } from "../src/core/hero/week.js";
import { finishWinter, weeklyEvents, eventRaise } from "../src/core/hero/events.js";
import { answerMountainCamp } from "../src/core/hero/mountainCamp.js";
import { decidePitchRole, blankLine } from "../src/core/hero/trust.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf } from "../src/core/career.js";
import { serialize, deserialize } from "../src/core/save.js";
import { ok, equal, deepEqual } from "./assert.js";

const BASE_HERO = { name: "山田 太郎", pos: "一塁手", hand: "右投右打", type: "contact", draftClass: "col1" };

function makeSameSeedHero(seed, extra = {}) {
  const rng = Rng.fromSeed(seed);
  const L = createLeague(rng);
  const p = createHero(L, rng, { ...BASE_HERO, ...extra });
  return { L, rng, p };
}

export const tests = {
  "得意・苦手で初期能力・伸びしろ・potentialMinRoom・上限下限が設定どおり": () => {
    const F = CONFIG.hero.forte;
    // 同じシード（hs1 は能力48・素質62〜87なので potentialMinRoom の底上げに掛かりにくい）で forte あり／なしを比較
    const base = makeSameSeedHero("forte-cmp-1", { draftClass: "hs1" }).p;
    const spec = makeSameSeedHero("forte-cmp-1", { draftClass: "hs1", forte: { strong: ["power"], weak: ["speed", "fielding"] } }).p;

    deepEqual(spec.forte, { strong: ["power"], weak: ["speed", "fielding"] });
    equal(spec.ab.power, Math.min(95, base.ab.power + F.strongStart));
    equal(spec.ab.speed, Math.max(CONFIG.ability.min, base.ab.speed + F.weakStart));
    equal(spec.ab.fielding, Math.max(CONFIG.ability.min, base.ab.fielding + F.weakStart));
    equal(spec.ab.contact, base.ab.contact);

    // 苦手2つなので得意の伸びしろは +10 + 5*2 = +20、苦手は -15（potentialMinRoom なし）
    equal(fortePotDelta(spec.forte, "power"), F.strongPot + 2 * F.weakBonusPerWeak);
    equal(fortePotDelta(spec.forte, "speed"), F.weakPot);
    const cap = spec.gtype === "genius" ? CONFIG.genius.potentialCap : 99;
    ok(base.pot.power > base.ab.power + CONFIG.hero.potentialMinRoom, "比較シードが底上げに掛かっている");
    equal(spec.pot.power, Math.min(cap, base.pot.power + 20));

    // 苦手は potentialMinRoom(5) が効かず、初期能力と同じ値（残0）まで下がり得る
    let sawNoMinRoom = false;
    for (let i = 0; i < 40; i++) {
      const { p } = makeSameSeedHero(`weak-minroom-${i}`, { draftClass: "corpHigh", forte: { strong: [], weak: ["speed"] } });
      if (p.pot.speed < p.ab.speed + CONFIG.hero.potentialMinRoom) {
        sawNoMinRoom = true;
        ok(p.pot.speed >= p.ab.speed, "伸びしろは初期能力未満にはならない");
        break;
      }
    }
    ok(sawNoMinRoom, "苦手の伸びしろに potentialMinRoom が掛かっていない例が見つからない");
  },

  "苦手1つごとに得意の伸びしろが +5 ずつ増える": () => {
    const F = CONFIG.hero.forte;
    equal(fortePotDelta({ strong: ["power"], weak: [] }, "power"), F.strongPot);
    equal(fortePotDelta({ strong: ["power"], weak: ["speed"] }, "power"), F.strongPot + F.weakBonusPerWeak);
    equal(fortePotDelta({ strong: ["power"], weak: ["speed", "fielding"] }, "power"), F.strongPot + 2 * F.weakBonusPerWeak);

    // 99 に届かない素質のシードで比較
    let checked = false;
    for (let i = 0; i < 30; i++) {
      const p0 = makeSameSeedHero(`bonus-${i}`, { draftClass: "hsLow", forte: { strong: ["power"], weak: [] } }).p;
      const p1 = makeSameSeedHero(`bonus-${i}`, { draftClass: "hsLow", forte: { strong: ["power"], weak: ["speed"] } }).p;
      const p2 = makeSameSeedHero(`bonus-${i}`, { draftClass: "hsLow", forte: { strong: ["power"], weak: ["speed", "fielding"] } }).p;
      if (p2.pot.power < 95) {
        equal(p1.pot.power - p0.pot.power, F.weakBonusPerWeak);
        equal(p2.pot.power - p0.pot.power, 2 * F.weakBonusPerWeak);
        checked = true;
        break;
      }
    }
    ok(checked, "上限に届かない比較用シードが見つからない");
  },

  "得意・苦手で練習の伸びとイベントの伸び（ウインター・覚醒・特訓・海外自主トレ）の倍率が設定どおり": () => {
    const F = CONFIG.hero.forte;
    const makeReady = (forte) => {
      const { rng, p } = makeSameSeedHero("gain-test", { forte });
      p.age = 28; // 年齢制限を外す
      for (const k of CONFIG.ability.keys) { p.ab[k] = 40; p.pot[k] = 95; }
      return { rng, p };
    };
    const pNone = makeReady({ strong: [], weak: [] });
    const pStrong = makeReady({ strong: ["power", "contact"], weak: [] });
    const pWeak = makeReady({ strong: [], weak: ["power", "contact"] });

    // expectedGain の倍率
    const gNone = expectedGain(pNone.p, "slugging", { week: 0 }).power;
    const gStrong = expectedGain(pStrong.p, "slugging", { week: 0 }).power;
    const gWeak = expectedGain(pWeak.p, "slugging", { week: 0 }).power;
    ok(Math.abs(gStrong / gNone - F.strongGrowthMul) < 1e-9, `得意倍率 ${gStrong / gNone}`);
    ok(Math.abs(gWeak / gNone - F.weakGrowthMul) < 1e-9, `苦手倍率 ${gWeak / gNone}`);

    // playWeek の実際の伸び
    const rN = playWeek(pNone.p, Rng.fromSeed("w"), { week: 0, action: "slugging" });
    const rS = playWeek(pStrong.p, Rng.fromSeed("w"), { week: 0, action: "slugging" });
    const rW = playWeek(pWeak.p, Rng.fromSeed("w"), { week: 0, action: "slugging" });
    ok(Math.abs(rS.equiv.power / rN.equiv.power - F.strongGrowthMul) < 1e-9);
    ok(Math.abs(rW.equiv.power / rN.equiv.power - F.weakGrowthMul) < 1e-9);

    // ウインターリーグ（finishWinter）
    const wN = makeReady({ strong: [], weak: [] }).p;
    const wSW = makeReady({ strong: ["power"], weak: ["speed"] }).p;
    wN.life.winter = { weeksLeft: 0, keys: ["power", "speed"], score: 10 };
    wSW.life.winter = { weeksLeft: 0, keys: ["power", "speed"], score: 10 };
    finishWinter(wN);
    finishWinter(wSW);
    ok(Math.abs((wSW.ab.power - 40) / (wN.ab.power - 40) - F.strongGrowthMul) < 1e-9, "ウインター得意倍率");
    ok(Math.abs((wSW.ab.speed - 40) / (wN.ab.speed - 40) - F.weakGrowthMul) < 1e-9, "ウインター苦手倍率");

    // 覚醒（awaken）
    const G0 = newCareer("aw-forte", { ...BASE_HERO, forte: { strong: [], weak: [] } });
    const G1 = newCareer("aw-forte", { ...BASE_HERO, forte: { strong: ["power"], weak: ["speed"] } });
    const h0 = heroOf(G0), h1 = heroOf(G1);
    for (const h of [h0, h1]) {
      for (const k of CONFIG.ability.keys) { h.ab[k] = 40; h.pot[k] = 60; }
      h.pot.power = 85; h.pot.speed = 85; // 覚醒対象がこの2項目になるよう残りを大きく
      h.life.awake = { gauge: 100, count: 0 };
    }
    const pf = { active: { ...blankLine(), clutch: 1 }, farm: blankLine(), ex: blankLine(), post: blankLine(), allStar: blankLine() };
    const ev0 = weeklyEvents(G0, { action: "rest" }, pf, weekInfo(12), Rng.fromSeed("aw-cmp"));
    const ev1 = weeklyEvents(G1, { action: "rest" }, pf, weekInfo(12), Rng.fromSeed("aw-cmp"));
    ok(ev0.awakening && ev1.awakening, "覚醒が発生していない");
    ok(Math.abs((h1.ab.power - 40) / (h0.ab.power - 40) - F.strongGrowthMul) < 1e-9, "覚醒の得意倍率");
    ok(Math.abs((h1.ab.speed - 40) / (h0.ab.speed - 40) - F.weakGrowthMul) < 1e-9, "覚醒の苦手倍率");

    // 海外自主トレ（eventRaise）と秘境の特訓
    const e0 = makeReady({ strong: [], weak: [] }).p;
    const e1 = makeReady({ strong: ["power"], weak: ["speed"] }).p;
    ok(Math.abs(eventRaise(e1, "power", 5) / eventRaise(e0, "power", 5) - F.strongGrowthMul) < 1e-9);
    ok(Math.abs(eventRaise(e1, "speed", 5) / eventRaise(e0, "speed", 5) - F.weakGrowthMul) < 1e-9);

    const mc0 = makeReady({ strong: [], weak: [] }).p;
    const mc1 = makeReady({ strong: ["power"], weak: [] }).p;
    for (const m of [mc0, mc1]) {
      for (const k of CONFIG.ability.keys) m.ab[k] = 90;
      m.ab.power = 40; m.pot.power = 95;
      m.life.mountainCampOffer = { pending: true, year: 1, week: phaseWeek("offseason", 1) };
    }
    const mr0 = answerMountainCamp(mc0, { choice: "accept" }, Rng.fromSeed("mc-ok"));
    const mr1 = answerMountainCamp(mc1, { choice: "accept" }, Rng.fromSeed("mc-ok"));
    if (mr0.success && mr0.reward === "ability" && mr1.success && mr1.reward === "ability") {
      ok(Math.abs(mr1.gain / mr0.gain - F.strongGrowthMul) < 1e-9, "秘境の特訓の得意倍率");
    }
  },

  "同じ能力を両方に選べない・精神は対象外・各2個まで": () => {
    ok(!forteEligibleKeys("f").includes("mental"), "野手候補に精神が入っている");
    ok(!forteEligibleKeys("p").includes("mental"), "投手候補に精神が入っている");
    equal(forteEligibleKeys("f").length, 5);
    equal(forteEligibleKeys("p").length, 4);

    const rng = Rng.fromSeed("bad-forte");
    const L = createLeague(rng);
    const expectError = (forte, label) => {
      let threw = false;
      try { createHero(L, rng, { ...BASE_HERO, forte }); } catch { threw = true; }
      ok(threw, `${label} が通ってしまった`);
    };
    expectError({ strong: ["power"], weak: ["power"] }, "同じ能力を両方");
    expectError({ strong: ["mental"], weak: [] }, "精神を得意");
    expectError({ strong: [], weak: ["mental"] }, "精神を苦手");
    expectError({ strong: ["contact", "power", "speed"], weak: [] }, "得意3個");
    expectError({ strong: [], weak: ["speed", "arm", "fielding"] }, "苦手3個");
    expectError({ strong: ["velocity"], weak: [] }, "野手に投手能力");
  },

  "投手のスタミナ苦手は下限35がかからず、中継ぎ・抑え向きになる": () => {
    let sawBelow35 = false;
    for (let i = 0; i < 40; i++) {
      const rng = Rng.fromSeed(`pit-weak-sta-${i}`);
      const L = createLeague(rng);
      const p = createHero(L, rng, {
        role: "p",
        name: "救援 太郎",
        hand: "右投右打",
        type: "fastball",
        draftClass: "ikusei",
        age: 18,
        forte: { strong: ["velocity", "breaking"], weak: ["stamina"] },
      });
      if (p.ab.stamina < 35 && p.pot.stamina < 35) {
        sawBelow35 = true;
        equal(decidePitchRole(p), "rp");
        break;
      }
    }
    ok(sawBelow35, "スタミナ苦手の育成投手で35未満にならない");
  },

  "古いセーブ（forte なし）で落ちずに補完・動作する": () => {
    const G = newCareer("old-forte", BASE_HERO);
    const raw = JSON.parse(serialize(G));
    delete raw.L.players[raw.heroId].forte;
    const restored = deserialize(JSON.stringify(raw));
    const p = heroOf(restored);
    deepEqual(p.forte, { strong: [], weak: [] });
    equal(forteTag(p, "power"), null);
    equal(forteGrowthMul(p, "power"), 1);

    // 実行時に p.forte が消えていても落ちずに倍率 1 で動く
    delete p.forte;
    const e = expectedGain(p, "batting", { week: 0 });
    ok(e.contact > 0);
    p.life.winter = { weeksLeft: 0, keys: ["contact", "power"], score: 8 };
    const wNews = finishWinter(p);
    ok(wNews.length >= 1);
  },

  "実在データ用 rollPotential は realPotentialSd を渡すと従来のばらつきを使う": () => {
    const g = CONFIG.league.generate;
    equal(g.potentialSd, 7);
    equal(g.realPotentialSd, 3);
    equal(CONFIG.hero.potentialSpread, 10);
    const a = rollPotential(Rng.fromSeed("rp"), 60, 24, "normal", CONFIG, { sd: g.realPotentialSd });
    const b = rollPotential(Rng.fromSeed("rp"), 60, 24, "normal", {
      ...CONFIG,
      league: { ...CONFIG.league, generate: { ...g, potentialSd: 3 } },
    });
    equal(a, b);
  },

  "作成画面のひとこと（formatForteSummary）が設定どおり": () => {
    ok(formatForteSummary({ strong: [], weak: [] }, "f").includes("得意・苦手なし"));
    equal(formatForteSummary({ strong: ["power"], weak: [] }, "f"), "得意：パワー（強化費用 -20%）");
    equal(formatForteSummary({ strong: ["power"], weak: ["speed", "fielding"] }, "f"), "得意：パワー（強化費用 -20%）／苦手：走力・守備力（強化費用 +25%）");
    ok(formatForteSummary({ strong: [], weak: ["stamina"] }, "p").includes("苦手：スタミナ（強化費用 +25%）"));
  },
};
