import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { Rng } from "../src/core/rng.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { newCareer, heroOf, startWeek, finishWeek, advanceWeek } from "../src/core/career.js";
import { serialize, deserialize } from "../src/core/save.js";
import { expectedGain, practiceWeek, finishHeroWeek } from "../src/core/hero/week.js";
import { weeklyTrust, blankLine } from "../src/core/hero/trust.js";
import { answerCaptainOffer } from "../src/core/hero/captain.js";
import { createIntlTournament, finalizeIntlTournament } from "../src/core/hero/intl.js";
import { hasLegendNote, answerMountainCamp } from "../src/core/hero/mountainCamp.js";
import { answerEncounter } from "../src/core/hero/encounters.js";
import { renderItemSvg } from "../src/ui/svgBridge.js";
import {
  ensureItems,
  hasKeyItem,
  getKeyItem,
  ownedKeyItems,
  giveKeyItem,
  removeKeyItem,
  consumableCount,
  canBuyConsumable,
  buyConsumable,
  canUseConsumable,
  hasUsableConsumable,
  useConsumable,
  activeEffects,
  itemGrowthMul,
  itemInjuryMul,
  itemTrustLossMul,
  itemMotivationDropMul,
  weeklyFanGift,
  buildTrophyShelf,
} from "../src/core/hero/items.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "架空 次郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const PITCHER = { name: "架空 三郎", pos: "投手", role: "p", hand: "右投右打", type: "fastball", draftClass: "col1" };

