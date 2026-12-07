import { CONFIG } from "../src/core/config.js";
import { weekInfo, phaseWeek } from "../src/core/calendar.js";
import { Rng } from "../src/core/rng.js";
import { newCareer, heroOf } from "../src/core/career.js";
import { heroKeys, becomeTwoWay, roleAbilityAvg } from "../src/core/hero/abilities.js";
import { abilityKeys } from "../src/core/league/player.js";
import { availableActions, playWeek } from "../src/core/hero/week.js";
import { weeklyDilemma, pendingDilemma, answerDilemma, canOfferTwoWay } from "../src/core/hero/dilemmas.js";
import { heroCaps, upgradeHeroAbility } from "../src/core/hero/upgradeApply.js";
import { renderUpgradeScreen } from "../src/ui/screens/upgrade.js";
import { serialize, deserialize } from "../src/core/save.js";
import { ok, equal } from "./assert.js";

const FIELDER = { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "power", draftClass: "col1" };
const PITCHER = { role: "p", name: "佐藤 剛", hand: "右投左打", type: "fastball", draftClass: "col1" };

function setAllAb(p, val) {
  for (const k of heroKeys(p)) p.ab[k] = val;
}

export const tests = {
  "二刀流打診：条件を満たすと秋季キャンプ第1週に届き、満たさないと来ない": () => {
    const fall0 = phaseWeek("fallCamp", 0);
    const fall1 = phaseWeek("fallCamp", 1);
    const G = newCareer("tw-cond", FIELDER);
    const p = heroOf(G);

    // 1年目・能力不足・ベンチでは来ない
    G.L.year = 1;
    G.week = fall0;
    p.age = 24;
    p.life.status = "starter";
    setAllAb(p, 80);
    equal(canOfferTwoWay(G, weekInfo(fall0)), false);

    // 2年目でも能力平均75未満・スタメン未満・31歳以上・第2週では来ない
    G.L.year = 2;
    setAllAb(p, 74);
    equal(canOfferTwoWay(G, weekInfo(fall0)), false);
    setAllAb(p, 80);
    p.life.status = "bench";
    equal(canOfferTwoWay(G, weekInfo(fall0)), false);
    p.life.status = "starter";
    p.age = 31;
    equal(canOfferTwoWay(G, weekInfo(fall0)), false);
    p.age = 25;
    equal(canOfferTwoWay(G, weekInfo(fall1)), false);

    // 条件をすべて満たすと dilemmaCool > 0 でも秋季キャンプ第1週に届く
    p.life.dilemmaCool = 3;
    ok(roleAbilityAvg(p) >= 75);
    equal(canOfferTwoWay(G, weekInfo(fall0)), true);
    const news = weeklyDilemma(G, weekInfo(fall0));
    ok(news.some((n) => n.text.includes("二刀流")), "二刀流の打診ニュースが出ない");
    equal(pendingDilemma(p).kind, "twoWay");

    // 断っても翌年また条件を満たせば打診が来る
    const dec = answerDilemma(G, "decline");
    ok(dec[0].text.includes("断り"), "辞退文言がない");
    equal(!!p.twoWay, false);
    G.L.year = 3;
    ok(canOfferTwoWay(G, weekInfo(fall0)));
    weeklyDilemma(G, weekInfo(fall0));
    equal(pendingDilemma(p).kind, "twoWay");
  },

  "二刀流受諾：野手→投手／投手→野手で相手側能力が作られ、一度受けると戻らない": () => {
    const fall0 = phaseWeek("fallCamp", 0);
    // 野手 → 投手
    const Gf = newCareer("tw-f2p", FIELDER);
    const pf = heroOf(Gf);
    Gf.L.year = 2;
    Gf.week = fall0;
    pf.age = 24;
    pf.life.status = "starter";
    setAllAb(pf, 80);
    pf.ab.arm = 90;
    pf.ab.mental = 83;
    weeklyDilemma(Gf, weekInfo(fall0));
    const accF = answerDilemma(Gf, "accept");
    equal(pf.twoWay, true);
    equal(pf.ab.velocity, 54); // 90 * 0.6
    equal(pf.ab.control, 40);
    equal(pf.ab.stamina, 40);
    equal(pf.ab.breaking, 40);
    equal(pf.ab.mental, 83);
    equal(pf.pitches.length, 1);
    ok(accF[0].text.includes("二刀流への挑戦が始まった"), "開始メッセージがない");
    Gf.L.year = 3;
    equal(canOfferTwoWay(Gf, weekInfo(fall0)), false);

    // 投手 → 野手
    const Gp = newCareer("tw-p2f", PITCHER);
    const pp = heroOf(Gp);
    Gp.L.year = 2;
    pp.age = 24;
    pp.life.status = "core";
    for (const k of CONFIG.league.pitcherKeys) pp.ab[k] = 80;
    pp.ab.velocity = 110; // クランプ上限60確認
    pp.ab.mental = 77;
    const res = becomeTwoWay(pp, Rng.fromSeed("tw-p2f-rng"));
    equal(res.ok, true);
    equal(pp.twoWay, true);
    equal(pp.ab.contact, 40);
    equal(pp.ab.power, 40);
    equal(pp.ab.speed, 40);
    equal(pp.ab.fielding, 40);
    equal(pp.ab.arm, 60);
    equal(pp.ab.mental, 77);
    equal(pp.subPos, "外野手");
    equal(pp.pos, "投手");
  },

  "二刀流の能力・練習・能力強化・架空選手非影響・古いセーブ互換": () => {
    const G = newCareer("tw-act", FIELDER);
    const p = heroOf(G);
    becomeTwoWay(p, Rng.fromSeed("tw-act-rng"));

    // heroKeys は野手+投手の10項目を返し、架空選手は変わらない
    const keys = heroKeys(p);
    equal(keys.length, 10);
    ok(keys.includes("contact") && keys.includes("velocity") && keys.includes("breaking"), "両方の能力を含まない");
    const npcF = Object.values(G.L.players).find((x) => !x.hero && x.role === "f");
    const npcP = Object.values(G.L.players).find((x) => !x.hero && x.role === "p");
    equal(heroKeys(npcF).length, 6);
    equal(heroKeys(npcP).length, 5);
    equal(abilityKeys(npcF.role).length, 6);
    equal(abilityKeys(npcP.role).length, 5);

    // 野手・投手両方の練習メニューが選べる
    const av = availableActions(p, phaseWeek("seasonFirst", 0));
    const okIds = new Set(av.filter((x) => x.ok).map((x) => x.action.id));
    ok(okIds.has("batting") && okIds.has("pitching") && okIds.has("breakingBall") && okIds.has("newPitch"), "両方の練習が選べない");

    // 能力強化・練習・お守り画面表示が動作する
    p.life.childGiftBuffWeeks = 4;
    const rep = playWeek(p, G.rng, { week: phaseWeek("seasonFirst", 0), action: "breakingBall", games: 0 });
    ok((rep.exp?.brk || 0) > 0, "二刀流の投手練習で経験点が入らない");
    p.life.exp = { str: 500, agi: 500, brk: 500, tec: 500, mnt: 500 };
    const upRes = upgradeHeroAbility(p, "control");
    equal(upRes.ok, true);
    equal(p.ab.control, 41);

    const html = renderUpgradeScreen({ hero: p, caps: heroCaps(p), cfg: CONFIG, tab: "ab" });
    ok(html.includes("経験点3倍 残3週"), "お守りバフ表示がない");
    ok(html.includes("球速") && html.includes("ミート"), "能力強化画面に両方の能力が出ない");

    // 古いセーブ（twoWay / childGiftYear なし）をそのまま読み込んで動かせる
    const saved = JSON.parse(serialize(G));
    delete saved.L.players[saved.heroId].twoWay;
    delete saved.L.players[saved.heroId].subPos;
    delete saved.L.players[saved.heroId].life.childGiftYear;
    const restored = deserialize(JSON.stringify(saved));
    const rp = heroOf(restored);
    equal(heroKeys(rp).length, 6);
  },
};
