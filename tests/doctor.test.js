import { CONFIG } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { serialize, deserialize } from "../src/core/save.js";
import {
  doctorCost,
  healedWeeksAfterDoctor,
  pendingDoctor,
  canAcceptDoctor,
  maybeOfferDoctor,
  answerDoctor,
  expireDoctorOffer,
} from "../src/core/hero/doctor.js";
import { sceneViewHtml } from "../src/ui/scene.js";
import { personSvg } from "../src/ui/people.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "架空 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };

function makeInjuredHero(seed, weeksLeft, salary = 1200, money = 3000) {
  const G = newCareer(seed, HERO);
  const p = heroOf(G);
  p.life.salary = salary;
  p.life.money = money;
  p.life.injuries = 1;
  p.life.injury = { id: "major", name: "重傷", weeksLeft, weeks: weeksLeft };
  p.injured = true;
  return { G, p };
}

export const tests = {
  "CONFIG.life.homesの短い紹介文とCONFIG.doctorが揃っている": () => {
    for (const home of CONFIG.life.homes) {
      ok(typeof home.intro === "string" && home.intro.trim().length > 0, `${home.id} に紹介文がない`);
      ok(!home.intro.includes("\n"), `${home.id} の紹介文が1行ではない`);
    }
    const D = CONFIG.doctor;
    equal(D.minWeeks, 8);
    equal(D.offerChance, 0.4);
    equal(D.costRate, 0.1);
    equal(D.minCost, 500);
    equal(D.successChance, 0.6);
  },

  "医師が出る条件：ケガなし・8週未満では出ず、8週以上なら設定確率で出る": () => {
    const G0 = newCareer("doc-none", HERO);
    equal(maybeOfferDoctor(heroOf(G0), Rng.fromSeed("d0"), CONFIG), null);

    const { p: pShort } = makeInjuredHero("doc-short", CONFIG.doctor.minWeeks - 1);
    equal(maybeOfferDoctor(pShort, Rng.fromSeed("d1"), CONFIG), null);
    equal(pendingDoctor(pShort), null);
    equal(pShort.life.injury.doctorChecked, true);

    let hits = 0;
    const N = 200;
    for (let i = 0; i < N; i++) {
      const { p } = makeInjuredHero(`doc-rate-${i}`, 12);
      const off = maybeOfferDoctor(p, Rng.fromSeed(`offer-${i}`), CONFIG, { year: 1, week: 10 });
      if (off) hits++;
    }
    ok(hits > 55 && hits < 105, `出現回数が想定外: ${hits}/${N}`);
  },

  "費用計算：年俸の10%（最低500万円）で、お金が足りないと受けられず断るだけ": () => {
    const { p: pLow } = makeInjuredHero("doc-low", 10, 1200, 300);
    equal(doctorCost(pLow), 500);
    const { p: pHigh } = makeInjuredHero("doc-high", 10, 20000, 1500);
    equal(doctorCost(pHigh), 2000);

    // 強制出現させて所持金不足を確認
    const { G, p } = makeInjuredHero("doc-poor", 10, 10000, 400);
    let offer = null;
    for (let i = 0; !offer; i++) {
      p.life.injury.doctorChecked = false;
      offer = maybeOfferDoctor(p, Rng.fromSeed(`hit-${i}`), CONFIG);
    }
    equal(offer.cost, 1000);
    const can = canAcceptDoctor(p);
    equal(can.ok, false);
    equal(can.reason, "お金が足りない");

    let threw = false;
    try {
      answerDoctor(G, "accept");
    } catch {
      threw = true;
    }
    ok(threw, "お金不足でもacceptが通ってしまった");
    equal(p.life.money, 400);
    equal(p.life.injury.weeksLeft, 10);

    // 断ることはできる
    const dec = answerDoctor(G, "decline");
    equal(dec.accepted, false);
    equal(p.life.money, 400);
    equal(p.life.injury.weeksLeft, 10);
    equal(pendingDoctor(p), null);
  },

  "成功なら残り週が半分（切り上げ）・失敗なら変わらずお金だけかかり、能力は上げない": () => {
    equal(healedWeeksAfterDoctor(8), 4);
    equal(healedWeeksAfterDoctor(9), 5);
    equal(healedWeeksAfterDoctor(15), 8);
    equal(healedWeeksAfterDoctor(1), 1);

    // 成功・失敗それぞれの乱数を探す
    let succSeed = null;
    let failSeed = null;
    for (let i = 0; i < 100 && (!succSeed || !failSeed); i++) {
      const s = `ans-${i}`;
      if (Rng.fromSeed(s).chance(CONFIG.doctor.successChance)) {
        if (!succSeed) succSeed = s;
      } else if (!failSeed) {
        failSeed = s;
      }
    }
    ok(succSeed && failSeed, "成功/失敗のシードが見つからない");

    // 成功ケース（残り9週 → 5週）
    const sCase = makeInjuredHero("doc-succ", 9, 8000, 3000);
    const abBefore = { ...sCase.p.ab };
    const potBefore = { ...sCase.p.pot };
    sCase.p.life.doctorOffer = { pending: true, cost: 800, injuryName: "重傷", weeksBefore: 9 };
    const rOk = answerDoctor(sCase.G, "accept", Rng.fromSeed(succSeed));
    equal(rOk.accepted, true);
    equal(rOk.success, true);
    equal(sCase.p.life.injury.weeksLeft, 5);
    equal(sCase.p.life.money, 2200);
    equal(JSON.stringify(sCase.p.ab), JSON.stringify(abBefore));
    equal(JSON.stringify(sCase.p.pot), JSON.stringify(potBefore));
    ok(!rOk.news[0].text.includes("手術") && !rOk.news[0].text.includes("博士"), "禁止ワードが含まれている");

    // 失敗ケース（残り9週 → 9週のまま、お金だけ消費）
    const fCase = makeInjuredHero("doc-fail", 9, 8000, 3000);
    const fAbBefore = { ...fCase.p.ab };
    fCase.p.life.doctorOffer = { pending: true, cost: 800, injuryName: "重傷", weeksBefore: 9 };
    const rNg = answerDoctor(fCase.G, "accept", Rng.fromSeed(failSeed));
    equal(rNg.accepted, true);
    equal(rNg.success, false);
    equal(fCase.p.life.injury.weeksLeft, 9);
    equal(fCase.p.life.money, 2200);
    equal(JSON.stringify(fCase.p.ab), JSON.stringify(fAbBefore));
  },

  "1回のケガで1回まで（ハズレ後・回答後は再出現せず、別の大ケガでは再び判定される）": () => {
    const { G, p } = makeInjuredHero("doc-once", 20, 6000, 5000);

    // まずハズレ乱数で1回判定すると、その後当たり乱数を渡しても同じケガでは出ない
    let missSeed = null;
    let hitSeed = null;
    for (let i = 0; i < 100 && (!missSeed || !hitSeed); i++) {
      const s = `m-${i}`;
      if (Rng.fromSeed(s).chance(CONFIG.doctor.offerChance)) hitSeed = hitSeed || s;
      else missSeed = missSeed || s;
    }
    equal(maybeOfferDoctor(p, Rng.fromSeed(missSeed), CONFIG), null);
    equal(maybeOfferDoctor(p, Rng.fromSeed(hitSeed), CONFIG), null);

    // 新しいケガにして成功後、残り週数がまだ8週以上（20→10）あっても再出現しない
    p.life.injury = { id: "major", name: "重傷", weeksLeft: 20, weeks: 20 };
    p.life.injuries = 2;
    const off = maybeOfferDoctor(p, Rng.fromSeed(hitSeed), CONFIG);
    ok(off !== null, "2回目の別のケガでも案内が出ない");

    let succSeed = null;
    for (let i = 0; i < 50; i++) {
      if (Rng.fromSeed(`s-${i}`).chance(CONFIG.doctor.successChance)) { succSeed = `s-${i}`; break; }
    }
    answerDoctor(G, "accept", Rng.fromSeed(succSeed));
    equal(p.life.injury.weeksLeft, 10);
    equal(maybeOfferDoctor(p, Rng.fromSeed(hitSeed), CONFIG), null);
  },

  "週の進行で案内が出て、答えずに次の週へ進むと期限切れになり再出現しない": () => {
    // 大ケガで doctorOffer が出る週を再現する
    const { G, p } = makeInjuredHero("doc-week", 16, 10000, 5000);
    let hitSeed = null;
    for (let i = 0; i < 50; i++) {
      if (Rng.fromSeed(`w-${i}`).chance(CONFIG.doctor.offerChance)) { hitSeed = `w-${i}`; break; }
    }
    maybeOfferDoctor(p, Rng.fromSeed(hitSeed), CONFIG, { year: G.L.year, week: G.week });
    ok(pendingDoctor(p) !== null, "案内が待機中ではない");

    // 答えずに1週進めると期限切れになり、同じケガの残り15週でも再出現しない
    const s = advanceWeek(G, { action: "rest" });
    equal(pendingDoctor(p), null);
    equal(p.life.injury.weeksLeft, 15);
    ok(s.news.some((n) => n.type === "doctor" && n.text.includes("期限")), "期限切れニュースがない");
    equal(expireDoctorOffer(p).length, 0);
  },

  "古いセーブ互換：新フィールドなしのセーブや案内中のセーブも壊れず読み込める": () => {
    const G = newCareer("doc-save", HERO);
    const p = heroOf(G);
    p.life.injury = { id: "major", name: "重傷", weeksLeft: 10, weeks: 10 };
    p.injured = true;
    // doctorOffer なし・doctorChecked なしの古いケガ状態
    const loaded1 = deserialize(serialize(G));
    const p1 = heroOf(loaded1);
    equal(pendingDoctor(p1), null);
    equal(p1.life.injury.weeksLeft, 10);
    const s1 = advanceWeek(loaded1, { action: "rest" });
    equal(p1.life.injury.weeksLeft, 9);
    ok(s1.rep.forcedRest, "ケガ休養として進んでいない");

    // 案内中のセーブ往復
    p1.life.doctorOffer = { pending: true, cost: 500, injuryName: "重傷", weeksBefore: 9 };
    const loaded2 = deserialize(serialize(loaded1));
    ok(pendingDoctor(heroOf(loaded2))?.cost === 500, "案内がセーブ往復で消えた");

    // ケガが消えているのに doctorOffer だけ残っていたら migrate で片づく
    const p2 = heroOf(loaded2);
    p2.life.injury = null;
    p2.injured = false;
    const loaded3 = deserialize(serialize(loaded2));
    equal(heroOf(loaded3).life.doctorOffer, null);
  },

  "realtorShop(shop/viewing)とclinic(doctor)の挿絵と顔SVGが有効でID重複や球団名混入がない": () => {
    const sampleHero = {
      id: 1,
      name: "架空 翔",
      teamId: 2,
      number: 10,
      age: 24,
      role: "f",
      look: { gender: "male", bodyType: "normal", skinTone: "light", hairColor: "black", hairStyle: "short", eyes: "normal" },
      life: { condition: 3, home: "dorm" },
    };
    const cases = [
      { sceneId: "realtorShop", variant: "shop", people: [{ pos: "left", kind: "realtor", opts: { seed: "realtor-main", expression: "smile" } }, { pos: "right", kind: "hero", player: sampleHero }] },
      { sceneId: "realtorShop", variant: "viewing", people: [{ pos: "left", kind: "realtor", opts: { seed: "realtor-main", expression: "smile" } }, { pos: "right", kind: "hero", player: sampleHero }] },
      { sceneId: "clinic", variant: null, people: [{ pos: "left", kind: "doctor", opts: { seed: "clinic-doctor", expression: "normal" } }, { pos: "right", kind: "hero", player: sampleHero }] },
    ];
    const ids = new Set();
    for (const c of cases) {
      const html = sceneViewHtml({ sceneId: c.sceneId, variant: c.variant, time: "day", teamId: 2, people: c.people });
      ok(html.includes('viewBox="0 0 640 360"'), `${c.sceneId} が16:9 SVGではない`);
      for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
        ok(!ids.has(m[1]), `SVG id 重複: ${m[1]}`);
        ids.add(m[1]);
      }
      for (const t of CONFIG.teams) {
        ok(!html.includes(t.city) && !html.includes(t.nickname), `SVGに球団名(${t.nickname})が入った`);
      }
    }
    ok(personSvg("realtor", { seed: "realtor-main", size: 48 }).includes("<svg"), "realtor 顔SVGが不正");
    ok(personSvg("doctor", { seed: "clinic-doctor", size: 48 }).includes("<svg"), "doctor 顔SVGが不正");
  },
};