export const tests = {
  "古いセーブ互換：legendNote: true が items.key.legendNote へ移り、特訓で消費される": () => {
    const G = newCareer("items-legacy-note", HERO);
    const raw = JSON.parse(serialize(G));
    const rawHero = raw.L.players[raw.heroId];
    delete rawHero.life.items;
    rawHero.life.legendNote = true;

    const loaded = deserialize(JSON.stringify(raw));
    const p = heroOf(loaded);
    equal(hasLegendNote(p), true, "移行後の hasLegendNote が false");
    equal(hasKeyItem(p, "legendNote"), true, "items.key.legendNote に入っていない");
    ok(!("legendNote" in p.life), "古い legendNote プロパティが残っている");

    p.life.mountainCampOffer = { pending: true, year: 1, week: phaseWeek("offseason", 0), plan: { reward: "ability", key: "power", name: "パワー" } };
    answerMountainCamp(loaded, { choice: "accept", useNote: true }, Rng.fromSeed("legacy-use"));
    equal(hasLegendNote(p), false, "特訓使用後にノートが消えていない");
    equal(hasKeyItem(p, "legendNote"), false);
  },

  "大切な持ち物：重複しない受け取り・お知らせ・各種イベントと効果": () => {
    const G = newCareer("items-key", HERO);
    const p = heroOf(G);

    // 直接 giveKeyItem（重複は null）
    const n1 = giveKeyItem(G, "rookieBall", { from: "テスト" });
    ok(n1 && n1.type === "item" && n1.text.includes("初ヒットのボール"), "お知らせが返らない");
    equal(giveKeyItem(G, "rookieBall", { from: "重複" }), null, "重複時に null にならない");
    equal(ownedKeyItems(p).length, 1);

    // 主将の腕章：キャプテン就任で付与、信頼度低下幅 ×0.8
    p.age = 28;
    p.level = "active";
    p.life.status = "starter";
    p.life.trust = 85;
    p.life.captainOffer = { pending: true, year: 1, week: 0 };
    const capRes = answerCaptainOffer(G, "accept");
    ok(hasKeyItem(p, "captainBand"), "キャプテン就任で主将の腕章が付かない");
    ok(capRes.news.some((x) => x.type === "item" && x.itemId === "captainBand"), "腕章のお知らせがない");
    equal(itemTrustLossMul(p), 0.8);

    const pPlain = heroOf(newCareer("items-trust-plain", HERO));
    pPlain.life.trust = 60;
    p.life.trust = 60;
    const negPerf = { active: { ...blankLine(), pa: 20, ab: 20, h: 0, e: 2 } };
    const rep = { action: "rest", forcedRest: false, games: 0 };
    const info = weekInfo(10);
    const tPlain = weeklyTrust(pPlain, negPerf, rep, info);
    const tBand = weeklyTrust(p, negPerf, rep, info);
    ok(tPlain.delta < 0, "比較対象で信頼度が下がっていない");
    ok(tBand.delta > tPlain.delta, `腕章で低下幅が抑えられていない: plain=${tPlain.delta}, band=${tBand.delta}`);
    equal(tBand.delta, Math.round(tPlain.delta * 0.8 * 10) / 10);

    // 代表の金メダル：国際大会優勝で付与、やる気低下速度 ×0.8
    const intl = createIntlTournament(G);
    intl.heroSelected = true;
    intl.placement = "champion";
    const intlRes = finalizeIntlTournament(G, intl);
    ok(hasKeyItem(p, "intlMedal"), "国際大会優勝で代表の金メダルが付かない");
    ok(intlRes.news.some((x) => x.type === "item" && x.itemId === "intlMedal"));
    equal(itemMotivationDropMul(p), 0.8);

    const pHigh = heroOf(newCareer("items-motiv-plain", HERO));
    pHigh.life.motivation = 90;
    p.life.motivation = 90;
    pHigh.life.fatigue = 0;
    p.life.fatigue = 0;
    finishHeroWeek(pHigh, Rng.fromSeed("m-plain"), { action: "rest", forcedRest: false }, 0);
    finishHeroWeek(p, Rng.fromSeed("m-plain"), { action: "rest", forcedRest: false }, 0);
    ok(p.life.motivation > pHigh.life.motivation, `代表の金メダルでやる気低下が緩やかになっていない: plain=${pHigh.life.motivation}, medal=${p.life.motivation}`);

    // 日本一のリング：ポストシーズン優勝で1つ目だけ付与、伸び ×1.02
    G.week = phaseWeek("postseason", -1); // postseason 2週目
    startWeek(G, { action: "rest" });
    G.L.phase = "postseason";
    G.L.post = {
      done: true,
      champion: p.teamId,
      stage: "series",
      series: [{ stage: "series", winner: p.teamId }],
    };
    const postSum = finishWeek(G);
    ok(hasKeyItem(p, "championRing"), "日本一で日本一のリングが付かない");
    ok(postSum.news.some((x) => x.type === "item" && x.itemId === "championRing"));
    equal(itemGrowthMul(p), 1.02);
    // 2回目は増えない
    equal(giveKeyItem(G, "championRing", { from: "2度目" }), null);

    // removeKeyItem の確認
    ok(removeKeyItem(p, "championRing"));
    equal(hasKeyItem(p, "championRing"), false);
  },

  "大切な持ち物：初ヒット・初勝利のボールが一軍初記録で付く": () => {
    const Gb = newCareer("items-rookie-bat", HERO);
    const pb = heroOf(Gb);
    pb.level = "active";
    pb.life.status = "starter";
    // 一軍公式戦の週に、強制的に安打実績を作るため gameGen 相当の経路ではなく実試合を進める
    // （確実な単体確認として giveKeyItem 呼び出し条件の firstHit と同じ流れを week 進行で検証）
    for (let w = 0; w < 15 && !hasKeyItem(pb, "rookieBall"); w++) {
      advanceWeek(Gb, { action: "batting" });
    }
    if ((pb.c.h || 0) + (pb.s.h || 0) > 0) {
      ok(hasKeyItem(pb, "rookieBall"), "一軍安打を記録したのに初ヒットのボールがない");
    }

    // 投手
    const Gp = newCareer("items-rookie-pit", PITCHER);
    const pp = heroOf(Gp);
    ok(!hasKeyItem(pp, "rookieBall"));
    pp.level = "active";
    pp.life.status = "starter";
    for (let w = 0; w < 20 && !hasKeyItem(pp, "rookieBall"); w++) {
      advanceWeek(Gp, { action: "pitching" });
    }
    if ((pp.c.w || 0) + (pp.s.w || 0) + (pp.c.sv || 0) + (pp.s.sv || 0) > 0) {
      ok(hasKeyItem(pp, "rookieBall"), "一軍初勝利/セーブを記録したのに記念ボールがない");
    }
  },

  "消耗品：購入・上限5個・1週1個・栄養ドリンクとプロテインの効果": () => {
    const G = newCareer("items-cons-1", HERO);
    const p = heroOf(G);
    p.life.money = 1000;

    // 5個まで買える・6個目は不可
    for (let i = 1; i <= 5; i++) {
      const msg = buyConsumable(p, "drink");
      ok(msg.includes(`${i}個`), msg);
    }
    equal(consumableCount(p, "drink"), 5);
    equal(p.life.money, 1000 - 30 * 5);
    equal(canBuyConsumable(p, "drink").ok, false);
    let threwMax = false;
    try { buyConsumable(p, "drink"); } catch { threwMax = true; }
    ok(threwMax, "上限5個を超えて買えた");

    // お金不足
    p.life.money = 10;
    equal(canBuyConsumable(p, "protein").ok, false);
    equal(canBuyConsumable(p, "protein").reason, "お金が足りない");

    // 購入してプロテインとドリンクを使用
    p.life.money = 500;
    buyConsumable(p, "protein");
    buyConsumable(p, "protein");
    equal(hasUsableConsumable(G), true);

    // 栄養ドリンク：疲労 -20、同週同種は2回目不可、別種（プロテイン）は可
    p.life.fatigue = 50;
    const u1 = useConsumable(G, "drink");
    equal(p.life.fatigue, 30);
    equal(consumableCount(p, "drink"), 4);
    ok(u1.text.includes("栄養ドリンク"));
    equal(canUseConsumable(G, "drink").ok, false);
    equal(canUseConsumable(G, "drink").reason, "今週はもう使った");
    let threwDup = false;
    try { useConsumable(G, "drink"); } catch { threwDup = true; }
    ok(threwDup, "同じ週に同種を2個使えた");

    // プロテイン：伸び ×1.2（expectedGain・practiceWeek に効く）
    const baseGain = expectedGain(G, "batting").contact;
    useConsumable(G, "protein");
    equal(itemGrowthMul(p), 1.2);
    const boostedGain = expectedGain(G, "batting").contact;
    ok(Math.abs(boostedGain / baseGain - 1.2) < 0.02, `プロテイン倍率: base=${baseGain}, boosted=${boostedGain}`);

    // 1週終わるとプロテインの効果は切れ、翌週にはまた同じ種類が使える
    advanceWeek(G, { action: "batting" });
    equal(activeEffects(G).length, 0, "1週効果が切れていない");
    equal(itemGrowthMul(p), 1);
    equal(canUseConsumable(G, "drink").ok, true, "翌週に再使用できない");
  },

  "消耗品：マッサージ券（疲労-40・体調30%）とお守り（ケガ率×0.7・4週間）": () => {
    // マッサージ券
    let condUps = 0;
    const trials = 300;
    for (let i = 0; i < trials; i++) {
      const Gm = newCareer(`msg-${i}`, HERO);
      const pm = heroOf(Gm);
      pm.life.money = 500;
      pm.life.fatigue = 60;
      pm.life.condition = 2;
      buyConsumable(pm, "massage");
      const rngBefore = Gm.rng.getState();
      const res = useConsumable(Gm, "massage");
      equal(JSON.stringify(Gm.rng.getState()), JSON.stringify(rngBefore), "useConsumable が G.rng を消費した");
      equal(pm.life.fatigue, 20);
      if (res.conditionUp) condUps++;
    }
    const rate = condUps / trials;
    ok(rate >= 0.2 && rate <= 0.4, `マッサージ券の体調上昇率が 30% 前後でない: ${rate}`);

    // 必勝祈願のお守り：4週持続し、5週目の終了後に切れる（使ってから4週の練習に効く）
    const Gc = newCareer("charm-dur", HERO);
    const pc = heroOf(Gc);
    pc.life.money = 500;
    buyConsumable(pc, "charm");
    useConsumable(Gc, "charm");
    equal(itemInjuryMul(pc), 0.7);
    equal(activeEffects(Gc).length, 1);
    equal(activeEffects(Gc)[0].left, 4);

    for (let w = 0; w < 3; w++) {
      advanceWeek(Gc, { action: "rest" });
      equal(itemInjuryMul(pc), 0.7, `${w + 2}週目で効果が消えた`);
      equal(activeEffects(Gc)[0].left, 3 - w);
    }
    // 4週目を進めると4週完了して効果が切れる
    advanceWeek(Gc, { action: "rest" });
    equal(itemInjuryMul(pc), 1, "4週経過後にお守りが切れていない");
    equal(activeEffects(Gc).length, 0);
  },

  "ファンからの差し入れ：5000人以上で週3%、上限5個を超えない": () => {
    const Glow = newCareer("gift-low", HERO);
    heroOf(Glow).life.fans = 4999;
    let lowCount = 0;
    for (let w = 0; w < 200; w++) {
      lowCount += weeklyFanGift(Glow, null, CONFIG, { year: 1, week: w }).length;
    }
    equal(lowCount, 0, "5000人未満で差し入れが起きた");

    const Ghigh = newCareer("gift-high", HERO);
    const ph = heroOf(Ghigh);
    ph.life.fans = 5000;
    let hits = 0;
    const rngBefore = Ghigh.rng.getState();
    const W = weeksPerYear();
    for (let w = 0; w < 1000; w++) {
      // 上限5個で止まらないよう毎回空にして確率を測る
      ph.life.items.bag = {};
      const res = weeklyFanGift(Ghigh, null, CONFIG, { year: 1 + Math.floor(w / W), week: w % W });
      if (res.length) {
        hits++;
        ok(["drink", "protein"].includes(res[0].itemId));
      }
    }
    equal(JSON.stringify(Ghigh.rng.getState()), JSON.stringify(rngBefore), "weeklyFanGift が G.rng を消費した");
    const rate = hits / 1000;
    ok(rate >= 0.015 && rate <= 0.05, `差し入れ確率が 3% 前後でない: ${rate}`);

    // 上限5個のときは増えない
    ph.life.items.bag = { drink: 5, protein: 5 };
    const blocked = weeklyFanGift(Ghigh, { chance: () => true, pick: (a) => a[0] }, CONFIG, { year: 1, week: 0 });
    equal(blocked.length, 0);
    equal(consumableCount(ph, "drink"), 5);
    equal(consumableCount(ph, "protein"), 5);
  },

  "記念品の棚：保存せず記録から毎回作られ、タイトル・表彰・国際金メダル・節目ボール・年別集計が入る": () => {
    const G = newCareer("shelf-test", HERO);
    const p = heroOf(G);
    p.titles = [
      { year: 2, name: "首位打者" },
      { year: 3, name: "ベストナイン（遊撃手）" },
      { year: 3, name: "MVP" },
      { year: 4, name: "社会貢献賞" },
    ];
    p.life.intl = {
      count: 1,
      champions: 1,
      records: [{ year: 2, placement: "champion", active: true }],
    };
    p.history = [
      { year: 1, s: { g: 80, h: 90, hr: 10 } },
      { year: 2, s: { g: 140, h: 180, hr: 35 } },
      { year: 3, s: { g: 143, h: 190, hr: 40 } },
      { year: 4, s: { g: 143, h: 160, hr: 25 } }, // 通算 安打620・本塁打110
    ];
    p.c.g = 80 + 140 + 143 + 143;
    p.c.h = 620;
    p.c.hr = 110;

    const shelf = buildTrophyShelf(p);
    // タイトル4 + 国際金メダル1 + 500安打1 + 100本塁打1 = 7
    equal(shelf.total, 7, `棚の個数: ${shelf.total}`);
    ok(shelf.items.some((x) => x.svgId === "title-battingAvg" && x.year === 2));
    ok(shelf.items.some((x) => x.svgId === "award-bestNine" && x.year === 3));
    ok(shelf.items.some((x) => x.svgId === "award-mvp" && x.year === 3));
    ok(shelf.items.some((x) => x.svgId === "charityMedal" && x.year === 4));
    ok(shelf.items.some((x) => x.svgId === "intl-goldMedal" && x.year === 2));
    ok(shelf.items.some((x) => x.svgId === "milestoneBall" && x.number === 500 && x.year === 4));
    ok(shelf.items.some((x) => x.svgId === "milestoneBall" && x.number === 100 && x.year === 4));

    // 年別個数（2年目:2, 3年目:2, 4年目:3）
    const byY = Object.fromEntries(shelf.byYear.map((y) => [y.year, y.count]));
    equal(byY[2], 2);
    equal(byY[3], 2);
    equal(byY[4], 3);

    // 棚用の SVG がすべてエラーなく生成できる
    for (const it of shelf.items) {
      const svg = renderItemSvg(it.svgId, { size: 34, teamId: p.teamId, number: it.number });
      ok(svg.includes("<svg") && svg.includes("</svg>"), `SVG不正: ${it.svgId}`);
    }

    // 棚データは p.life.items に保存されていない
    ok(!("shelf" in p.life.items) && !("trophies" in p.life.items));
  },

  "出会いイベントのごほうび：reward.keyItem で大切な持ち物とお知らせが渡る": () => {
    const G = newCareer("enc-reward", HERO);
    const p = heroOf(G);
    const defs = [{
      id: "craftsman",
      roleLabel: "バット職人",
      meetName: "職人",
      fixedIdentity: true,
      goodOnly: true,
      face: { kind: "mob", variant: "work" },
      reward: { keyItem: "championRing" },
      stages: {
        main: {
          lines: [{ side: "npc", text: "「これを渡しておこう。」" }],
          choices: [{ id: "ok", label: "受け取る", speech: "「ありがとうございます！」" }],
          goodSuccess: {
            reply: [{ side: "npc", text: "「大事にしてくれ。」" }],
            newsText: "職人から特別な品を受け取った",
          },
        },
      },
    }];
    p.life.encounters = { craftsman: { met: true, metYear: 1, chats: 1, regard: 3, done: false } };
    p.life.encounterPending = { id: "craftsman", stage: "main", year: 1, week: phaseWeek("offseason", 0) };

    const res = answerEncounter(G, "ok", Rng.fromSeed("enc-rew"), CONFIG, defs);
    equal(hasKeyItem(p, "championRing"), true, "出会いイベントのごほうびが渡っていない");
    equal(getKeyItem(p, "championRing").from, "バット職人");
    equal(res.outcome.keyItem, "championRing");
    ok(res.outcome.effectNotes.some((n) => n.includes("日本一のリング")));
    ok(res.news.some((n) => n.type === "item" && n.itemId === "championRing"));
  },
};
