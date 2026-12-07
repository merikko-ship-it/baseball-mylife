import { execFileSync } from "node:child_process";
import { Rng } from "../src/core/rng.js";
import { CONFIG, weeksPerYear } from "../src/core/config.js";
import { weekInfo, leagueDaysForWeek, weekLabel, phaseWeek } from "../src/core/calendar.js";
import { createLeague } from "../src/core/league/season.js";
import { createHero } from "../src/core/hero/create.js";
import { slotProbabilities, abilityGain, capOf, breakWall, expectedSlotValue, greatChance, normalBaseValue, practiceGain, tierProbabilities, highValueMul } from "../src/core/hero/slot.js";
import { playWeek, availableActions, needsConfirm, heroYearEnd, expectedGain, practiceExp, expTypeAgeMul } from "../src/core/hero/week.js";
import { canUpgradeAbility, calcAbilityCost } from "../src/core/hero/upgrade.js";
import { newCareer, heroOf } from "../src/core/career.js";
import { ok, equal } from "./assert.js";

const CAMP_WEEK = phaseWeek("springCamp", 0); // 春季キャンプの最初の週
const OFF_WEEK = 0;

function newHero(seed = "hero", draftClass = "hs1") {
  const rng = Rng.fromSeed(seed);
  const L = createLeague(rng);
  const p = createHero(L, rng, { name: "山田 太郎", pos: "遊撃手", hand: "右投左打", type: "speed", draftClass });
  return { rng, L, p };
}

