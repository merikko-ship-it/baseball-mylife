import { Rng } from "../src/core/rng.js";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { weekInfo, leagueDaysForWeek, weekLabel } from "../src/core/calendar.js";
import { createLeague } from "../src/core/league/season.js";
import { createHero } from "../src/core/hero/create.js";
import { slotProbabilities, abilityGain, capOf } from "../src/core/hero/slot.js";
import { playWeek, availableActions, needsConfirm, heroYearEnd } from "../src/core/hero/week.js";
import { ok, equal } from "./assert.js";

const CAMP_WEEK = 2; // 春季キャンプの最初の週
const OFF_WEEK = 0;

function newHero(seed = "hero", draftClass = "hs1") {
  const rng = Rng.fromSeed(seed);
  const L = createLeague(rng);
  const p = createHero(L, rng, { name: "山田 太郎", pos: "遊撃手", hand: "右投左打", type: "speed", draftClass });
  return { rng, L, p };
}

export const tests = {

  "伸びしろ：若いうちは一部だけ開いていて、年齢とともに開く。晩成は遅くまで開き続ける": () => {
    const { p } = newHero("open");
    p.potBase.contact = 40; p.pot.contact = 80;
    const capAt = (age, gtype) => { p.age = age; p.gtype = gtype; return capOf(p, "contact"); };
    ok(capAt(18, "normal") < capAt(22, "normal") && capAt(22, "normal") < capAt(27, "normal"), "年齢とともに開かない");
    equal(capAt(30, "normal"), 80);
    ok(capAt(24, "late") < capAt(24, "early"), "晩成の方が開くのが遅くない");
    // 今の上限では止まり、虹のときだけ +1
    p.age = 18; p.gtype = "normal";
    p.ab.contact = capOf(p, "contact");
    equal(abilityGain(p, "contact", { value: 8, tier: "gold" }, 1), 0);
    // 古いセーブ（potBase なし）は本当の伸びしろをそのまま使う
    delete p.potBase;
    equal(capOf(p, "contact"), 80);
  },

  "上限に届いた能力の練習は、ふつうの目でも特殊能力のきっかけになる": () => {
    const { rng, p } = newHero("capcue");
    p.age = 30;
    p.ab.mental = p.pot.mental;
    let cues = 0;
    for (let i = 0; i < 40; i++) {
      p.life.fatigue = 0;
      const r = playWeek(p, rng, { week: OFF_WEEK, action: "mental" });
      ok(r.atCap, "上限に届いていない");
      cues += (r.skillEvents || []).length;
    }
    ok(cues >= 3, `きっかけ ${cues}回`);
  },

  "治療院：お金を払えばケガ中でも通えて、1週早く治る": () => {
    const { rng, p } = newHero("care");
    p.life.money = 1000;
    p.life.injury = { id: "moderate", name: "中程度", weeksLeft: 4, weeks: 4 };
    const av = availableActions(p, 15).find((x) => x.action.id === "care");
    ok(av.ok, "ケガ中に治療院が選べない");
    ok(!availableActions(p, 15).find((x) => x.action.id === "batting").ok, "ケガ中に練習が選べる");
    const r = playWeek(p, rng, { week: 15, action: "care" });
    equal(r.action, "care");
    equal(p.life.injury.weeksLeft, 2);
    ok(r.cost >= 20 && p.life.money < 1000, "お金が減っていない");
    p.life.money = 5;
    ok(!availableActions(p, 15).find((x) => x.action.id === "care").ok, "お金がないのに選べる");
  },

  "個人トレーナー：選んだ能力が伸び、お金がかかる": () => {
    const { rng, p } = newHero("trainer");
    p.life.money = 1000;
    const r = playWeek(p, rng, { week: OFF_WEEK, action: "trainer", target: "power" });
    ok(r.gains.power > 0 && r.cost >= 80, "伸びないかお金がかからない");
  },
  "暦：41週で、週ごとに時期がわかる": () => {
    equal(weekInfo(0).phase.id, "selfTraining");
    equal(weekInfo(CAMP_WEEK).phase.id, "springCamp");
    ok(weekInfo(CAMP_WEEK).specialPractice);
    equal(weekInfo(weeksPerYear() - 1).phase.id, "offseason");
    equal(weekLabel(1, 0), "1年目 1月 第1週");
  },

  "暦：公式戦の週に143日がすき間なく割り振られる（1週5〜6日）": () => {
    let next = 0, weeks = 0;
    for (let w = 0; w < weeksPerYear(); w++) {
      const r = leagueDaysForWeek(w);
      if (!r) continue;
      weeks++;
      equal(r[0], next, `${w}週目の始まり`);
      ok(r[1] - r[0] >= 5 && r[1] - r[0] <= 6, `${w}週目は${r[1] - r[0]}日`);
      next = r[1];
    }
    equal(weeks, 24);
    equal(next, 143);
  },

  "主人公の作成：区分どおりの年齢・能力・伸びしろ・お金": () => {
    for (const dc of CONFIG.draftClasses) {
      const { L, p } = newHero("make-" + dc.id, dc.id);
      ok(p.hero && L.teams[p.teamId].players.includes(p.id), "球団に入っている");
      ok(dc.ages.includes(p.age), `${dc.name} 年齢 ${p.age}`);
      const mean = Object.values(p.ab).reduce((a, b) => a + b, 0) / 6;
      ok(Math.abs(mean - dc.avg) < 8, `${dc.name} 能力の平均 ${mean}`);
      for (const k in p.pot) ok(p.pot[k] >= p.ab[k] + CONFIG.hero.potentialMinRoom, `${k} の伸びしろ`);
      equal(p.life.money, dc.bonus);
      equal(p.life.salary, dc.salary);
    }
    const { p } = newHero();
    equal(p.bats, "L");
    equal(p.throws, "R");
  },

  "スロット：確率の合計は1、当たりやすいほど金・虹が増える": () => {
    const lo = slotProbabilities(-1), mid = slotProbabilities(0), hi = slotProbabilities(1);
    for (const pr of [lo, mid, hi]) ok(Math.abs(pr.reduce((a, b) => a + b, 0) - 1) < 1e-9);
    const goldUp = (pr) => pr.reduce((a, x, i) => a + (CONFIG.slot.results[i].tier !== "normal" ? x : 0), 0);
    ok(goldUp(lo) < goldUp(mid) && goldUp(mid) < goldUp(hi));
  },

  "スロット：上限の近くで伸びが落ち、上限では虹のときだけ+1": () => {
    const { p } = newHero();
    p.age = 25; p.gtype = "normal";
    delete p.potBase; // 年齢で開く仕組みは別のテストで。ここでは本当の伸びしろだけを見る
    const spin = { value: 8, tier: "gold" };
    p.pot.contact = 80;
    p.ab.contact = 50;
    const far = abilityGain(p, "contact", spin, 1);
    p.ab.contact = 75;
    const near = abilityGain(p, "contact", spin, 1);
    equal(far, 8);
    ok(Math.abs(near - 8 * CONFIG.slot.nearCapMul) < 1e-9, `上限の近く ${near}`);
    p.ab.contact = 79;
    equal(abilityGain(p, "contact", spin, 1), 1, "上限は超えない");
    p.ab.contact = 80;
    equal(abilityGain(p, "contact", spin, 1), 0);
    equal(abilityGain(p, "contact", { value: 12, tier: "rainbow" }, 1), 1);
  },

  "週：練習すると疲れて能力が伸び（下がらない）、休むと疲れが取れる": () => {
    const { rng, p } = newHero("week");
    const before = { ...p.ab };
    let total = 0;
    for (let i = 0; i < 10; i++) {
      p.life.fatigue = 20;
      const r = playWeek(p, rng, { week: OFF_WEEK, action: "batting" });
      ok(r.spin !== null);
      equal(r.fatigue, 20 + 12 - CONFIG.fatigue.weeklyRecovery);
      total += r.gains.contact || 0;
    }
    ok(p.ab.contact >= before.contact && total > 0, "ミートが伸びていない");
    for (const k of ["power", "speed", "arm", "fielding", "mental"]) equal(p.ab[k], before[k], `${k} が変わった`);
    p.life.fatigue = 60;
    const r = playWeek(p, rng, { week: OFF_WEEK, action: "rest" });
    const REST = CONFIG.actions.find((a) => a.id === "rest").fatigue;
    equal(r.fatigue, 60 + REST - CONFIG.fatigue.weeklyRecovery);
  },

  "週：試合に出ると1試合ごとに疲れる": () => {
    const { rng, p } = newHero("games");
    p.life.fatigue = 10;
    const r = playWeek(p, rng, { week: 15, action: "rest", games: 6 });
    const REST = CONFIG.actions.find((a) => a.id === "rest").fatigue;
    equal(r.fatigue, Math.max(0, 10 + REST + 6 * CONFIG.fatigue.perGame - CONFIG.fatigue.weeklyRecovery));
  },

  "週：特打・特守はキャンプ中だけ、遊びはお金がかかる": () => {
    const { rng, p } = newHero("special");
    ok(!availableActions(p, OFF_WEEK).find((x) => x.action.id === "special").ok);
    ok(availableActions(p, CAMP_WEEK).find((x) => x.action.id === "special").ok);
    let threw = false;
    try { playWeek(p, rng, { week: OFF_WEEK, action: "special", target: "power" }); } catch { threw = true; }
    ok(threw, "キャンプ外で特打ができてしまう");
    const r = playWeek(p, rng, { week: CAMP_WEEK, action: "special", target: "power" });
    ok(Object.keys(r.gains).every((k) => k === "power"));
    const m = p.life.money;
    const r2 = playWeek(p, rng, { week: OFF_WEEK, action: "play" });
    ok(r2.cost >= 3 && r2.cost <= 10);
    equal(p.life.money, m - r2.cost);
  },

  "週：疲労70を超えて練習するときは確認が要る": () => {
    const { p } = newHero("confirm");
    p.life.fatigue = 70;
    ok(!needsConfirm(p, "batting"));
    p.life.fatigue = 71;
    ok(needsConfirm(p, "batting"));
    ok(!needsConfirm(p, "rest"));
  },

  "ケガ：疲れているとケガをし、ケガの間は休養になって、週が過ぎると治る": () => {
    const { rng, p } = newHero("injury");
    let injured = null;
    for (let i = 0; i < 400 && !injured; i++) {
      p.life.fatigue = 100;
      injured = playWeek(p, rng, { week: OFF_WEEK, action: "weights" }).injury;
    }
    ok(injured, "疲労100で400週練習してもケガをしない");
    const weeks = p.life.injury.weeksLeft;
    for (let i = 0; i < weeks; i++) {
      const r = playWeek(p, rng, { week: OFF_WEEK, action: "batting" });
      ok(r.forcedRest && r.spin === null, "ケガ中に練習できてしまう");
      if (i === weeks - 1) ok(r.healed, "治っていない");
    }
    equal(p.life.injury, null);
  },

  "衰え：型ごとの年齢を過ぎると、毎年オフに能力が下がる": () => {
    const { rng, p } = newHero("decline");
    p.gtype = "normal";
    p.age = 25;
    const a = { ...p.ab };
    heroYearEnd(p, rng);
    equal(p.age, 26);
    equal(JSON.stringify(p.ab), JSON.stringify(a));
    p.age = 32;
    const b = { ...p.ab };
    heroYearEnd(p, rng);
    for (const k in b) ok(p.ab[k] < b[k], `${k} が下がっていない`);
  },

  "同じシードなら、1年分の練習の結果が同じ": () => {
    const run = () => {
      const { rng, p } = newHero("same");
      for (let w = 0; w < weeksPerYear(); w++) playWeek(p, rng, { week: w, action: p.life.fatigue > 60 ? "rest" : "batting", games: weekInfo(w).games === "league" ? 6 : 0 });
      return JSON.stringify(p.ab) + p.life.fatigue;
    };
    equal(run(), run());
  },
};
