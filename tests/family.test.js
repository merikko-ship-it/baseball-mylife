import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { phaseWeek } from "../src/core/calendar.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf, advanceWeek } from "../src/core/career.js";
import { availableActions } from "../src/core/hero/week.js";
import { acceptMeet, declineMeet, dateGain, dateOptions, goOnDate, canPropose, propose, holdWedding, familyCost, familyFarewell, isMarried, weeklyFamily } from "../src/core/hero/family.js";
import { serialize, deserialize } from "../src/core/save.js";
import { ok, equal } from "./assert.js";

const HERO = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "contact", draftClass: "col1" };
const V = CONFIG.life.love;
const hasAction = (p, G, id) => availableActions(p, G.week).find((x) => x.action.id === id).ok;
const meet = (p, trait = "gourmet", extra = {}) => {
  p.life.meetOffer = { name: "佐藤 陽菜", kind: "shop", trait, ...extra };
  return acceptMeet(p);
};

export const tests = {
  "出会い：1年のうちにだいたい1回は知らせが来る。好きと苦手が別々に決まる": () => {
    let n = 0;
    const seenOffers = [];
    for (let s = 0; s < 6; s++) {
      const G = newCareer(`fam-meet-${s}`, HERO);
      const p = heroOf(G);
      for (let w = 0; w < weeksPerYear(); w++) {
        advanceWeek(G, { action: "rest" });
        if (p.life.meetOffer) {
          seenOffers.push(p.life.meetOffer);
          n++;
          declineMeet(p);
        }
      }
    }
    ok(n >= 3 && n <= 18, `6年で${n}回`);
    const ids = new Set(V.dates.map((d) => d.id));
    for (const o of seenOffers) {
      ok(ids.has(o.favorite) && ids.has(o.dislike), "好き・苦手が8つの行き先に含まれない");
      ok(o.favorite !== o.dislike, "好きと苦手が同じになった");
    }
  },

  "デート先8つ・段階解放：親密度と交際週数に応じて選べる行き先が増える": () => {
    equal(V.dates.length, 8);
    const G = newCareer("fam-unlock", HERO);
    const p = heroOf(G);
    p.life.money = 1000;
    meet(p, "gourmet", { favorite: "meal", dislike: "walk" });

    // 出会ってすぐ（親密度20）：3つだけ
    let opts = dateOptions(p);
    equal(opts.filter((o) => o.unlocked).map((o) => o.date.id).join(","), "cafe,meal,walk");
    equal(opts.find((o) => o.date.id === "movie").lockReason, "親しくなってから");
    equal(opts.find((o) => o.date.id === "park").lockReason, "交際してから");
    equal(opts.find((o) => o.date.id === "onsen").lockReason, "交際して10週から");

    // 未解放を選んだらエラー
    let threw = false;
    try { goOnDate(p, "movie", G.rng); } catch { threw = true; }
    ok(threw, "未解放の行き先でエラーにならない");

    // 親密度 35〜：映画・水族館が解放（5つ）
    p.life.partner.affinity = 35;
    opts = dateOptions(p);
    equal(opts.filter((o) => o.unlocked).map((o) => o.date.id).join(","), "cafe,meal,walk,movie,aquarium");

    // 交際開始（50〜・0週）：テーマパーク・小旅行が解放（7つ）、温泉はまだ
    p.life.partner.stage = "dating";
    p.life.partner.affinity = 50;
    p.life.partner.weeks = 0;
    opts = dateOptions(p);
    equal(opts.filter((o) => o.unlocked).map((o) => o.date.id).join(","), "cafe,meal,walk,movie,aquarium,park,trip");
    equal(opts.find((o) => o.date.id === "onsen").unlocked, false);

    // 交際10週〜：温泉旅行も解放（8つ）
    p.life.partner.weeks = 10;
    opts = dateOptions(p);
    equal(opts.filter((o) => o.unlocked).length, 8);
  },

  "デート：好きで×2、苦手で-5（費用はかかる）、一度行くと印が付く": () => {
    const G = newCareer("fam-date", HERO);
    const p = heroOf(G);
    p.life.money = 1000;
    ok(!hasAction(p, G, "date"), "相手がいないのに選べた");
    meet(p, "gourmet", { favorite: "meal", dislike: "walk" });
    ok(hasAction(p, G, "date"), "相手がいるのに選べない");

    // 行く前は印がない
    for (const o of dateOptions(p)) equal(o.mark, null);

    // 親密度計算の確認：好き ×2、普通 そのまま、苦手 -5
    equal(dateGain(p, "meal"), 24);
    equal(dateGain(p, "cafe"), 8);
    equal(dateGain(p, "walk"), -5);

    // 苦手に行くと親密度 -5 かつ費用はかかる、✕印が付く
    p.life.partner.affinity = 25;
    const beforeMoney = p.life.money;
    const badRes = advanceWeek(G, { action: "date", place: "walk" });
    ok(badRes.news.some((n) => n.text.includes("あまり楽しそうではなかった")), "苦手のメッセージが出ない");
    equal(p.life.partner.affinity, 20);
    const monthDelta = (badRes.money || []).reduce((a, b) => a + b.amount, 0);
    ok(badRes.rep.cost >= 0 && badRes.rep.cost <= 2 && p.life.money === beforeMoney - badRes.rep.cost + monthDelta, "苦手でも費用がかかる");
    equal(dateOptions(p).find((o) => o.date.id === "walk").mark, "dislike");
    equal(dateOptions(p).find((o) => o.date.id === "meal").mark, null);

    // 好きに行くと ×2 で44になり（20 + 24 = 44）、♥印が付く
    const goodRes = advanceWeek(G, { action: "date", place: "meal" });
    ok(goodRes.news.some((n) => n.text.includes("すごく喜んでくれた")), "好きのメッセージが出ない");
    equal(dateOptions(p).find((o) => o.date.id === "meal").mark, "like");

    // もう1回好きに行くと50以上で交際開始
    const startRes = advanceWeek(G, { action: "date", place: "meal" });
    ok(startRes.news.some((n) => n.text.includes("付き合う")), "交際が始まらない");
    equal(p.life.partner.stage, "dating");

    // 所持金 5万円ならカフェ（3〜5万）や散歩（0〜2万）に行けるので「デート」行動自体が選べる
    p.life.money = 5;
    ok(hasAction(p, G, "date"), "5万円あるのにデート行動が選べない");
    // 所持金 1万円だと 0〜2万の散歩も上限未満なので「お金が足りない」
    p.life.money = 1;
    ok(!hasAction(p, G, "date"), "1万円しかないのにデートが選べた");
  },

  "古いセーブ：好き・苦手・行った場所がない相手でも読み込み時に補われる": () => {
    const G = newCareer("fam-legacy", HERO);
    const p = heroOf(G);
    p.life.partner = { name: "高橋 美咲", kind: "fan", trait: "active", stage: "met", affinity: 20, idle: 0, weeks: 0 };
    const saved = serialize(G);
    const loaded = deserialize(saved);
    const lp = heroOf(loaded).life.partner;
    equal(lp.favorite, "park"); // trait "active" の likes
    ok(V.dates.some((d) => d.id === lp.dislike) && lp.dislike !== lp.favorite, "苦手が別々に補われていない");
    ok(Array.isArray(lp.visited) && lp.visited.length === 0, "visited が補われていない");

    // 同じセーブをもう一度読み込んでも同じ苦手になる（シード決定）
    const loaded2 = deserialize(saved);
    equal(heroOf(loaded2).life.partner.dislike, lp.dislike);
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

  "子どもの贈り物：春季キャンプ第1週に1歳以上の子がいれば年1回だけ4週の経験点3倍が付く": () => {
    const spring1 = phaseWeek("springCamp", 0);
    // 子どもがいない場合は付かない（未婚・結婚済み子なし）
    const G0 = newCareer("fam-gift-nokid", HERO);
    const p0 = heroOf(G0);
    G0.week = spring1;
    weeklyFamily(G0, { action: "rest" }, G0.rng);
    equal(p0.life.childGiftBuffWeeks || 0, 0);
    p0.life.spouse = { name: "佐藤 陽菜", kind: "shop", trait: "gourmet", year: 1 };
    p0.life.children = [{ name: "りく", year: G0.L.year }]; // 0歳（当年誕生）
    weeklyFamily(G0, { action: "rest" }, G0.rng);
    equal(p0.life.childGiftBuffWeeks || 0, 0);

    // 1歳以上の子どもがいると春季キャンプ第1週に付く（第2週以降には付かない・複数人でも年1回・4週で切れる）
    const G = newCareer("fam-gift", HERO);
    const p = heroOf(G);
    p.life.spouse = { name: "佐藤 陽菜", kind: "shop", trait: "gourmet", year: 1 };
    p.life.children = [{ name: "りく", year: 1 }, { name: "さくら", year: 1 }];
    G.L.year = 2;
    G.week = phaseWeek("springCamp", 1); // 第2週には付かない
    weeklyFamily(G, { action: "rest" }, G.rng);
    equal(p.life.childGiftBuffWeeks || 0, 0);

    G.week = spring1;
    const s = advanceWeek(G, { action: "rest" }); // 春季キャンプ第1週を進行（weeklyFamily が finishHeroWeek の後に呼ばれるため4が付く）
    ok(s.news.some((n) => n.childGift && n.text.includes("お守り") && n.text.includes("3倍")), "お守りのニュースが出ない");
    equal(p.life.childGiftBuffWeeks, CONFIG.life.family.childGiftWeeks);
    equal(p.life.childGiftYear, 2);

    // 同じ年に再度春季キャンプ第1週を通っても2回目は付かない
    p.life.childGiftBuffWeeks = 0;
    const dup = weeklyFamily(G, { action: "rest" }, G.rng);
    ok(!dup.some((n) => n.childGift), "同じ年に2回付いた");
    equal(p.life.childGiftBuffWeeks, 0);

    // 4週で切れる
    p.life.childGiftBuffWeeks = 4;
    for (let i = 0; i < 4; i++) advanceWeek(G, { action: "rest" });
    equal(p.life.childGiftBuffWeeks, 0);
  },
};