export const tests = {

  "天井100：主人公は伸びしろ・年齢・potExtraに関わらず100まで上げられ、breakWallは経験点を付与する": () => {
    const { p } = newHero("open");
    p.potBase.contact = 40; p.pot.contact = 60;
    const capAt = (age, gtype) => { p.age = age; p.gtype = gtype; return capOf(p, "contact"); };
    equal(capAt(18, "normal"), CONFIG.ability.max, "18歳でも上限100であるべき");
    equal(capAt(18, "late"), CONFIG.ability.max, "晩成18歳でも上限100であるべき");
    equal(capAt(30, "normal"), CONFIG.ability.max);
    // p.pot.contact = 60 でも 99 から 100 まで能力強化でき、100 で止まる
    p.age = 18; p.gtype = "late";
    p.ab.contact = 99;
    p.life.exp = { str: 200, agi: 200, brk: 200, tec: 200, mnt: 200 };
    equal(canUpgradeAbility(p, "contact", capOf(p, "contact"), CONFIG).ok, true, "伸びしろに関係なく100まで上げられるべき");
    p.ab.contact = CONFIG.ability.max;
    equal(canUpgradeAbility(p, "contact", capOf(p, "contact"), CONFIG).ok, false, "100到達時は強化不可");
    equal(abilityGain(p, "contact", { value: 12, tier: "rainbow" }, 1), 0, "100到達時は0");
    // breakWall はその能力の +1 の費用 × gain 分の経験点を付与する
    p.ab.contact = 70;
    p.life.exp = { str: 0, agi: 0, brk: 0, tec: 0, mnt: 0 };
    const unitCost = calcAbilityCost(p, "contact", CONFIG);
    breakWall(p, "contact", 3, CONFIG);
    equal(p.life.exp.tec, unitCost.tec * 3);
    equal(p.life.exp.mnt, unitCost.mnt * 3);
    // 古いセーブ（potBase なし・potExtra あり）でも同じ
    delete p.potBase;
    p.potExtra = { contact: 10 };
    equal(capOf(p, "contact"), CONFIG.ability.max);
  },

  "能力が高いほど練習の経験点（practiceExp）がhighValueMulどおりに減り、p.potに依存しない": () => {
    const { p } = newHero("high-val-exp");
    p.age = 24; p.gtype = "normal";
    const sumExp = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);
    // 同じ費用段（60〜79）内で能力値が上がると経験点が下がる
    p.ab.contact = 60; p.pot.contact = 65;
    const exp60 = sumExp(practiceExp(p, "contact", 1, 1, CONFIG));
    p.ab.contact = 75; p.pot.contact = 65;
    const exp75 = sumExp(practiceExp(p, "contact", 1, 1, CONFIG));
    ok(exp75 < exp60, `75の経験点(${exp75})が60(${exp60})より減っていない`);
    const expectedRatio = highValueMul(75, CONFIG) / highValueMul(60, CONFIG);
    ok(Math.abs(exp75 / exp60 - expectedRatio) < 1e-6, `比率 ${exp75 / exp60} !== ${expectedRatio}`);
    // p.pot を大きく変えても経験点は変わらない
    p.pot.contact = 99;
    const exp75HighPot = sumExp(practiceExp(p, "contact", 1, 1, CONFIG));
    ok(Math.abs(exp75 - exp75HighPot) < 1e-9, "p.potが経験点に影響している");
  },

  "成長の型：早熟は若いうち、晩成は後から経験点が多く入る": () => {
    const { p } = newHero("type-exp");
    p.ab.contact = 55; p.pot.contact = 85;
    const sumExp = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);
    const expAt = (age, gtype) => {
      p.age = age; p.gtype = gtype;
      return sumExp(practiceExp(p, "contact", 1, 1, CONFIG));
    };
    ok(expAt(19, "early") > expAt(19, "late"), "19歳で早熟が晩成より多くない");
    ok(expAt(29, "late") > expAt(29, "early"), "29歳で晩成が早熟より多くない");
    p.age = 19; p.gtype = "early";
    const mEarly19 = expTypeAgeMul(p, CONFIG);
    p.gtype = "late";
    const mLate19 = expTypeAgeMul(p, CONFIG);
    p.age = 29; p.gtype = "early";
    const mEarly29 = expTypeAgeMul(p, CONFIG);
    p.gtype = "late";
    const mLate29 = expTypeAgeMul(p, CONFIG);
    ok(mEarly19 > mLate19, "19歳の型倍率が早熟 > 晩成でない");
    ok(mLate29 > mEarly29, "29歳の型倍率が晩成 > 早熟でない");
  },

  "上限に届いた能力の練習は、ふつうの目でも特殊能力のきっかけになる": () => {
    const { rng, p } = newHero("capcue");
    p.age = 30;
    p.ab.mental = CONFIG.ability.max;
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
    ok(r.equiv.power > 0 && r.cost >= 80, "伸びないかお金がかからない");
  },
  "暦：50週で、週ごとに時期がわかる": () => {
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

  "スロット：能力が高いほどhighValueMulで伸びが落ち、100では0": () => {
    const { p } = newHero();
    p.age = 25; p.gtype = "normal";
    const spin = { value: 8, tier: "gold" };
    p.pot.contact = 60; // 天井として使われないことの確認も兼ねる
    p.ab.contact = 50;
    const far = abilityGain(p, "contact", spin, 1);
    p.ab.contact = 85;
    const high = abilityGain(p, "contact", spin, 1);
    equal(far, 8);
    ok(Math.abs(high - 8 * highValueMul(85, CONFIG)) < 1e-9, `高能力ブレーキ ${high}`);
    p.ab.contact = 99;
    const g99 = abilityGain(p, "contact", spin, 1);
    ok(g99 > 0 && g99 <= 1, `最大100は超えない: ${g99}`);
    p.ab.contact = 100;
    equal(abilityGain(p, "contact", spin, 1), 0);
    equal(abilityGain(p, "contact", { value: 12, tier: "rainbow" }, 1), 0);
  },

  "週：練習すると疲れて能力が伸び（下がらない）、休むと疲れが取れる": () => {
    const { rng, p } = newHero("week");
    const before = { ...p.ab };
    let total = 0;
    for (let i = 0; i < 10; i++) {
      p.life.fatigue = 20;
      const r = playWeek(p, rng, { week: OFF_WEEK, action: "batting" });
      ok(r.practiced && r.spin === undefined);
      equal(r.fatigue, 20 + 12 - CONFIG.fatigue.weeklyRecovery);
      total += r.equiv.contact || 0;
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
    ok(Object.keys(r.equiv).every((k) => k === "power"));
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
      ok(r.forcedRest && !r.practiced && r.spin === undefined, "ケガ中に練習できてしまう");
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

  "確定の伸び：期待値と一致し、expectedGain は乱数を消費せず非大成功の伸びと一致する": () => {
    const G = newCareer("expected-gain", { name: "山田 太郎", pos: "遊撃手", hand: "右投右打", type: "speed", draftClass: "hs1" });
    const p = heroOf(G);
    const rngState = JSON.stringify(G.rng.getState());
    const abBefore = { ...p.ab };
    const exp = expectedGain(G, "batting");
    equal(JSON.stringify(G.rng.getState()), rngState, "expectedGain が乱数を消費した");
    equal(JSON.stringify(p.ab), JSON.stringify(abBefore), "expectedGain が能力を変えた");
    ok(exp.contact > 0, "期待値が正でない");
    // 非大成功の週では expectedGain と同じ量だけ伸び、gainFrac に端数が入る
    let checked = false;
    for (let i = 0; i < 10 && !checked; i++) {
      const { rng: r2, p: p2 } = newHero("eg-" + i);
      const e2 = expectedGain(p2, "batting", { week: OFF_WEEK });
      const rep = playWeek(p2, r2, { week: OFF_WEEK, action: "batting" });
      if (!rep.great) {
        ok(Math.abs(rep.equiv.contact - e2.contact) < 1e-9, `${rep.equiv.contact} ≠ ${e2.contact}`);
        ok(rep.gainFrac.contact >= 0 && rep.gainFrac.contact < 1, `端数が範囲外 ${rep.gainFrac.contact}`);
        checked = true;
      }
    }
    ok(checked, "非大成功の週が出ない");
    equal(JSON.stringify(expectedGain(G, "rest")), "{}", "休養の expectedGain が空でない");
  },

  "大成功の割り戻し：大成功込みの平均が元の期待値と一致し、大成功率も一致する": () => {
    for (const luck of [-0.5, 0, 0.5]) {
      for (const mode of ["normal", "hard"]) {
        const pg = greatChance(luck, mode);
        const base = normalBaseValue(luck, mode);
        const avg = (1 - pg) * base + pg * base * CONFIG.practice.great.mul;
        ok(Math.abs(avg - expectedSlotValue(luck)) < 1e-9, `luck=${luck} mode=${mode}: ${avg} ≠ ${expectedSlotValue(luck)}`);
      }
    }
    // 多数回回して大成功率が greatChance に近づくこと
    const { rng, p } = newHero("great-rate");
    let greats = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      p.life.fatigue = 0; p.life.injury = null; p.ab.contact = 40;
      const rep = playWeek(p, rng, { week: OFF_WEEK, action: "batting" });
      if (rep.great) greats++;
    }
    ok(greats / N > 0.02 && greats / N < 0.12, `大成功率 ${(greats / N * 100).toFixed(2)}%`);
  },

  "上限での伸び：最大値100に達すると0": () => {
    const { p } = newHero("cap-gain");
    p.age = 25; p.gtype = "normal";
    p.pot.contact = 70;
    p.ab.contact = 70;
    const rain = tierProbabilities(0).rainbow;
    ok(practiceGain(p, "contact", 1.5, 1, rain) > 0, "potに達しても100未満なら伸びるべき");
    p.ab.contact = CONFIG.ability.max;
    equal(practiceGain(p, "contact", 1.5, 1, rain), 0, "最大値を超えた");
  },

  "ハードと extra→hard 互換：伸び・疲れ×1.5、ケガ率×2、大成功基本8%": () => {
    const { p: p1, rng: r1 } = newHero("hard-1");
    const { p: p2, rng: r2 } = newHero("hard-1");
    const eNorm = expectedGain(p1, "batting", { week: OFF_WEEK, mode: "normal" }).contact;
    const eHard = expectedGain(p1, "batting", { week: OFF_WEEK, mode: "hard" }).contact;
    const eExtra = expectedGain(p1, "batting", { week: OFF_WEEK, extra: true }).contact;
    // ハードは大成功率が8%と高いので割り戻しにより単発のふだん値は normal×1.5 よりわずかに小さいが、期待値ベースで約1.5倍
    ok(Math.abs(eHard - eExtra) < 1e-9, "mode:hard と extra:true が一致しない");
    ok(eHard > eNorm * 1.35 && eHard <= eNorm * 1.5 + 1e-9, `ハードの倍率 ${eHard / eNorm}`);
    const rep1 = playWeek(p1, r1, { week: OFF_WEEK, action: "batting", mode: "hard" });
    const rep2 = playWeek(p2, r2, { week: OFF_WEEK, action: "batting", extra: true });
    equal(rep1.mode, "hard");
    equal(rep2.mode, "hard");
    equal(rep1.extra, true);
    equal(rep2.extra, true);
    equal(rep1.fatigue, rep2.fatigue);
    equal(p1.life.fatigue, 10 + 12 * 1.5 - CONFIG.fatigue.weeklyRecovery);
    ok(greatChance(0, "hard") > greatChance(0, "normal"), "ハードの大成功率が上がらない");
  },

  "ウインターリーグと新球種：確定の練習値（大成功なら×3）がたまる": () => {
    const { rng, p } = newHero("winter-det");
    p.life.winter = { weeksLeft: 5, keys: ["contact", "speed"], score: 0 };
    const r = playWeek(p, rng, { week: phaseWeek("fallCamp", 0), action: "winter" });
    ok(r.winterValue > 0 && p.life.winter.score === r.winterValue, "ウインターリーグの手ごたえがたまらない");
    const { rng: rp, p: pit } = (() => {
      const r0 = Rng.fromSeed("pitch-det");
      const L = createLeague(r0);
      const q = createHero(L, r0, { role: "p", name: "試験 投手", hand: "右投右打", type: "fastball", draftClass: "hs1" });
      return { rng: r0, p: q };
    })();
    const rP = playWeek(pit, rp, { week: OFF_WEEK, action: "newPitch", pitch: "フォーク" });
    ok(pit.life.pitchCue > 0 || rP.newPitch, "新球種の手ごたえがたまらない");
  },

  "試合経験点が増え、6試合出場の週で野手・投手とも経験点が入る": () => {
    ok(CONFIG.expGrowth.matchBaseExp.f.str > 0.1 && CONFIG.expGrowth.matchBaseExp.p.str > 0.1, "matchBaseExpが増えていない");
    const leagueW = phaseWeek("seasonFirst", 0);
    const { rng: rf, p: pf } = newHero("match-exp-f");
    pf.gtype = "normal"; pf.age = 27;
    let sumF = 0;
    for (let i = 0; i < 10; i++) {
      pf.life.fatigue = 0;
      const repF = playWeek(pf, rf, { week: leagueW, action: "rest", games: 6 });
      sumF += Object.values(repF.gameExp || {}).reduce((a, b) => a + b, 0);
    }
    ok(sumF >= 26, `野手の試合経験点が増えた値になっていない: ${sumF}`);

    const rp = Rng.fromSeed("match-exp-p");
    const Lp = createLeague(rp);
    const pp = createHero(Lp, rp, { role: "p", name: "試験 投手", hand: "右投右打", type: "fastball", draftClass: "hs1" });
    pp.gtype = "normal"; pp.age = 27;
    let sumP = 0;
    for (let i = 0; i < 10; i++) {
      pp.life.fatigue = 0;
      const repP = playWeek(pp, rp, { week: leagueW, action: "rest", games: 6 });
      sumP += Object.values(repP.gameExp || {}).reduce((a, b) => a + b, 0);
    }
    ok(sumP >= 26, `投手の試合経験点が増えた値になっていない: ${sumP}`);
  },

  "sim-growth.js の --policy yarikomi がエラーなく動き、27・30・32歳の記録が出る": () => {
    const out = execFileSync("node", ["scripts/sim-growth.js", "--policy", "yarikomi", "--n", "2"], { encoding: "utf8" });
    ok(out.includes("方針「yarikomi」"), "yarikomiヘッダが出ていない");
    ok(out.includes("27歳野手") && out.includes("30歳野手") && out.includes("32歳野手"), "年齢別二刀流出力が出ていない");
  },
};
